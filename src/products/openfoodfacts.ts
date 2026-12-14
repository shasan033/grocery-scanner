import type { OffReply, ProductSource } from './types.js';

// Open Food Facts lookup. Readable from the browser without a key.
export class OpenFoodFactsSource implements ProductSource {
  constructor(private readonly base = 'https://world.openfoodfacts.org/api/v2/product/') {}

  // Returns the parsed reply. Rejects on a network or parse failure.
  async fetchProduct(code: string): Promise<OffReply> {
    const res = await fetch(this.base + code + '.json?fields=product_name,brands,nutriments');
    return (await res.json()) as OffReply;
  }
}
