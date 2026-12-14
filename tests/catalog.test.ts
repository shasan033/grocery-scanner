import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ProductCatalog } from '../src/catalog/index.js';
import type { Product, ProductSource } from '../src/catalog/index.js';

const NONE = { kcal: null, fat: null, satFat: null, carbs: null, sugars: null, fiber: null, protein: null, salt: null };
const product = (name: string, code: string): Product => ({ code, name, brand: '', nutrition: NONE });

// A fake source that answers from a script, and counts calls.
class FakeSource implements ProductSource {
  calls = 0;
  constructor(private answer: () => Promise<Product | null>) {}
  fetchProduct(): Promise<Product | null> { this.calls++; return this.answer(); }
}

test('a found product is cached and not fetched twice', async () => {
  const src = new FakeSource(async () => product('Tea', '111'));
  const catalog = new ProductCatalog(src, { schedule: () => {} });
  assert.equal(catalog.status('111'), 'unknown');
  const r = await catalog.lookup('111');
  assert.equal(r.found, true);
  assert.equal(catalog.status('111'), 'found');
  assert.equal(catalog.product('111')?.name, 'Tea');
  await catalog.lookup('111');
  assert.equal(src.calls, 1);
});

test('an unknown barcode is missing, not an error', async () => {
  const catalog = new ProductCatalog(new FakeSource(async () => null), { schedule: () => {} });
  assert.deepEqual(await catalog.lookup('222'), { found: false });
  assert.equal(catalog.status('222'), 'missing');
  assert.equal(catalog.product('222'), null);
});

test('a network failure is an error that is retried after the scheduled delay', async () => {
  let fail = true;
  const src = new FakeSource(async () => { if (fail) throw new Error('offline'); return product('Jam', '333'); });
  const timers: { fn: () => void; ms: number }[] = [];
  const catalog = new ProductCatalog(src, { schedule: (fn, ms) => { timers.push({ fn, ms }); } }, 3000);

  assert.deepEqual(await catalog.lookup('333'), { found: false, error: 'network' });
  assert.equal(catalog.status('333'), 'error');
  assert.equal(timers.length, 1);
  assert.equal(timers[0]?.ms, 3000);

  // Still cached as an error until the timer runs.
  await catalog.lookup('333');
  assert.equal(src.calls, 1);

  timers[0]?.fn();
  assert.equal(catalog.status('333'), 'unknown');
  fail = false;
  assert.equal((await catalog.lookup('333')).found, true);
  assert.equal(src.calls, 2);
});
