import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OpenFoodFactsSource, ProductLookup } from '../src/products/index.js';
import { parseProduct } from '../src/products/parse.js';
import type { OffReply, ProductSource } from '../src/products/index.js';

// A fake source that answers from a script, and counts calls.
class FakeSource implements ProductSource {
  calls = 0;
  constructor(private answer: () => Promise<OffReply>) {}
  fetchProduct(): Promise<OffReply> { this.calls++; return this.answer(); }
}

test('parseProduct maps Open Food Facts nutriments per 100 g', () => {
  const p = parseProduct({
    product_name: 'Oat drink', brands: 'Acme',
    nutriments: {
      'energy-kcal_100g': 120.456, fat_100g: 2, 'saturated-fat_100g': 0.5, carbohydrates_100g: 20,
      sugars_100g: 3, fiber_100g: null, proteins_100g: '4', salt_100g: 0.1
    }
  }, '5012345678905');
  assert.deepEqual(p, {
    code: '5012345678905', name: 'Oat drink', brand: 'Acme',
    nutrition: { kcal: 120.5, fat: 2, satFat: 0.5, carbs: 20, sugars: 3, fiber: null, protein: 4, salt: 0.1 }
  });
});

test('parseProduct falls back to kJ and to the barcode as the name', () => {
  const p = parseProduct({ nutriments: { energy_100g: 418.4 } }, '4006381333931');
  assert.equal(p.name, '4006381333931');
  assert.equal(p.brand, '');
  assert.equal(p.nutrition.kcal, 100);
});

test('a found product is cached and not fetched twice', async () => {
  const src = new FakeSource(async () => ({ status: 1, product: { product_name: 'Tea' } }));
  const lookup = new ProductLookup(src, () => {});
  assert.equal(lookup.status('111'), 'unknown');
  const r = await lookup.lookup('111');
  assert.equal(r.found, true);
  assert.equal(lookup.status('111'), 'found');
  assert.equal(lookup.product('111')?.name, 'Tea');
  await lookup.lookup('111');
  assert.equal(src.calls, 1);
});

test('an unknown barcode is missing, not an error', async () => {
  const lookup = new ProductLookup(new FakeSource(async () => ({ status: 0 })), () => {});
  assert.deepEqual(await lookup.lookup('222'), { found: false });
  assert.equal(lookup.status('222'), 'missing');
  assert.equal(lookup.product('222'), null);
});

test('a network failure is an error that is retried after the scheduled delay', async () => {
  let fail = true;
  const src = new FakeSource(async () => { if (fail) throw new Error('offline'); return { status: 1, product: { product_name: 'Jam' } }; });
  const timers: (() => void)[] = [];
  const lookup = new ProductLookup(src, fn => { timers.push(fn); }, 3000);

  assert.deepEqual(await lookup.lookup('333'), { found: false, error: 'network' });
  assert.equal(lookup.status('333'), 'error');
  assert.equal(timers.length, 1);

  // Still cached as an error until the timer runs.
  await lookup.lookup('333');
  assert.equal(src.calls, 1);

  timers[0]?.();
  assert.equal(lookup.status('333'), 'unknown');
  fail = false;
  assert.equal((await lookup.lookup('333')).found, true);
  assert.equal(src.calls, 2);
});

// The Open Food Facts source, with fetch stubbed. 404 is how the service says "no such product"; any other failure is not an answer.
async function offReply(status: number, body: unknown): Promise<{ result?: OffReply; error?: unknown }> {
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response(JSON.stringify(body), { status })) as typeof fetch;
  try {
    return { result: await new OpenFoodFactsSource().fetchProduct('444') };
  } catch (error) {
    return { error };
  } finally {
    globalThis.fetch = realFetch;
  }
}

test('Open Food Facts 404 is an unknown barcode, not an error', async () => {
  assert.deepEqual(await offReply(404, { status: 0 }), { result: { status: 0 } });
});

test('Open Food Facts rate limit or server error is a failure, even with a JSON body', async () => {
  assert.ok((await offReply(429, { status: 0 })).error);
  assert.ok((await offReply(500, { status: 0 })).error);
  assert.ok((await offReply(503, { status: 0 })).error);
});

test('a found product from Open Food Facts is still returned', async () => {
  assert.deepEqual(await offReply(200, { status: 1, product: { product_name: 'Tea' } }), { result: { status: 1, product: { product_name: 'Tea' } } });
});

test('a rate limit shows as a network-style error in the lookup, not as missing', async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response('{"status":0}', { status: 429 })) as typeof fetch;
  try {
    const lookup = new ProductLookup(new OpenFoodFactsSource(), () => {});
    assert.deepEqual(await lookup.lookup('555'), { found: false, error: 'network' });
    assert.equal(lookup.status('555'), 'error');
  } finally {
    globalThis.fetch = realFetch;
  }
});
