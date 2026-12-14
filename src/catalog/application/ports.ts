import type { Product } from '../domain/product.js';

// Where product data comes from. Resolves null when the barcode is unknown; rejects when the lookup fails.
export interface ProductSource {
  fetchProduct(code: string): Promise<Product | null>;
}

// Runs fn after ms. Injected so tests can run a retry without waiting.
export interface Scheduler {
  schedule(fn: () => void, ms: number): void;
}
