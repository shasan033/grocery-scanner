export interface Nutrition {
  kcal: number | null; fat: number | null; satFat: number | null; carbs: number | null;
  sugars: number | null; fiber: number | null; protein: number | null; salt: number | null;
}
export interface Product { code: string; name: string; brand: string; nutrition: Nutrition }

// The parts of an Open Food Facts reply that the page reads.
export interface OffProduct {
  product_name?: unknown;
  brands?: unknown;
  nutriments?: Record<string, unknown>;
}
export interface OffReply { status?: unknown; product?: OffProduct | null }

// Where product data comes from. The real one is OpenFoodFactsSource; tests pass a fake.
export interface ProductSource { fetchProduct(code: string): Promise<OffReply> }

export type LookupOutcome = { found: true; product: Product } | { found: false; error?: 'network' };
export type ProductStatus = 'unknown' | 'loading' | 'found' | 'missing' | 'error';
