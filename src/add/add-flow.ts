// The whole add flow: the barcode in view, the date choice, the save and its cooldown.
// Commands go in as methods; everything the page should show goes out as an AddEvent to subscribers.
// It has no page, camera or network code. Everything it touches is injected through the constructor.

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
  | { ok: false; reason: 'no-credentials' | 'network' | 'forbidden' | 'rejected'; detail?: string };

// The barcode the scanner sees, with the date printed in its code if there is one.
export interface Target { code: string; expiry?: string }

// What the Add button and the hint show for the barcode in view.
export interface TargetView { enabled: boolean; text: string; hint: string }

export type AddEvent =
  | { type: 'target'; view: TargetView }
  | { type: 'needs-settings' }
  | { type: 'refused'; label: string }
  | { type: 'chooser-opened'; title: string; codeExpiry: string }
  | { type: 'chooser-closed' }
  | { type: 'saving'; label: string }
  | { type: 'saved'; label: string }
  | { type: 'save-failed'; text: string };

export interface AddDeps {
  isConfigured(): boolean;
  products: {
    lookup(code: string): Promise<unknown>;
    status(code: string): ProductStatus;
    product(code: string): Product | null;
  };
  inventory: { addItem(item: NewItem): Promise<InventoryResult> };
  location(): string;
  clock(): number;
  cooldownMs: number;
}

type Listener = (event: AddEvent) => void;
interface Chooser { code: string; product: Product; codeExpiry: string }

export class AddFlow {
  private target: Target | null = null;
  private chooser: Chooser | null = null;
  private readonly lastAdded = new Map<string, number>();
  private readonly listeners: Listener[] = [];

  constructor(private readonly deps: AddDeps) {}

  subscribe(listener: Listener): void {
    this.listeners.push(listener);
  }

  // The scanner sees a barcode. The button shows its product once the lookup has answered.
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
    if (!this.deps.isConfigured()) { this.emit({ type: 'needs-settings' }); return; }
    if (!this.target) return;
    const code = this.target.code;
    const product = this.deps.products.product(code);
    if (!product) return;
    const last = this.lastAdded.get(code);
    if (last !== undefined && this.deps.clock() - last < this.deps.cooldownMs) {
      this.emit({ type: 'refused', label: product.name.slice(0, 26) });
      return;
    }
    this.chooser = { code: code, product: product, codeExpiry: this.target.expiry || '' };
    this.emit({ type: 'chooser-opened', title: 'Best before? ' + product.name.slice(0, 30), codeExpiry: this.chooser.codeExpiry });
  }

  // A date was chosen ('' for no date). The save runs on its own, so the next add can start while it is in progress.
  chooseDate(expiry: string): void {
    const c = this.chooser;
    if (!c) return;
    this.chooser = null;
    this.emit({ type: 'chooser-closed' });
    void this.save(c, expiry);
  }

  cancel(): void {
    if (!this.chooser) return;
    this.chooser = null;
    this.emit({ type: 'chooser-closed' });
  }

  private async save(c: Chooser, expiry: string): Promise<void> {
    const label = c.product.name.slice(0, 26);
    this.lastAdded.set(c.code, this.deps.clock());
    this.emit({ type: 'saving', label: label });
    const item: NewItem = {
      name: c.product.name, brand: c.product.brand, barcode: c.code, quantity: 1, unit: 'pcs',
      expiry: expiry, location: this.deps.location(), nutrition: c.product.nutrition, notes: ''
    };
    const result = await this.deps.inventory.addItem(item);
    if (result.ok) { this.emit({ type: 'saved', label: label }); return; }
    this.lastAdded.delete(c.code);
    this.emit({ type: 'save-failed', text: failText(result) });
  }

  private publishTarget(): void {
    if (!this.target) {
      this.emit({ type: 'target', view: { enabled: false, text: 'Add', hint: 'Point the camera at a barcode.' } });
      return;
    }
    const code = this.target.code;
    const status = this.deps.products.status(code);
    const product = this.deps.products.product(code);
    let view: TargetView;
    if (status === 'found' && product) {
      view = {
        enabled: true, text: 'Add: ' + product.name.slice(0, 28),
        hint: product.brand ? product.brand + ' · ' + code : code
      };
    } else if (status === 'missing') {
      view = { enabled: false, text: 'Not in database', hint: code + ' is not in the database.' };
    } else {
      view = { enabled: false, text: 'Looking up...', hint: code };
    }
    this.emit({ type: 'target', view: view });
  }

  private emit(event: AddEvent): void {
    for (const l of this.listeners) l(event);
  }
}

function failText(r: { reason: string; detail?: string }): string {
  if (r.reason === 'forbidden') return 'Key is wrong';
  if (r.reason === 'network') return 'No connection';
  if (r.reason === 'no-credentials') return 'Set the link and key first';
  return r.detail || 'Not added';
}
