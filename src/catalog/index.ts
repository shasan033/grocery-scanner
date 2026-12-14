// Public entry point of the catalog context: turns a barcode into a product.
export { ProductCatalog } from './application/product-catalog.js';
export type { LookupOutcome, ProductStatus } from './application/product-catalog.js';
export type { ProductSource, Scheduler } from './application/ports.js';
export type { Nutrition, Product } from './domain/product.js';
