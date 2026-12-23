import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AddFlow } from '../src/add/index.js';
import type { InventoryResult, NewItem, Product } from '../src/add/index.js';

const NUTRITION = { kcal: 64, fat: null, satFat: null, carbs: null, sugars: null, fiber: null, protein: null, salt: null };
const MILK: Product = { code: '5012345678905', name: 'Milk', brand: 'Acme', nutrition: NUTRITION };

// Every dependency is a plain value or a small fake, set up in one place.
class Harness {
  now = 0;
  configured = true;
  products: Record<string, Product | undefined> = { [MILK.code]: MILK };
  sent: NewItem[] = [];
  result: InventoryResult = { ok: true };
  readonly flow: AddFlow;

  constructor() {
    this.flow = new AddFlow({
      isConfigured: () => this.configured,
      product: code => this.products[code] ?? null,
      inventory: { addItem: async item => { this.sent.push(item); return this.result; } },
      clock: () => this.now,
      cooldownMs: 5000
    });
  }
}

test('Add asks for settings first when none are saved', () => {
  const h = new Harness();
  h.configured = false;
  assert.deepEqual(h.flow.tap(MILK.code, ''), { kind: 'needs-settings' });
});

test('Add does nothing without a target or a known product', () => {
  const h = new Harness();
  assert.deepEqual(h.flow.tap(null, ''), { kind: 'nothing' });
  assert.deepEqual(h.flow.tap('0000000000000', ''), { kind: 'nothing' });
});

test('Add opens the date choice and carries the date read from the code', () => {
  const h = new Harness();
  assert.deepEqual(h.flow.tap(MILK.code, '2027-03-12'), { kind: 'choose-date', code: MILK.code, product: MILK, codeExpiry: '2027-03-12' });
});

test('a product cannot be added again within the cooldown after a save', async () => {
  const h = new Harness();
  h.now = 1000;
  await h.flow.confirm(MILK.code, MILK, '', 'Fridge');
  h.now = 4000;
  assert.deepEqual(h.flow.tap(MILK.code, ''), { kind: 'duplicate', label: 'Milk' });
});

test('the same product can be added again once the cooldown has passed', async () => {
  const h = new Harness();
  h.now = 1000;
  await h.flow.confirm(MILK.code, MILK, '', 'Fridge');
  h.now = 6000;
  assert.equal(h.flow.tap(MILK.code, '').kind, 'choose-date');
});

test('confirm sends the chosen date and location with a quantity of one', async () => {
  const h = new Harness();
  const out = await h.flow.confirm(MILK.code, MILK, '2027-03-12', 'Freezer');
  assert.deepEqual(out, { kind: 'added', label: 'Milk' });
  assert.equal(h.sent.length, 1);
  assert.deepEqual(h.sent[0], {
    name: 'Milk', brand: 'Acme', barcode: MILK.code, quantity: 1, unit: 'pcs',
    expiry: '2027-03-12', location: 'Freezer', nutrition: NUTRITION, notes: ''
  });
});

test('a rejected key is reported and frees the barcode for a retry', async () => {
  const h = new Harness();
  h.result = { ok: false, reason: 'forbidden' };
  assert.deepEqual(await h.flow.confirm(MILK.code, MILK, '', 'Fridge'), { kind: 'failed', text: 'Key is wrong' });
  assert.equal(h.flow.tap(MILK.code, '').kind, 'choose-date');
});

test('a lost connection is reported as no connection', async () => {
  const h = new Harness();
  h.result = { ok: false, reason: 'network', detail: 'offline' };
  assert.deepEqual(await h.flow.confirm(MILK.code, MILK, '', 'Fridge'), { kind: 'failed', text: 'No connection' });
});

test('a rejection with no reason shows the server text, or Not added', async () => {
  const h = new Harness();
  h.result = { ok: false, reason: 'rejected', detail: 'invalid item' };
  assert.deepEqual(await h.flow.confirm(MILK.code, MILK, '', 'Fridge'), { kind: 'failed', text: 'invalid item' });
  h.result = { ok: false, reason: 'rejected', detail: '' };
  assert.deepEqual(await h.flow.confirm(MILK.code, MILK, '', 'Fridge'), { kind: 'failed', text: 'Not added' });
});
