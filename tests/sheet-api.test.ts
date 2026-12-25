import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SheetApi } from '../src/sheet-api/index.js';
import { buildBody, parseReply } from '../src/sheet-api/payload.js';
import type { CredentialSource, Credentials, ItemPayload, Transport, TransportReply } from '../src/sheet-api/index.js';

// A fake transport that records requests and answers from a script: each call takes the next reply, and the last one repeats.
class ScriptedTransport implements Transport {
  sent: { url: string; body: string }[] = [];
  constructor(private replies: TransportReply[]) {}
  async post(url: string, body: string): Promise<TransportReply> {
    this.sent.push({ url, body });
    const r = this.replies.length > 1 ? this.replies.shift()! : this.replies[0]!;
    return r;
  }
}

class FixedCredentials implements CredentialSource {
  constructor(private value: Credentials | null) {}
  get(): Credentials | null { return this.value; }
}

const creds: Credentials = { url: 'https://script.google.com/macros/s/ID/exec', key: 'k'.repeat(16) };
const ID = 'a1b2c3d4-e5f6-4789-8abc-def012345678';
const item: ItemPayload = {
  name: 'Oat drink', brand: 'Acme', barcode: '5012345678905', quantity: 1, unit: 'pcs', expiry: '',
  location: 'Fridge', nutrition: { kcal: 120, fat: null, satFat: null, carbs: null, sugars: null, fiber: null, protein: null, salt: null }, notes: ''
};
const ok = (text: string): TransportReply => ({ kind: 'reply', status: 200, text });
const failed: TransportReply = { kind: 'failed', detail: 'Failed to fetch' };
// The connection check answer of a server that accepts ids, and of one that predates them.
const WITH_IDS = ok('{"ok":true,"ids":true}');
const WITHOUT_IDS = ok('{"ok":true}');
const noWait = async () => {};

// An api with a scripted transport. The first call is always the connection check the add makes to learn about ids.
function api(replies: TransportReply[]) {
  const t = new ScriptedTransport(replies);
  return { t, api: new SheetApi(new FixedCredentials(creds), t, noWait) };
}

test('a connection check reports whether the server accepts ids', async () => {
  assert.deepEqual(await api([WITH_IDS]).api.testConnection(creds), { ok: true, ids: true });
  assert.deepEqual(await api([WITHOUT_IDS]).api.testConnection(creds), { ok: true, ids: false });
});

test('testConnection reports a non-API page, a wrong key and a server error', async () => {
  const one = (r: TransportReply) => new SheetApi(new FixedCredentials(creds), new ScriptedTransport([r]), noWait);
  assert.deepEqual(await one(ok('<html>sign in</html>')).testConnection(), { ok: false, reason: 'not-api', status: 200, detail: '<html>sign in</html>' });
  assert.deepEqual(await one(ok('{"ok":false,"error":"forbidden"}')).testConnection(), { ok: false, reason: 'forbidden' });
  assert.deepEqual(await one(ok('{"ok":false,"error":"unsupported version"}')).testConnection(), { ok: false, reason: 'server', detail: 'unsupported version' });
});

test('parseReply reads objects and rejects anything else', () => {
  assert.deepEqual(parseReply('{"ok":true}'), { ok: true });
  assert.equal(parseReply('<html>not json</html>'), null);
  assert.equal(parseReply('null'), null);
  assert.equal(parseReply('"text"'), null);
});

test('a connection check body has no item, an add body carries it, and an id only when given', () => {
  assert.equal(buildBody('k'), '{"v":1,"key":"k"}');
  assert.equal(buildBody('k', item).startsWith('{"v":1,"key":"k","item":{"name":"Oat drink"'), true);
  assert.equal(JSON.parse(buildBody('k', item, ID)).id, ID);
  assert.equal(JSON.parse(buildBody('k', item)).id, undefined);
});

test('addItem sends the version, the key, the id and every field of the item', async () => {
  const { t, api: a } = api([WITH_IDS, ok('{"ok":true}')]);
  assert.deepEqual(await a.addItem({ ...item, expiry: '2027-03-12' }, ID), { ok: true });
  const sent = JSON.parse(t.sent[1]!.body);
  assert.equal(sent.v, 1);
  assert.equal(sent.key, creds.key);
  assert.equal(sent.id, ID);
  assert.equal(sent.item.name, 'Oat drink');
  assert.equal(sent.item.barcode, '5012345678905');
  assert.equal(sent.item.expiry, '2027-03-12');
  assert.equal(sent.item.location, 'Fridge');
  assert.equal(sent.item.quantity, 1);
});

test('a server without ids gets one try and no id, as before', async () => {
  const { t, api: a } = api([WITHOUT_IDS, failed]);
  assert.deepEqual(await a.addItem(item, ID), { ok: false, reason: 'network', detail: 'Failed to fetch' });
  assert.equal(t.sent.length, 2);
  assert.equal(JSON.parse(t.sent[1]!.body).id, undefined);
});

test('a lost reply is retried with the same id until it gets an answer', async () => {
  const { t, api: a } = api([WITH_IDS, failed, ok('<html>busy</html>'), ok('{"ok":true}')]);
  assert.deepEqual(await a.addItem(item, ID), { ok: true });
  const ids = t.sent.slice(1).map(s => JSON.parse(s.body).id);
  assert.deepEqual(ids, [ID, ID, ID]);
});

test('when every try gets no reply, the add is unconfirmed, not failed', async () => {
  const { t, api: a } = api([WITH_IDS, failed]);
  assert.deepEqual(await a.addItem(item, ID), { ok: false, reason: 'unconfirmed' });
  assert.equal(t.sent.length, 1 + 4);
  assert.ok(t.sent.slice(1).every(s => JSON.parse(s.body).id === ID));
});

test('busy means nothing was written, so it is retried', async () => {
  const { t, api: a } = api([WITH_IDS, ok('{"ok":false,"error":"busy"}'), ok('{"ok":true}')]);
  assert.deepEqual(await a.addItem(item, ID), { ok: true });
  assert.equal(t.sent.length, 3);
});

test('a forbidden key or a rejected item is final and not retried', async () => {
  const forbidden = api([WITH_IDS, ok('{"ok":false,"error":"forbidden"}')]);
  assert.deepEqual(await forbidden.api.addItem(item, ID), { ok: false, reason: 'forbidden' });
  assert.equal(forbidden.t.sent.length, 2);
  const rejected = api([WITH_IDS, ok('{"ok":false,"error":"invalid item"}')]);
  assert.deepEqual(await rejected.api.addItem(item, ID), { ok: false, reason: 'rejected', detail: 'invalid item' });
  assert.equal(rejected.t.sent.length, 2);
});

test('a rejection with no text says Not added', async () => {
  const { api: a } = api([WITH_IDS, ok('{"ok":false,"error":""}')]);
  assert.deepEqual(await a.addItem(item, ID), { ok: false, reason: 'rejected', detail: 'Not added' });
});

test('an add without credentials sends nothing', async () => {
  const t = new ScriptedTransport([WITH_IDS]);
  assert.deepEqual(await new SheetApi(new FixedCredentials(null), t, noWait).addItem(item, ID), { ok: false, reason: 'no-credentials' });
  assert.equal(t.sent.length, 0);
});

test('a failed support check is not remembered: the next add asks again', async () => {
  // Calls: check (fails), add (fails); then check (answers), add (ok).
  const { t, api: a } = api([failed, failed, WITH_IDS, ok('{"ok":true}')]);
  assert.deepEqual(await a.addItem(item, ID), { ok: false, reason: 'network', detail: 'Failed to fetch' });
  assert.deepEqual(await a.addItem(item, ID), { ok: true });
  assert.equal(t.sent.length, 4);
});
