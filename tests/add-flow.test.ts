import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AddFlow } from '../src/add/index.js';
import type { InventoryResult, NewItem, Nutrition, Product, ProductStatus } from '../src/add/index.js';
import type { AddEvent } from '../src/shared/add-contract.js';
import type { DateReading, ExpiryReader, Frame } from '../src/shared/expiry-contract.js';

const NUTRITION: Nutrition = { kcal: 64, fat: null, satFat: null, carbs: null, sugars: null, fiber: null, protein: null, salt: null };
const MILK: Product = { code: '5012345678905', name: 'Milk', brand: 'Acme', nutrition: NUTRITION };
const PASTA: Product = { code: '8000000000017', name: 'Pasta', brand: '', nutrition: NUTRITION };

// Every dependency is a plain value or a small fake, set up in one place.
const FRAME: Frame = { width: 1, height: 1, rgba: new Uint8ClampedArray(4) };

// A reader whose answers the test queues. An Error answer makes the read fail.
class FakeReader implements ExpiryReader {
  answers: (DateReading | null | Error)[] = [];
  reads = 0;
  gate: Promise<void> | null = null;
  read(): Promise<DateReading | null> {
    this.reads++;
    const next = this.answers.shift() ?? null;
    const done = async () => {
      if (this.gate) await this.gate;
      if (next instanceof Error) throw next;
      return next;
    };
    return done();
  }
}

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
  handsFree: AddEvent[] = [];
  readonly flow: AddFlow;

  captures = 0;

  constructor(reader?: ExpiryReader, handsFree = true) {
    this.flow = new AddFlow({
      dateReader: reader,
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
    // Hands-free state events are kept apart, so the Add-button tests read only the events of the Add button.
    if (handsFree) this.flow.setHandsFree(true);
    this.flow.subscribe(e => {
      if (e.type === 'current' || e.type === 'waiting' || e.type === 'hands-free') this.handsFree.push(e);
      else this.events.push(e);
    });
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

  // A press and release of Add, as a tap.
  tap(): void {
    this.flow.pressAdd();
    void this.flow.releaseAdd();
  }

  // The camera has a frame. The capture is counted, so tests can see when a frame is copied.
  frame(): void {
    this.flow.frameAvailable(() => { this.captures++; return FRAME; });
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
  h.tap();
  assert.deepEqual(h.events, [{ type: 'needs-settings', at: 'add' }]);
});

test('Add does nothing without a barcode in view', () => {
  const h = new Harness();
  h.tap();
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
  h.tap();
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
  h.tap();
  assert.deepEqual(h.events, []);
});

test('a chosen date saves the item with its location and a quantity of one', async () => {
  const h = new Harness();
  h.location = 'Freezer';
  await h.scan(MILK.code);
  h.tap();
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
  h.tap();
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
  h.tap();
  h.flow.chooseDate('');
  await h.settle();
  h.events = [];
  h.tap();
  assert.deepEqual(h.events, [{ type: 'refused', name: 'Milk' }]);
  h.finishSaves();
  await h.settle();
});

test('the same product can be added again once its save has been saved', async () => {
  const h = new Harness();
  await h.scan(MILK.code);
  h.tap();
  h.flow.chooseDate('');
  await h.settle();
  h.events = [];
  h.tap();
  assert.equal(h.events[0]?.type, 'chooser-opened');
});

test('an unconfirmed save keeps its barcode blocked and says to check the sheet', async () => {
  const h = new Harness();
  h.result = { ok: false, reason: 'unconfirmed' };
  await h.scan(MILK.code);
  h.tap();
  h.flow.chooseDate('');
  await h.settle();
  assert.deepEqual(h.events.slice(-1), [{ type: 'save-failed', failure: { reason: 'unconfirmed' } }]);
  h.events = [];
  h.tap();
  assert.deepEqual(h.events, [{ type: 'refused', name: 'Milk' }]);
});

test('each confirmed add sends its own id, and the retries of one add keep theirs', async () => {
  const h = new Harness();
  await h.scan(MILK.code);
  h.tap();
  h.flow.chooseDate('');
  await h.settle();
  await h.scan(PASTA.code);
  h.tap();
  h.flow.chooseDate('');
  await h.settle();
  assert.deepEqual(h.ids, ['id-1', 'id-2']);
});

test('a rejected key says so and frees the barcode for a retry', async () => {
  const h = new Harness();
  h.result = { ok: false, reason: 'forbidden' };
  await h.scan(MILK.code);
  h.tap();
  h.flow.chooseDate('');
  await h.settle();
  assert.deepEqual(h.events.slice(-1), [{ type: 'save-failed', failure: { reason: 'forbidden' } }]);
  h.events = [];
  h.tap();
  assert.equal(h.events[0].type, 'chooser-opened');
});

test('a lost connection says no connection', async () => {
  const h = new Harness();
  h.result = { ok: false, reason: 'network', detail: 'offline' };
  await h.scan(MILK.code);
  h.tap();
  h.flow.chooseDate('');
  await h.settle();
  assert.deepEqual(h.events.slice(-1), [{ type: 'save-failed', failure: { reason: 'network' } }]);
});

test('a rejection shows the server text, or Not added when there is none', async () => {
  const h = new Harness();
  await h.scan(MILK.code);
  h.result = { ok: false, reason: 'rejected', detail: 'invalid item' };
  h.tap();
  h.flow.chooseDate('');
  await h.settle();
  assert.deepEqual(h.events.slice(-1), [{ type: 'save-failed', failure: { reason: 'rejected', detail: 'invalid item' } }]);
  h.result = { ok: false, reason: 'rejected', detail: '' };
  h.tap();
  h.flow.chooseDate('');
  await h.settle();
  assert.deepEqual(h.events.slice(-1), [{ type: 'save-failed', failure: { reason: 'rejected', detail: '' } }]);
});

test('a save in progress does not block the next add', async () => {
  const h = new Harness();
  h.holdSaves = true;
  await h.scan(MILK.code);
  h.tap();
  h.flow.chooseDate('');
  await h.scan(PASTA.code);
  h.tap();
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
  h.tap();
  assert.deepEqual(h.events, [{ type: 'needs-settings', at: 'add' }]);
  await h.scan(MILK.code);
  h.configured = false;
  h.tap();
  assert.deepEqual(h.events.slice(-1), [{ type: 'needs-settings', at: 'add' }]);
});

test('after cancel, a late date choice saves nothing', async () => {
  const h = new Harness();
  await h.scan(MILK.code);
  h.tap();
  h.flow.cancel();
  h.flow.chooseDate('');
  await h.settle();
  assert.deepEqual(h.sent, []);
});

test('a date is only accepted once per choice', async () => {
  const h = new Harness();
  await h.scan(MILK.code);
  h.tap();
  h.flow.chooseDate('');
  h.flow.chooseDate('');
  await h.settle();
  assert.equal(h.sent.length, 1);
});

test('a save in progress blocks a repeat of the same product', async () => {
  const h = new Harness();
  h.holdSaves = true;
  await h.scan(MILK.code);
  h.tap();
  h.flow.chooseDate('');
  await h.settle();
  h.events = [];
  h.tap();
  assert.deepEqual(h.events, [{ type: 'refused', name: 'Milk' }]);
  h.finishSaves();
  await h.settle();
});

test('holding Add reads the date, and releasing saves the item with it', async () => {
  const reader = new FakeReader();
  const h = new Harness(reader);
  await h.scan(MILK.code, '2027-03-12');
  h.flow.pressAdd();
  reader.answers.push({ date: '2027-06-01' });
  h.frame();
  await h.settle();
  await h.flow.releaseAdd();
  await h.settle();
  assert.deepEqual(h.events, [
    { type: 'scan-started', name: 'Milk' },
    { type: 'scan-read', date: '2027-06-01' },
    { type: 'scan-ended' },
    { type: 'saving', name: 'Milk' },
    { type: 'saved', name: 'Milk' }
  ]);
  assert.equal(h.sent[0]?.expiry, '2027-06-01');
});

test('the newest date read while held is the one saved', async () => {
  const reader = new FakeReader();
  const h = new Harness(reader);
  await h.scan(MILK.code);
  h.flow.pressAdd();
  reader.answers.push({ date: '2027-01-01' }, null, { date: '2027-02-02' });
  for (let i = 0; i < 3; i++) { h.frame(); await h.settle(); }
  await h.flow.releaseAdd();
  await h.settle();
  assert.equal(h.sent[0]?.expiry, '2027-02-02');
});

test('releasing with no date read opens the date choice, pre-set to the date in the code', async () => {
  const reader = new FakeReader();
  const h = new Harness(reader);
  await h.scan(MILK.code, '2027-03-12');
  h.flow.pressAdd();
  reader.answers.push(null);
  h.frame();
  await h.settle();
  await h.flow.releaseAdd();
  assert.deepEqual(h.events, [
    { type: 'scan-started', name: 'Milk' },
    { type: 'scan-ended' },
    { type: 'chooser-opened', name: 'Milk', codeExpiry: '2027-03-12' }
  ]);
  assert.deepEqual(h.sent, []);
});

test('a release that comes while a frame is being read waits for it and keeps its date', async () => {
  const reader = new FakeReader();
  const h = new Harness(reader);
  await h.scan(MILK.code);
  h.flow.pressAdd();
  let open!: () => void;
  reader.gate = new Promise<void>(resolve => { open = resolve; });
  reader.answers.push({ date: '2027-04-04' });
  h.frame();
  const released = h.flow.releaseAdd();
  open();
  await released;
  await h.settle();
  assert.equal(h.sent[0]?.expiry, '2027-04-04');
});

test('the camera is copied only while Add is held, and one frame is read at a time', async () => {
  const reader = new FakeReader();
  const h = new Harness(reader);
  await h.scan(MILK.code, '2027-03-12');   // a date already known, so no hands-free read is running
  h.frame();
  assert.equal(h.captures, 0, 'no press, no copy');

  let open!: () => void;
  reader.gate = new Promise<void>(resolve => { open = resolve; });
  h.flow.pressAdd();
  h.frame();
  h.frame();
  assert.equal(h.captures, 1);
  assert.equal(reader.reads, 1);

  open();
  reader.gate = null;
  const released = h.flow.releaseAdd();
  await released;
  h.frame();
  assert.equal(h.captures, 1, 'after release, no copy');
});

test('a reader error or a reading that is not a date is skipped', async () => {
  const reader = new FakeReader();
  const h = new Harness(reader);
  await h.scan(MILK.code);
  h.flow.pressAdd();
  reader.answers.push(new Error('model failed'), { date: '12/03/2027' } as DateReading);
  h.frame();
  await h.settle();
  h.frame();
  await h.settle();
  await h.flow.releaseAdd();
  assert.deepEqual(h.events.filter(e => e.type === 'scan-read'), []);
  assert.equal(h.events[h.events.length - 1]?.type, 'chooser-opened');
});

test('a cancelled press saves nothing, even after a date was read', async () => {
  const reader = new FakeReader();
  const h = new Harness(reader);
  await h.scan(MILK.code);
  h.flow.pressAdd();
  reader.answers.push({ date: '2027-05-05' });
  h.frame();
  await h.settle();
  h.flow.abandonAdd();
  await h.flow.releaseAdd();
  await h.settle();
  assert.deepEqual(h.sent, []);
  assert.deepEqual(h.events.slice(-1), [{ type: 'scan-ended' }]);
});

test('without a date reader, a press and release is the old tap: the date choice opens', async () => {
  const h = new Harness();
  await h.scan(MILK.code, '2027-03-12');
  h.flow.pressAdd();
  await h.flow.releaseAdd();
  assert.deepEqual(h.events, [{ type: 'chooser-opened', name: 'Milk', codeExpiry: '2027-03-12' }]);
});

// Hands-free: one item at a time. An item saves when the camera moves on, and an item without a date waits for one.
test('a complete item saves when the next barcode comes into view, not before', async () => {
  const h = new Harness();
  await h.scan(MILK.code, '2027-03-12');
  assert.equal(h.sent.length, 0);
  await h.scan(PASTA.code);
  assert.equal(h.sent.length, 1);
  assert.equal(h.sent[0]?.barcode, MILK.code);
  assert.equal(h.sent[0]?.expiry, '2027-03-12');
});

test('a complete item saves when nothing is in view any more', async () => {
  const h = new Harness();
  await h.scan(MILK.code, '2027-03-12');
  h.flow.targetLost();
  await h.settle();
  assert.equal(h.sent.length, 1);
});

test('a barcode that stays in view is added once', async () => {
  const h = new Harness();
  await h.scan(MILK.code, '2027-03-12');
  await h.scan(MILK.code, '2027-03-12');
  await h.scan(MILK.code, '2027-03-12');
  h.flow.targetLost();
  await h.settle();
  assert.equal(h.sent.length, 1);
});

test('an identical item is added again only after the first has left the view', async () => {
  const h = new Harness();
  await h.scan(MILK.code, '2027-03-12');
  h.flow.targetLost();
  await h.settle();   // the first save finishes before the second can is seen
  await h.scan(MILK.code, '2027-03-12');
  h.flow.targetLost();
  await h.settle();
  assert.equal(h.sent.length, 2);
});

test('an item with no date waits in the list, and is not saved with a guessed date', async () => {
  const h = new Harness();
  await h.scan(MILK.code);
  await h.scan(PASTA.code);
  assert.equal(h.sent.length, 0);
  const last = h.handsFree[h.handsFree.length - 1];
  assert.deepEqual(last, { type: 'waiting', items: [{ code: MILK.code, name: 'Milk' }] });
});

test('choosing a date for a waiting item saves it and empties the list', async () => {
  const h = new Harness();
  await h.scan(MILK.code);
  await h.scan(PASTA.code);
  h.flow.chooseWaiting(MILK.code);
  h.events = [];
  h.flow.chooseDate('2027-05-01');
  await h.settle();
  assert.equal(h.sent[0]?.expiry, '2027-05-01');
  assert.deepEqual(h.handsFree[h.handsFree.length - 1], { type: 'waiting', items: [] });
});

test('cancelling the date choice for a waiting item puts it back on the list', async () => {
  const h = new Harness();
  await h.scan(MILK.code);
  await h.scan(PASTA.code);
  h.flow.chooseWaiting(MILK.code);
  h.flow.cancel();
  await h.settle();
  assert.equal(h.sent.length, 0);
  assert.deepEqual(h.handsFree[h.handsFree.length - 1], { type: 'waiting', items: [{ code: MILK.code, name: 'Milk' }] });
});

test('a waiting item whose save is not confirmed comes back with the same id when the same date is chosen', async () => {
  const h = new Harness();
  h.result = { ok: false, reason: 'unconfirmed' };
  await h.scan(MILK.code);
  await h.scan(PASTA.code);
  h.flow.chooseWaiting(MILK.code);
  h.flow.chooseDate('2027-05-01');
  await h.settle();
  h.flow.chooseWaiting(MILK.code);
  h.flow.chooseDate('2027-05-01');
  await h.settle();
  assert.equal(h.ids.length, 2);
  assert.equal(h.ids[0], h.ids[1]);
});

test('a date read from the camera completes a waiting item, which saves when the camera moves on', async () => {
  const reader = new FakeReader();
  const h = new Harness(reader);
  await h.scan(MILK.code);
  reader.answers.push({ date: '2027-06-01' });
  h.frame();
  await h.settle();
  assert.equal(h.sent.length, 0);
  await h.scan(PASTA.code);
  assert.equal(h.sent[0]?.expiry, '2027-06-01');
});

test('a held Add on a barcode that is also the current item adds it once', async () => {
  const h = new Harness();
  await h.scan(MILK.code, '2027-03-12');
  h.tap();
  h.flow.chooseDate('2027-03-12');
  await h.settle();
  await h.scan(PASTA.code);
  h.flow.targetLost();
  await h.settle();
  assert.equal(h.sent.length, 1);
});

test('hands-free is off by default, so pointing the camera saves nothing', async () => {
  const h = new Harness(undefined, false);
  await h.scan(MILK.code, '2027-03-12');
  await h.scan(PASTA.code, '2027-03-12');
  h.flow.targetLost();
  await h.settle();
  assert.equal(h.sent.length, 0);
});

test('switching hands-free off saves a complete item and keeps the one that needs a date on the list', async () => {
  const h = new Harness();
  await h.scan(MILK.code, '2027-03-12');
  h.flow.setHandsFree(false);
  await h.settle();
  assert.equal(h.sent.length, 1);
  h.flow.setHandsFree(true);
  await h.scan(PASTA.code);
  h.flow.setHandsFree(false);
  await h.settle();
  assert.equal(h.sent.length, 1);
  assert.deepEqual(h.handsFree[h.handsFree.length - 1], { type: 'waiting', items: [{ code: PASTA.code, name: 'Pasta' }] });
});

test('an item whose barcode is turned over stays current until its date is read', async () => {
  const reader = new FakeReader();
  const h = new Harness(reader);
  await h.scan(MILK.code);
  h.flow.targetLost();
  await h.settle();
  assert.equal(h.sent.length, 0);
  assert.deepEqual(h.handsFree[h.handsFree.length - 1], { type: 'current', view: { code: MILK.code, name: 'Milk', needsDate: true } });
  reader.answers.push({ date: '2027-06-01' });
  h.frame();
  await h.settle();
  h.flow.targetLost();
  await h.settle();
  assert.equal(h.sent.length, 1);
  assert.equal(h.sent[0]?.expiry, '2027-06-01');
});

test('the same barcode back in view after a turnover is the same item, not a second one', async () => {
  const h = new Harness();
  await h.scan(MILK.code);
  h.flow.targetLost();
  await h.scan(MILK.code);
  h.flow.targetLost();
  await h.settle();
  assert.equal(h.sent.length, 0);
});

test('a different barcode ends an item that is still missing its date, and it waits for one', async () => {
  const h = new Harness();
  await h.scan(MILK.code);
  h.flow.targetLost();
  await h.scan(PASTA.code);
  assert.equal(h.sent.length, 0);
  assert.deepEqual(h.handsFree[h.handsFree.length - 1], { type: 'waiting', items: [{ code: MILK.code, name: 'Milk' }] });
});

test('cancelling the item on the camera drops it, and it is not added while it stays in view', async () => {
  const h = new Harness();
  await h.scan(MILK.code);
  h.flow.cancel();
  await h.scan(MILK.code);
  h.flow.targetLost();
  await h.settle();
  assert.equal(h.sent.length, 0);
});

test('an incomplete reading, with no day or no year, is not used as the date', async () => {
  const reader = new FakeReader();
  const h = new Harness(reader);
  await h.scan(MILK.code);
  reader.answers.push({ date: '2027-06' }, { date: '2027' });
  h.frame();
  await h.settle();
  h.frame();
  await h.settle();
  h.flow.targetLost();
  await h.settle();
  assert.equal(h.sent.length, 0);
  assert.deepEqual(h.handsFree[h.handsFree.length - 1], { type: 'current', view: { code: MILK.code, name: 'Milk', needsDate: true } });
});
