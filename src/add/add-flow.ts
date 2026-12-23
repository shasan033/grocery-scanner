// What Add does for the targeted barcode: whether it can start, the cooldown after a save, and what a failed save means.
// Pure logic. Everything it touches comes in through the constructor, so it has no page, camera or network code.

export interface Nutrition {
  kcal: number | null; fat: number | null; satFat: number | null; carbs: number | null;
  sugars: number | null; fiber: number | null; protein: number | null; salt: number | null;
}

export interface Product { code: string; name: string; brand: string; nutrition: Nutrition }

// One item as the inventory takes it.
export interface NewItem {
  name: string; brand: string; barcode: string; quantity: number; unit: string;
  expiry: string; location: string; nutrition: Nutrition; notes: string;
}

export type InventoryResult =
  | { ok: true }
  | { ok: false; reason: 'no-credentials' | 'network' | 'forbidden' | 'rejected'; detail?: string };

export interface AddDeps {
  isConfigured(): boolean;
  product(code: string): Product | null;
  inventory: { addItem(item: NewItem): Promise<InventoryResult> };
  clock(): number;
  cooldownMs: number;
}

export type TapOutcome =
  | { kind: 'needs-settings' }
  | { kind: 'nothing' }
  | { kind: 'duplicate'; label: string }
  | { kind: 'choose-date'; code: string; product: Product; codeExpiry: string };

export type ConfirmOutcome = { kind: 'added'; label: string } | { kind: 'failed'; text: string };

export class AddFlow {
  private readonly lastAdded = new Map<string, number>();

  constructor(private readonly deps: AddDeps) {}

  // Step 1, when Add is tapped. codeExpiry is the date read from the barcode, or ''.
  tap(code: string | null, codeExpiry: string): TapOutcome {
    if (!this.deps.isConfigured()) return { kind: 'needs-settings' };
    if (!code) return { kind: 'nothing' };
    const product = this.deps.product(code);
    if (!product) return { kind: 'nothing' };
    const label = product.name.slice(0, 26);
    const last = this.lastAdded.get(code);
    if (last !== undefined && this.deps.clock() - last < this.deps.cooldownMs) return { kind: 'duplicate', label };
    return { kind: 'choose-date', code, product, codeExpiry };
  }

  // Step 2, once a date is chosen. A failed save lets the same barcode be tried again at once.
  async confirm(code: string, product: Product, expiry: string, location: string): Promise<ConfirmOutcome> {
    const label = product.name.slice(0, 26);
    this.lastAdded.set(code, this.deps.clock());
    const item: NewItem = {
      name: product.name, brand: product.brand, barcode: code, quantity: 1, unit: 'pcs',
      expiry: expiry, location: location, nutrition: product.nutrition, notes: ''
    };
    const result = await this.deps.inventory.addItem(item);
    if (result.ok) return { kind: 'added', label: label };
    this.lastAdded.delete(code);
    return { kind: 'failed', text: failText(result) };
  }
}

function failText(r: { reason: string; detail?: string }): string {
  if (r.reason === 'forbidden') return 'Key is wrong';
  if (r.reason === 'network') return 'No connection';
  if (r.reason === 'no-credentials') return 'Set the link and key first';
  return r.detail || 'Not added';
}
