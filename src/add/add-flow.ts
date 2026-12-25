// The whole add flow: the barcode in view, the date choice and the save.
// Commands go in as methods; everything the page should show goes out as an AddEvent to subscribers.
// It has no page, camera or network code, and no text for the page: events carry data and the page writes the words.

import type { AddCommands, AddEvent, AddEvents, SaveFailure, TargetView } from '../shared/add-contract.js';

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
}

type Listener = (event: AddEvent) => void;
interface Chooser { code: string; product: Product; codeExpiry: string }

export class AddFlow implements AddCommands, AddEvents {
  private target: Target | null = null;
  private chooser: Chooser | null = null;
  private readonly listeners: Listener[] = [];
  // Barcodes with a save that has not finished, or whose outcome is unconfirmed. Each is refused until the page reloads.
  private readonly busy = new Set<string>();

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
  }

  targetLost(): void {
    this.target = null;
    this.publishTarget();
  }

  // Add was tapped: open the date choice for the barcode in view, unless it cannot be added now.
  tapAdd(): void {
    if (!this.deps.isConfigured()) { this.emit({ type: 'needs-settings', at: 'add' }); return; }
    if (!this.target) return;
    const code = this.target.code;
    const product = this.deps.products.product(code);
    if (!product) return;
    if (this.busy.has(code)) { this.emit({ type: 'refused', name: product.name }); return; }
    this.chooser = { code: code, product: product, codeExpiry: this.target.expiry || '' };
    this.emit({ type: 'chooser-opened', name: product.name, codeExpiry: this.chooser.codeExpiry });
  }

  // A date was chosen ('' for no date). The save runs on its own, so the next add can start while it is in progress.
  chooseDate(expiry: string): void {
    const c = this.chooser;
    if (!c) return;
    this.chooser = null;
    this.emit({ type: 'chooser-closed' });
    void this.save(c, expiry, this.deps.newId());
  }

  cancel(): void {
    if (!this.chooser) return;
    this.chooser = null;
    this.emit({ type: 'chooser-closed' });
  }

  private async save(c: Chooser, expiry: string, id: string): Promise<void> {
    this.busy.add(c.code);
    this.emit({ type: 'saving', name: c.product.name });
    const item: NewItem = {
      name: c.product.name, brand: c.product.brand, barcode: c.code, quantity: 1, unit: 'pcs',
      expiry: expiry, location: this.deps.location(), nutrition: c.product.nutrition, notes: ''
    };
    const result = await this.deps.inventory.addItem(item, id);
    if (result.ok) { this.busy.delete(c.code); this.emit({ type: 'saved', name: c.product.name }); return; }
    // An unconfirmed save may already be in the sheet, so its barcode stays blocked.
    if (result.reason !== 'unconfirmed') this.busy.delete(c.code);
    this.emit({ type: 'save-failed', failure: toFailure(result) });
  }

  private publishTarget(): void {
    this.emit({ type: 'target', view: this.targetView() });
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
