// Public entry point of products. Looks up a barcode once and remembers the answer.
import { OpenFoodFactsSource } from './openfoodfacts.js';
import { parseProduct } from './parse.js';
import type { LookupOutcome, Product, ProductSource, ProductStatus } from './types.js';

export type { LookupOutcome, Nutrition, OffReply, Product, ProductSource, ProductStatus } from './types.js';
export { OpenFoodFactsSource } from './openfoodfacts.js';

export class ProductLookup {
  private readonly cache = new Map<string, Promise<LookupOutcome>>();
  private readonly statuses = new Map<string, ProductStatus>();
  private readonly products = new Map<string, Product>();

  // schedule runs fn after ms. It is injected so tests can run the retry without waiting.
  constructor(
    private readonly source: ProductSource,
    private readonly schedule: (fn: () => void, ms: number) => void,
    private readonly retryMs = 3000
  ) {}

  // Starts the lookup, or returns the one in progress or already done.
  lookup(code: string): Promise<LookupOutcome> {
    const hit = this.cache.get(code);
    if (hit) return hit;
    this.statuses.set(code, 'loading');
    const p = this.load(code);
    this.cache.set(code, p);
    return p;
  }

  status(code: string): ProductStatus {
    return this.statuses.get(code) ?? 'unknown';
  }

  // The product when it was found, otherwise null.
  product(code: string): Product | null {
    return this.products.get(code) ?? null;
  }

  private async load(code: string): Promise<LookupOutcome> {
    try {
      const data = await this.source.fetchProduct(code);
      if (data.status === 1 && data.product) {
        const product = parseProduct(data.product, code);
        this.products.set(code, product);
        this.statuses.set(code, 'found');
        return { found: true, product: product };
      }
      this.statuses.set(code, 'missing');
      return { found: false };
    } catch (e) {
      this.statuses.set(code, 'error');
      this.schedule(() => {
        if (this.statuses.get(code) === 'error') {
          this.cache.delete(code);
          this.statuses.delete(code);
        }
      }, this.retryMs);
      return { found: false, error: 'network' };
    }
  }
}

export function createOpenFoodFactsLookup(): ProductLookup {
  return new ProductLookup(new OpenFoodFactsSource(), (fn, ms) => { setTimeout(fn, ms); }, 3000);
}
