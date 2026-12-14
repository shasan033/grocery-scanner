import type { Product } from '../domain/product.js';
import type { ProductSource, Scheduler } from './ports.js';

export type ProductStatus = 'unknown' | 'loading' | 'found' | 'missing' | 'error';
export type LookupOutcome = { found: true; product: Product } | { found: false; error?: 'network' };

// Looks up a barcode once and remembers the answer. A failed lookup is retried after retryMs.
export class ProductCatalog {
  private readonly cache = new Map<string, Promise<LookupOutcome>>();
  private readonly statuses = new Map<string, ProductStatus>();
  private readonly products = new Map<string, Product>();

  constructor(
    private readonly source: ProductSource,
    private readonly scheduler: Scheduler,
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
      const product = await this.source.fetchProduct(code);
      if (product) {
        this.products.set(code, product);
        this.statuses.set(code, 'found');
        return { found: true, product: product };
      }
      this.statuses.set(code, 'missing');
      return { found: false };
    } catch (e) {
      this.statuses.set(code, 'error');
      this.scheduler.schedule(() => {
        if (this.statuses.get(code) === 'error') {
          this.cache.delete(code);
          this.statuses.delete(code);
        }
      }, this.retryMs);
      return { found: false, error: 'network' };
    }
  }
}
