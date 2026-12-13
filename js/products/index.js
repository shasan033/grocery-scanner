// Public entry point of products. Looks up a barcode once and remembers the answer.
// Outcomes: { found: true, product } | { found: false } | { found: false, error: 'network' }
import { fetchProduct } from './openfoodfacts.js';
import { parseProduct } from './parse.js';

const RETRY_MS = 3000;   // a failed lookup is tried again after this
const cache = new Map(); // code -> { status: 'loading' | 'found' | 'missing' | 'error', product, promise }

// Starts the lookup (or returns the one in progress or already done).
export function lookupProduct(code) {
  const hit = cache.get(code);
  if (hit) return hit.promise;
  const entry = { status: 'loading', product: null, promise: null };
  cache.set(code, entry);
  entry.promise = load(code, entry);
  return entry.promise;
}

// Current state for the page: 'unknown' | 'loading' | 'found' | 'missing' | 'error'.
export function productStatus(code) {
  const e = cache.get(code);
  return e ? e.status : 'unknown';
}

// The product when it was found, otherwise null.
export function getProduct(code) {
  const e = cache.get(code);
  return e && e.status === 'found' ? e.product : null;
}

async function load(code, entry) {
  try {
    const data = await fetchProduct(code);
    if (data.status === 1 && data.product) {
      entry.product = parseProduct(data.product, code);
      entry.status = 'found';
      return { found: true, product: entry.product };
    }
    entry.status = 'missing';
    return { found: false };
  } catch (e) {
    entry.status = 'error';
    setTimeout(() => { if (cache.get(code) === entry) cache.delete(code); }, RETRY_MS);
    return { found: false, error: 'network' };
  }
}
