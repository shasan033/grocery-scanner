// The whole add flow: the barcode in view, the date choice, the date read from the camera, hands-free adding and the save.
// Commands go in as methods; everything the page should show goes out as an AddEvent to subscribers.
// It has no page, camera or network code, and no text for the page: events carry data and the page writes the words.

import type { AddCommands, AddEvent, AddEvents, CurrentView, SaveFailure, TargetView, WaitingView } from '../shared/add-contract.js';
import type { ExpiryReader, Frame } from '../shared/expiry-contract.js';
import { HandsFree } from './hands-free.js';
import type { Item } from './hands-free.js';

export interface Nutrition {
  kcal: number | null; fat: number | null; satFat: number | null; carbs: number | null;
  sugars: number | null; fiber: number | null; protein: number | null; salt: number | null;
}

export interface Product { code: string; name: string; brand: string; nutrition: Nutrition }

export type ProductStatus = 'unknown' | 'loading' | 'found' | 'missing' | 'error';

// One item as the inventory takes it.
export interface NewItem {
  name: string; brand: string; barcode: string; quantity: number; unit: string;
  expiry: string; location: string; nutrition: Nutrition; notes: string;
}

export type InventoryResult =
  | { ok: true }
  | { ok: false; reason: 'no-credentials' | 'network' | 'unconfirmed' | 'forbidden' | 'rejected'; detail?: string };

// The barcode the scanner sees, with the date printed in its code if there is one.
export interface Target { code: string; expiry?: string }

export interface AddDeps {
  isConfigured(): boolean;
  products: {
    lookup(code: string): Promise<unknown>;
    status(code: string): ProductStatus;
    product(code: string): Product | null;
  };
  // The id names this one add. The same id is sent on every retry, so the sheet saves the add once.
  inventory: { addItem(item: NewItem, id: string): Promise<InventoryResult> };
  location(): string;
  newId(): string;
  // Reads the printed date from camera frames. Absent means no date can be read, and release opens the date choice.
  dateReader?: ExpiryReader;
}

type Listener = (event: AddEvent) => void;
// What the date choice is saving. from is set when the item comes from the waiting list.
interface Chosen { code: string; product: Product; codeExpiry: string; from?: Item }
// One press of Add, from finger down until release. latest is the newest date read while it is held.
interface Hold extends Chosen { latest: string | null }

const EXPIRY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export class AddFlow implements AddCommands, AddEvents {
  private target: Target | null = null;
  private chooser: Chosen | null = null;
  private hold: Hold | null = null;
  // The read that is running, if any. Only one frame is read at a time.
  private reading: Promise<void> | null = null;
  private readonly listeners: Listener[] = [];
  // Barcodes with a save that has not finished, or whose outcome is unconfirmed. Each is refused until the page reloads.
  private readonly busy = new Set<string>();
  private readonly handsFree = new HandsFree();
  // Off until the person switches it on: nothing is saved by just pointing the camera.
  private handsFreeOn = false;
  // The last hands-free views sent, so an unchanged view is not sent again.
  private shownCurrent = '';
  private shownWaiting = '';

  constructor(private readonly deps: AddDeps) {}

  // At start-up, tell the page if no link and key are saved yet.
  start(): void {
    if (!this.deps.isConfigured()) this.emit({ type: 'needs-settings', at: 'start' });
  }

  subscribe(listener: Listener): void {
    this.listeners.push(listener);
  }

  // The scanner sees a barcode. The page shows its product once the lookup has answered.
  targetSeen(target: Target): void {
    this.target = target;
    this.publishTarget();
    void this.deps.products.lookup(target.code).then(() => {
      if (this.target && this.target.code === target.code) this.publishTarget();
    });
    this.handsFreeSeen(target);
  }

  // Nothing is in view any more: a complete hands-free item is saved. One still missing its date stays current.
  targetLost(): void {
    this.target = null;
    this.publishTarget();
    this.saveAll(this.handsFree.lost());
    this.publishHandsFree();
  }

  setHandsFree(on: boolean): void {
    if (on === this.handsFreeOn) return;
    this.handsFreeOn = on;
    this.emit({ type: 'hands-free', on: on });
    if (!on) this.saveAll(this.handsFree.stop());
    this.publishHandsFree();
  }

  // Add went down. The barcode in view is held for this add; its date is read while the finger stays down.
  pressAdd(): void {
    if (this.hold) return;
    if (!this.deps.isConfigured()) { this.emit({ type: 'needs-settings', at: 'add' }); return; }
    if (!this.target) return;
    const code = this.target.code;
    const product = this.deps.products.product(code);
    if (!product) return;
    if (this.busy.has(code)) { this.emit({ type: 'refused', name: product.name }); return; }
    this.hold = { code: code, product: product, codeExpiry: this.target.expiry || '', latest: null };
    if (this.deps.dateReader) this.emit({ type: 'scan-started', name: product.name });
  }

  // Add went up. With a date read, the item is saved with it. Without one, the date choice opens.
  // The save runs on its own, so the next add can start while it is in progress.
  async releaseAdd(): Promise<void> {
    const h = this.hold;
    if (!h) return;
    if (this.reading) await this.reading;   // a frame that is being read still counts
    this.hold = null;
    this.handsFree.claim(h.code);
    this.publishHandsFree();
    if (this.deps.dateReader) this.emit({ type: 'scan-ended' });
    if (h.latest) {
      void this.save(h, h.latest, this.deps.newId());
      return;
    }
    this.chooser = { code: h.code, product: h.product, codeExpiry: h.codeExpiry };
    this.emit({ type: 'chooser-opened', name: h.product.name, codeExpiry: h.codeExpiry });
  }

  // The press was cancelled (for example the phone took the touch for scrolling): nothing is saved.
  abandonAdd(): void {
    if (!this.hold) return;
    this.hold = null;
    if (this.deps.dateReader) this.emit({ type: 'scan-ended' });
  }

  // The camera has a frame. It is read while Add is held, or while the current hands-free item still needs its date.
  // Only one frame is read at a time.
  frameAvailable(capture: () => Frame): void {
    const reader = this.deps.dateReader;
    if (!reader || this.reading) return;
    const h = this.hold;
    const needing = this.handsFree.needingDate();
    if (!h && needing === null) return;
    this.reading = this.readDate(reader, h, needing, capture()).finally(() => { this.reading = null; });
  }

  // A date was chosen ('' for no date).
  chooseDate(expiry: string): void {
    const c = this.chooser;
    if (!c) return;
    this.chooser = null;
    this.emit({ type: 'chooser-closed' });
    void this.finishChoice(c, expiry);
  }

  // Opens the date choice for an item that was waiting for its date.
  chooseWaiting(code: string): void {
    if (this.chooser) return;
    const item = this.handsFree.take(code);
    if (!item) return;
    const codeExpiry = item.expiry ?? item.codeExpiry;
    this.chooser = { code: code, product: item.product, codeExpiry: codeExpiry, from: item };
    this.publishHandsFree();
    this.emit({ type: 'chooser-opened', name: item.product.name, codeExpiry: codeExpiry });
  }

  cancel(): void {
    const c = this.chooser;
    if (!c) {
      if (this.handsFree.item()) { this.handsFree.discard(); this.publishHandsFree(); }
      return;
    }
    this.chooser = null;
    this.emit({ type: 'chooser-closed' });
    if (c.from) this.handsFree.restore(c.from);
    this.publishHandsFree();
  }

  // Hands-free: a barcode with a found product starts as the current item. Its save waits until the camera moves on.
  private handsFreeSeen(target: Target): void {
    const product = this.deps.products.product(target.code);
    if (!this.handsFreeOn || !product || !this.deps.isConfigured() || this.busy.has(target.code)) return;
    this.saveAll(this.handsFree.seen(target.code, product, target.expiry || ''));
    this.publishHandsFree();
  }

  // A frame the reader cannot read is skipped; the newest good date stays. A date only counts while its press is still held.
  // A partial reading (no day, or no year) is skipped too: the item keeps waiting for a full date rather than being saved with a guess.
  private async readDate(reader: ExpiryReader, h: Hold | null, needing: string | null, frame: Frame): Promise<void> {
    let found: string | null = null;
    try {
      const r = await reader.read(frame);
      if (r && EXPIRY_PATTERN.test(r.date)) found = r.date;
    } catch (e) {
      return;
    }
    if (!found) return;
    if (h) {
      if (this.hold === h && found !== h.latest) {
        h.latest = found;
        this.emit({ type: 'scan-read', date: found });
      }
      return;
    }
    if (needing !== null && this.handsFree.setDate(needing, found)) this.publishHandsFree();
  }

  private saveAll(items: Item[]): void {
    for (const item of items) void this.persistItem(item);
  }

  private async persistItem(item: Item): Promise<void> {
    const id = item.id ?? this.deps.newId();
    const expiry = item.expiry ?? '';
    const ok = await this.save(item, expiry, id);
    if (!ok) { this.handsFree.restore({ ...item, expiry: expiry || null, id: id }); this.publishHandsFree(); }
  }

  // A chosen date saves the item. An item from the waiting list that does not save goes back on the list,
  // and keeps its id when the same date is chosen again, so a retry cannot add it twice.
  private async finishChoice(c: Chosen, expiry: string): Promise<void> {
    const from = c.from;
    const id = from && from.id && from.expiry === expiry ? from.id : this.deps.newId();
    const ok = await this.save(c, expiry, id);
    if (!ok && from) { this.handsFree.restore({ ...from, expiry: expiry || null, id: id }); this.publishHandsFree(); }
  }

  // Returns true when the save is confirmed.
  private async save(c: Chosen, expiry: string, id: string): Promise<boolean> {
    this.busy.add(c.code);
    this.emit({ type: 'saving', name: c.product.name });
    const item: NewItem = {
      name: c.product.name, brand: c.product.brand, barcode: c.code, quantity: 1, unit: 'pcs',
      expiry: expiry, location: this.deps.location(), nutrition: c.product.nutrition, notes: ''
    };
    const result = await this.deps.inventory.addItem(item, id);
    if (result.ok) { this.busy.delete(c.code); this.emit({ type: 'saved', name: c.product.name }); return true; }
    // An unconfirmed save may already be in the sheet, so its barcode stays blocked.
    if (result.reason !== 'unconfirmed') this.busy.delete(c.code);
    this.emit({ type: 'save-failed', failure: toFailure(result) });
    return false;
  }

  private publishTarget(): void {
    this.emit({ type: 'target', view: this.targetView() });
  }

  private publishHandsFree(): void {
    const item = this.handsFree.item();
    const view: CurrentView | null = item
      ? { code: item.code, name: item.product.name, needsDate: item.expiry === null }
      : null;
    const currentKey = JSON.stringify(view);
    if (currentKey !== this.shownCurrent) { this.shownCurrent = currentKey; this.emit({ type: 'current', view: view }); }
    const waiting: WaitingView[] = this.handsFree.waitingItems().map(i => ({ code: i.code, name: i.product.name }));
    const waitingKey = JSON.stringify(waiting);
    if (waitingKey !== this.shownWaiting) { this.shownWaiting = waitingKey; this.emit({ type: 'waiting', items: waiting }); }
  }

  private targetView(): TargetView {
    if (!this.target) return { kind: 'none' };
    const code = this.target.code;
    const status = this.deps.products.status(code);
    const product = this.deps.products.product(code);
    if (status === 'found' && product) return { kind: 'found', code: code, name: product.name, brand: product.brand };
    if (status === 'missing') return { kind: 'missing', code: code };
    return { kind: 'loading', code: code };
  }

  private emit(event: AddEvent): void {
    for (const l of this.listeners) l(event);
  }
}

function toFailure(r: { reason: string; detail?: string }): SaveFailure {
  if (r.reason === 'no-credentials') return { reason: 'no-credentials' };
  if (r.reason === 'network') return { reason: 'network' };
  if (r.reason === 'unconfirmed') return { reason: 'unconfirmed' };
  if (r.reason === 'forbidden') return { reason: 'forbidden' };
  return { reason: 'rejected', detail: r.detail || '' };
}
