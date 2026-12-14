import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Inventory } from '../src/inventory/index.js';
import type { ConnectionSource, ItemDraft, SheetConnection, SheetGateway, SheetRequest, SheetResponse } from '../src/inventory/index.js';

// A fake gateway: records each request and answers with a canned response.
class FakeGateway implements SheetGateway {
  sent: { connection: SheetConnection; request: SheetRequest }[] = [];
  constructor(private reply: SheetResponse) {}
  async send(connection: SheetConnection, request: SheetRequest): Promise<SheetResponse> {
    this.sent.push({ connection, request });
    return this.reply;
  }
}

class FixedConnection implements ConnectionSource {
  constructor(private value: SheetConnection | null) {}
  get(): SheetConnection | null { return this.value; }
}

const creds: SheetConnection = { url: 'https://script.google.com/macros/s/ID/exec', key: 'k'.repeat(16) };
const draft: ItemDraft = {
  name: 'Oat drink', brand: 'Acme', barcode: '5012345678905', expiry: '', location: 'Fridge',
  nutrition: { kcal: 120, fat: null, satFat: null, carbs: null, sugars: null, fiber: null, protein: null, salt: null }
};

test('add sends one record with the fixed quantity, unit and empty notes', async () => {
  const g = new FakeGateway({ kind: 'ok' });
  assert.deepEqual(await new Inventory(new FixedConnection(creds), g).add(draft), { ok: true });
  const req = g.sent[0]?.request;
  assert.equal(req?.kind, 'add');
  if (req?.kind === 'add') {
    assert.equal(req.item.quantity, 1);
    assert.equal(req.item.unit, 'pcs');
    assert.equal(req.item.notes, '');
    assert.equal(req.item.barcode, '5012345678905');
  }
  assert.deepEqual(g.sent[0]?.connection, creds);
});

test('add maps forbidden, rejected, unreachable and no-reply outcomes', async () => {
  const run = (r: SheetResponse) => new Inventory(new FixedConnection(creds), new FakeGateway(r)).add(draft);
  assert.deepEqual(await run({ kind: 'forbidden' }), { ok: false, reason: 'forbidden' });
  assert.deepEqual(await run({ kind: 'rejected', error: 'invalid item' }), { ok: false, reason: 'rejected', detail: 'invalid item' });
  assert.deepEqual(await run({ kind: 'rejected', error: '' }), { ok: false, reason: 'rejected', detail: 'Not added' });
  assert.deepEqual(await run({ kind: 'rejected', error: null }), { ok: false, reason: 'rejected', detail: 'Not added' });
  assert.deepEqual(await run({ kind: 'unreachable', detail: 'Failed to fetch' }), { ok: false, reason: 'network', detail: 'Failed to fetch' });
  assert.deepEqual(await run({ kind: 'no-json', status: 200, text: '<html>' }), { ok: false, reason: 'network', detail: 'no JSON reply' });
});

test('add refuses to send without credentials', async () => {
  const g = new FakeGateway({ kind: 'ok' });
  assert.deepEqual(await new Inventory(new FixedConnection(null), g).add(draft), { ok: false, reason: 'no-credentials' });
  assert.equal(g.sent.length, 0);
});

test('testConnection checks with no item and prefers explicit credentials', async () => {
  const g = new FakeGateway({ kind: 'ok' });
  const inv = new Inventory(new FixedConnection(null), g);
  assert.deepEqual(await inv.testConnection(creds), { ok: true });
  assert.deepEqual(g.sent[0]?.request, { kind: 'check' });
});

test('testConnection reports a non-API page, a wrong key and a server error', async () => {
  const run = (r: SheetResponse) => new Inventory(new FixedConnection(creds), new FakeGateway(r)).testConnection();
  assert.deepEqual(await run({ kind: 'no-json', status: 200, text: '<html>sign in</html>' }), { ok: false, reason: 'not-api', status: 200, detail: '<html>sign in</html>' });
  assert.deepEqual(await run({ kind: 'forbidden' }), { ok: false, reason: 'forbidden' });
  assert.deepEqual(await run({ kind: 'rejected', error: 'unsupported version' }), { ok: false, reason: 'server', detail: 'unsupported version' });
  assert.deepEqual(await run({ kind: 'rejected', error: null }), { ok: false, reason: 'server', detail: 'unknown' });
});
