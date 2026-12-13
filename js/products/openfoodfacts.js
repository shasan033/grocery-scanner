// Open Food Facts lookup. Readable from the browser without a key.
const OFF_URL = 'https://world.openfoodfacts.org/api/v2/product/';

// Returns the raw reply. Throws on a network or parse failure.
export async function fetchProduct(code) {
  const res = await fetch(OFF_URL + code + '.json?fields=product_name,brands,nutriments');
  return res.json();
}
