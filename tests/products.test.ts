import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ProductLookup } from '../src/products/index.js';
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
