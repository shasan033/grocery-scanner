import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AddFlow } from '../src/add/index.js';
import type { InventoryResult, NewItem, Nutrition, Product, ProductStatus } from '../src/add/index.js';
import type { AddEvent } from '../src/shared/add-contract.js';

const NUTRITION: Nutrition = { kcal: 64, fat: null, satFat: null, carbs: null, sugars: null, fiber: null, protein: null, salt: null };
const MILK: Product = { code: '5012345678905', name: 'Milk', brand: 'Acme', nutrition: NUTRITION };
const PASTA: Product = { code: '8000000000017', name: 'Pasta', brand: '', nutrition: NUTRITION };

// Every dependency is a plain value or a small fake, set up in one place.
class Harness {
  configured = true;
  location = 'Fridge';
  catalogue: Record<string, Product | undefined> = { [MILK.code]: MILK, [PASTA.code]: PASTA };
  statuses: Record<string, ProductStatus | undefined> = {};
  sent: NewItem[] = [];
  ids: string[] = [];
  private idCount = 0;
  result: InventoryResult = { ok: true };
  holdSaves = false;
  private resolvers: ((r: InventoryResult) => void)[] = [];
  events: AddEvent[] = [];
  readonly flow: AddFlow;

  constructor() {
    this.flow = new AddFlow({
      isConfigured: () => this.configured,
      products: {
        lookup: async code => { this.statuses[code] = this.catalogue[code] ? 'found' : 'missing'; },
        status: code => this.statuses[code] ?? 'unknown',
        product: code => this.catalogue[code] ?? null
      },
      inventory: {
        addItem: (item, id) => {
          this.sent.push(item);
          this.ids.push(id);
          if (!this.holdSaves) return Promise.resolve(this.result);
          return new Promise<InventoryResult>(resolve => this.resolvers.push(resolve));
        }
      },
      location: () => this.location,
      newId: () => 'id-' + (++this.idCount)
    });
    this.flow.subscribe(e => this.events.push(e));
  }

  // Lets queued promises run and the lookup answer.
  settle(): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, 0));
  }

  // Finishes every held save, in the order they started.
  finishSaves(result: InventoryResult = { ok: true }): void {
    const pending = this.resolvers;
    this.resolvers = [];
    for (const resolve of pending) resolve(result);
  }

  // Scans a barcode, lets its lookup answer, and forgets the events so far.
  async scan(code: string, expiry?: string): Promise<void> {
    this.flow.targetSeen({ code, expiry });
    await this.settle();
    this.events = [];
  }
}

test('Add asks for settings first when none are saved', async () => {
  const h = new Harness();
  h.configured = false;
  await h.scan(MILK.code);
  h.flow.tapAdd();
  assert.deepEqual(h.events, [{ type: 'needs-settings', at: 'add' }]);
});

test('Add does nothing without a barcode in view', () => {
  const h = new Harness();
  h.flow.tapAdd();
  assert.deepEqual(h.events, []);
});

test('a found product shows its name, then Add opens the date choice with the date from the code', async () => {
  const h = new Harness();
  h.flow.targetSeen({ code: MILK.code, expiry: '2027-03-12' });
  await h.settle();
  assert.deepEqual(h.events[h.events.length - 1], {
    type: 'target', view: { kind: 'found', code: MILK.code, name: 'Milk', brand: 'Acme' }
  });
  h.events = [];
  h.flow.tapAdd();
  assert.deepEqual(h.events, [{ type: 'chooser-opened', name: 'Milk', codeExpiry: '2027-03-12' }]);
});

test('an unknown product says so and cannot be added', async () => {
  const h = new Harness();
  h.catalogue = {};
  h.flow.targetSeen({ code: MILK.code });
  await h.settle();
  assert.deepEqual(h.events[h.events.length - 1], {
    type: 'target', view: { kind: 'missing', code: MILK.code }
  });
  h.events = [];
  h.flow.tapAdd();
  assert.deepEqual(h.events, []);
});

test('a chosen date saves the item with its location and a quantity of one', async () => {
  const h = new Harness();
  h.location = 'Freezer';
  await h.scan(MILK.code);
  h.flow.tapAdd();
  h.events = [];
  h.flow.chooseDate('2027-03-12');
  await h.settle();
  assert.deepEqual(h.events, [
    { type: 'chooser-closed' },
    { type: 'saving', name: 'Milk' },
    { type: 'saved', name: 'Milk' }
  ]);
  assert.deepEqual(h.sent, [{
    name: 'Milk', brand: 'Acme', barcode: MILK.code, quantity: 1, unit: 'pcs',
    expiry: '2027-03-12', location: 'Freezer', nutrition: NUTRITION, notes: ''
  }]);
});

test('cancelling the date choice saves nothing', async () => {
  const h = new Harness();
  await h.scan(MILK.code);
  h.flow.tapAdd();
  h.events = [];
  h.flow.cancel();
  await h.settle();
  assert.deepEqual(h.events, [{ type: 'chooser-closed' }]);
  assert.deepEqual(h.sent, []);
});

test('the same product is refused while its save is still running', async () => {
  const h = new Harness();
  h.holdSaves = true;
  await h.scan(MILK.code);
  h.flow.tapAdd();
  h.flow.chooseDate('');
  await h.settle();
  h.events = [];
  h.flow.tapAdd();
  assert.deepEqual(h.events, [{ type: 'refused', name: 'Milk' }]);
  h.finishSaves();
  await h.settle();
});

test('the same product can be added again once its save has been saved', async () => {
  const h = new Harness();
  await h.scan(MILK.code);
  h.flow.tapAdd();
  h.flow.chooseDate('');
  await h.settle();
  h.events = [];
  h.flow.tapAdd();
  assert.equal(h.events[0]?.type, 'chooser-opened');
});

test('an unconfirmed save keeps its barcode blocked and says to check the sheet', async () => {
  const h = new Harness();
  h.result = { ok: false, reason: 'unconfirmed' };
  await h.scan(MILK.code);
  h.flow.tapAdd();
  h.flow.chooseDate('');
  await h.settle();
  assert.deepEqual(h.events.slice(-1), [{ type: 'save-failed', failure: { reason: 'unconfirmed' } }]);
  h.events = [];
  h.flow.tapAdd();
  assert.deepEqual(h.events, [{ type: 'refused', name: 'Milk' }]);
});

test('each confirmed add sends its own id, and the retries of one add keep theirs', async () => {
  const h = new Harness();
  await h.scan(MILK.code);
  h.flow.tapAdd();
  h.flow.chooseDate('');
  await h.settle();
  await h.scan(PASTA.code);
  h.flow.tapAdd();
  h.flow.chooseDate('');
  await h.settle();
  assert.deepEqual(h.ids, ['id-1', 'id-2']);
});

test('a rejected key says so and frees the barcode for a retry', async () => {
  const h = new Harness();
  h.result = { ok: false, reason: 'forbidden' };
  await h.scan(MILK.code);
  h.flow.tapAdd();
  h.flow.chooseDate('');
  await h.settle();
  assert.deepEqual(h.events.slice(-1), [{ type: 'save-failed', failure: { reason: 'forbidden' } }]);
  h.events = [];
  h.flow.tapAdd();
  assert.equal(h.events[0].type, 'chooser-opened');
});

test('a lost connection says no connection', async () => {
  const h = new Harness();
  h.result = { ok: false, reason: 'network', detail: 'offline' };
  await h.scan(MILK.code);
  h.flow.tapAdd();
  h.flow.chooseDate('');
  await h.settle();
  assert.deepEqual(h.events.slice(-1), [{ type: 'save-failed', failure: { reason: 'network' } }]);
});

test('a rejection shows the server text, or Not added when there is none', async () => {
  const h = new Harness();
  await h.scan(MILK.code);
  h.result = { ok: false, reason: 'rejected', detail: 'invalid item' };
  h.flow.tapAdd();
  h.flow.chooseDate('');
  await h.settle();
  assert.deepEqual(h.events.slice(-1), [{ type: 'save-failed', failure: { reason: 'rejected', detail: 'invalid item' } }]);
  h.result = { ok: false, reason: 'rejected', detail: '' };
  h.flow.tapAdd();
  h.flow.chooseDate('');
  await h.settle();
  assert.deepEqual(h.events.slice(-1), [{ type: 'save-failed', failure: { reason: 'rejected', detail: '' } }]);
});

test('a save in progress does not block the next add', async () => {
  const h = new Harness();
  h.holdSaves = true;
  await h.scan(MILK.code);
  h.flow.tapAdd();
  h.flow.chooseDate('');
  await h.scan(PASTA.code);
  h.flow.tapAdd();
  assert.deepEqual(h.events.slice(-1), [{ type: 'chooser-opened', name: 'Pasta', codeExpiry: '' }]);
  h.flow.chooseDate('');
  await h.settle();
  assert.equal(h.sent.length, 2);
  h.finishSaves();
  await h.settle();
  assert.equal(h.events.filter(e => e.type === 'saved').length, 2);
});

test('losing the barcode disables Add and points the camera back', async () => {
  const h = new Harness();
  await h.scan(MILK.code);
  h.flow.targetLost();
  assert.deepEqual(h.events, [{ type: 'target', view: { kind: 'none' } }]);
});

test('Add checks for settings before it looks at the barcode', async () => {
  const h = new Harness();
  h.configured = false;
  h.flow.tapAdd();
  assert.deepEqual(h.events, [{ type: 'needs-settings', at: 'add' }]);
  await h.scan(MILK.code);
  h.configured = false;
  h.flow.tapAdd();
  assert.deepEqual(h.events.slice(-1), [{ type: 'needs-settings', at: 'add' }]);
});

test('after cancel, a late date choice saves nothing', async () => {
  const h = new Harness();
  await h.scan(MILK.code);
  h.flow.tapAdd();
  h.flow.cancel();
  h.flow.chooseDate('');
  await h.settle();
  assert.deepEqual(h.sent, []);
});

test('a date is only accepted once per choice', async () => {
  const h = new Harness();
  await h.scan(MILK.code);
  h.flow.tapAdd();
  h.flow.chooseDate('');
  h.flow.chooseDate('');
  await h.settle();
  assert.equal(h.sent.length, 1);
});

test('a save in progress blocks a repeat of the same product', async () => {
  const h = new Harness();
  h.holdSaves = true;
  await h.scan(MILK.code);
  h.flow.tapAdd();
  h.flow.chooseDate('');
  await h.settle();
  h.events = [];
  h.flow.tapAdd();
  assert.deepEqual(h.events, [{ type: 'refused', name: 'Milk' }]);
  h.finishSaves();
  await h.settle();
});
