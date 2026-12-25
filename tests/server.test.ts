// Tests the real server/Api.gs, run in a sandbox with fake Apps Script services.
// The contract test feeds the page's own request body into the server, so the two cannot drift apart silently.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { buildBody } from '../src/sheet-api/payload.js';
import type { ItemPayload } from '../src/sheet-api/types.js';

const KEY = 'k'.repeat(20);
const ID = 'a1b2c3d4-e5f6-4789-8abc-def012345678';
const ID2 = 'b1b2c3d4-e5f6-4789-8abc-def012345678';
const ITEM: ItemPayload = {
  name: 'Milk', brand: 'Acme', barcode: '5012345678905', quantity: 1, unit: 'pcs', expiry: '2027-03-12',
  location: 'Freezer', nutrition: { kcal: 64, fat: null, satFat: null, carbs: null, sugars: null, fiber: null, protein: null, salt: null }, notes: ''
};

class FakeSheet {
  rows: unknown[][] = [];
  failAppends = false;
  appendRow(row: unknown[]): void {
    if (this.failAppends) throw new Error('sheet unavailable');
    this.rows.push(row);
  }
  getLastRow(): number { return this.rows.length; }
  getRange(row: number, col: number, numRows = 1): { getValues(): unknown[][]; getValue(): unknown } {
    const slice = this.rows.slice(row - 1, row - 1 + numRows).map(r => [r[col - 1]]);
    return { getValues: () => slice, getValue: () => (slice[0] ? slice[0][0] : '') };
  }
  deleteRow(row: number): void { this.rows.splice(row - 1, 1); }
}

interface Server {
  post(body: string): { ok?: boolean; error?: string; ids?: boolean; duplicate?: boolean };
  inventory: FakeSheet;
  requests: () => FakeSheet | undefined;
  lockBusy: boolean;
}

// Loads the script into a fresh sandbox, with fresh sheets and a fresh lock.
function loadServer(): Server {
  const src = readFileSync('server/Api.gs', 'utf8');
  const inventory = new FakeSheet();
  const sheets: Record<string, FakeSheet> = { Inventory: inventory };
  const state = { lockBusy: false };
  const ss = {
    getSheetByName: (name: string) => sheets[name],
    insertSheet: (name: string) => { sheets[name] = new FakeSheet(); return sheets[name]; }
  };
  const context = {
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (content: string) => ({ content, setMimeType() { return this; } })
    },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k: string) => (k === 'API_KEY' ? KEY : null) }) },
    LockService: { getScriptLock: () => ({ waitLock() { if (state.lockBusy) throw new Error('timeout'); }, releaseLock() {} }) },
    SpreadsheetApp: { getActiveSpreadsheet: () => ss },
    Date, JSON, Number, Object, Array, String, Error, RegExp, isFinite
  };
  vm.runInNewContext(src, context);
  const doPost = (context as unknown as { doPost(e: unknown): { content: string } }).doPost;
  return {
    post: body => JSON.parse(doPost({ postData: { contents: body } }).content),
    inventory,
    requests: () => sheets['Requests'],
    get lockBusy() { return state.lockBusy; },
    set lockBusy(v: boolean) { state.lockBusy = v; }
  } as Server;
}

test('a connection check with the right key says ok and that ids are supported, and writes nothing', () => {
  const s = loadServer();
  assert.deepEqual(s.post(JSON.stringify({ v: 1, key: KEY })), { ok: true, ids: true });
  assert.equal(s.inventory.rows.length, 0);
});

test('a wrong key is forbidden and writes nothing', () => {
  const s = loadServer();
  assert.deepEqual(s.post(JSON.stringify({ v: 1, key: 'x'.repeat(20), id: ID, item: ITEM })), { ok: false, error: 'forbidden' });
  assert.equal(s.inventory.rows.length, 0);
});

test('an add with an id saves one row and records the id', () => {
  const s = loadServer();
  assert.deepEqual(s.post(buildBody(KEY, ITEM, ID)), { ok: true });
  assert.equal(s.inventory.rows.length, 1);
  assert.equal(s.requests()?.rows.length, 1);
});

test('the same id sent again is saved once and says duplicate', () => {
  const s = loadServer();
  s.post(buildBody(KEY, ITEM, ID));
  assert.deepEqual(s.post(buildBody(KEY, ITEM, ID)), { ok: true, duplicate: true });
  assert.equal(s.inventory.rows.length, 1);
});

test('two different ids are two saves', () => {
  const s = loadServer();
  s.post(buildBody(KEY, ITEM, ID));
  s.post(buildBody(KEY, ITEM, ID2));
  assert.equal(s.inventory.rows.length, 2);
});

test('an add without an id is saved as before, for pages that predate ids', () => {
  const s = loadServer();
  assert.deepEqual(s.post(buildBody(KEY, ITEM)), { ok: true });
  assert.equal(s.inventory.rows.length, 1);
  assert.equal(s.requests(), undefined);
});

test('a malformed id is a bad request and writes nothing', () => {
  const s = loadServer();
  assert.deepEqual(s.post(JSON.stringify({ v: 1, key: KEY, id: 'short', item: ITEM })), { ok: false, error: 'bad request' });
  assert.deepEqual(s.post(JSON.stringify({ v: 1, key: KEY, id: 42, item: ITEM })), { ok: false, error: 'bad request' });
  assert.equal(s.inventory.rows.length, 0);
});

test('an invalid item is refused and writes nothing', () => {
  const s = loadServer();
  const bad = { ...ITEM, name: '' };
  assert.deepEqual(s.post(buildBody(KEY, bad, ID)), { ok: false, error: 'invalid item' });
  assert.equal(s.inventory.rows.length, 0);
  assert.equal(s.requests()?.rows.length ?? 0, 0);
});

test('a failed write forgets the id, so the retry with the same id saves', () => {
  const s = loadServer();
  s.inventory.failAppends = true;
  assert.deepEqual(s.post(buildBody(KEY, ITEM, ID)), { ok: false, error: 'save failed' });
  assert.equal(s.requests()?.rows.length, 0);
  s.inventory.failAppends = false;
  assert.deepEqual(s.post(buildBody(KEY, ITEM, ID)), { ok: true });
  assert.equal(s.inventory.rows.length, 1);
});

test('when the lock cannot be taken, nothing is written and the reply says busy', () => {
  const s = loadServer();
  s.lockBusy = true;
  assert.deepEqual(s.post(buildBody(KEY, ITEM, ID)), { ok: false, error: 'busy' });
  assert.equal(s.inventory.rows.length, 0);
});
