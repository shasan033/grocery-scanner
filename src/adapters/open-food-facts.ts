import type { Nutrition, Product, ProductSource } from '../catalog/index.js';

// The parts of an Open Food Facts reply that the page reads. Their shapes stay in this file.
interface OffProduct {
  product_name?: unknown;
  brands?: unknown;
  nutriments?: Record<string, unknown>;
}
interface OffReply { status?: unknown; product?: OffProduct | null }

// Turns an Open Food Facts product into the catalog's Product. Nutrition is per 100 g; a missing value stays null. Pure.
export function toProduct(p: OffProduct, code: string): Product {
  const n = p.nutriments || {};
  const r = (v: unknown): number | null => (v == null || v === '' || isNaN(Number(v)) ? null : Math.round(Number(v) * 10) / 10);
  const kcal = n['energy-kcal_100g'] ?? (n['energy_100g'] != null ? Number(n['energy_100g']) / 4.184 : null);
  const nutrition: Nutrition = {
    kcal: r(kcal), fat: r(n['fat_100g']), satFat: r(n['saturated-fat_100g']), carbs: r(n['carbohydrates_100g']),
    sugars: r(n['sugars_100g']), fiber: r(n['fiber_100g']), protein: r(n['proteins_100g']), salt: r(n['salt_100g'])
  };
  return {
    code: code,
    name: typeof p.product_name === 'string' && p.product_name ? p.product_name : code,
    brand: typeof p.brands === 'string' ? p.brands : '',
    nutrition: nutrition
  };
}

// Open Food Facts lookup. Readable from the browser without a key.
export class OpenFoodFactsSource implements ProductSource {
  constructor(private readonly base = 'https://world.openfoodfacts.org/api/v2/product/') {}

  // Resolves the product, or null when Open Food Facts does not know the barcode. Rejects on a network or parse failure.
  async fetchProduct(code: string): Promise<Product | null> {
    const res = await fetch(this.base + code + '.json?fields=product_name,brands,nutriments');
    const reply = (await res.json()) as OffReply;
    return reply.status === 1 && reply.product ? toProduct(reply.product, code) : null;
  }
}
