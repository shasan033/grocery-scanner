import type { OffReply, ProductSource } from './types.js';

// Open Food Facts lookup. Readable from the browser without a key.
export class OpenFoodFactsSource implements ProductSource {
  constructor(private readonly base = 'https://world.openfoodfacts.org/api/v2/product/') {}

  // Returns the parsed reply. Rejects on a network failure, a parse failure, or any HTTP error except 404.
  // A 404 is the service's answer for an unknown barcode, so it comes back as a reply with status 0.
  async fetchProduct(code: string): Promise<OffReply> {
    const res = await fetch(this.base + code + '.json?fields=product_name,brands,nutriments');
    if (res.status === 404) return { status: 0 };
    if (!res.ok) throw new Error('Open Food Facts answered ' + res.status);
    return (await res.json()) as OffReply;
  }
}
