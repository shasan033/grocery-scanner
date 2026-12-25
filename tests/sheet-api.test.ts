import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SheetApi } from '../src/sheet-api/index.js';
import { buildBody, parseReply } from '../src/sheet-api/payload.js';
import type { CredentialSource, Credentials, ItemPayload, Transport, TransportReply } from '../src/sheet-api/index.js';

// A fake transport that records requests and replies with a canned answer.
class FakeTransport implements Transport {
  sent: { url: string; body: string }[] = [];
  constructor(private reply: TransportReply) {}
  async post(url: string, body: string): Promise<TransportReply> {
    this.sent.push({ url, body });
    return this.reply;
  }
}

class FixedCredentials implements CredentialSource {
  constructor(private value: Credentials | null) {}
  get(): Credentials | null { return this.value; }
}

const creds: Credentials = { url: 'https://script.google.com/macros/s/ID/exec', key: 'k'.repeat(16) };
const item: ItemPayload = {
  name: 'Oat drink', brand: 'Acme', barcode: '5012345678905', quantity: 1, unit: 'pcs', expiry: '',
  location: 'Fridge', nutrition: { kcal: 120, fat: null, satFat: null, carbs: null, sugars: null, fiber: null, protein: null, salt: null }, notes: ''
};
const ok = (text: string): TransportReply => ({ kind: 'reply', status: 200, text });

test('addItem sends the item with the key and reports ok', async () => {
  const t = new FakeTransport(ok('{"ok":true}'));
  const api = new SheetApi(new FixedCredentials(creds), t);
  assert.deepEqual(await api.addItem(item), { ok: true });
  assert.equal(t.sent[0]?.url, creds.url);
  assert.equal(t.sent[0]?.body, buildBody(creds.key, item));
});

test('addItem maps forbidden, rejected and no-reply outcomes', async () => {
  assert.deepEqual(await new SheetApi(new FixedCredentials(creds), new FakeTransport(ok('{"ok":false,"error":"forbidden"}'))).addItem(item), { ok: false, reason: 'forbidden' });
  assert.deepEqual(await new SheetApi(new FixedCredentials(creds), new FakeTransport(ok('{"ok":false,"error":"invalid item"}'))).addItem(item), { ok: false, reason: 'rejected', detail: 'invalid item' });
  assert.deepEqual(await new SheetApi(new FixedCredentials(creds), new FakeTransport({ kind: 'failed', detail: 'Failed to fetch' })).addItem(item), { ok: false, reason: 'network', detail: 'Failed to fetch' });
  assert.deepEqual(await new SheetApi(new FixedCredentials(creds), new FakeTransport(ok('<html>'))).addItem(item), { ok: false, reason: 'network', detail: 'no JSON reply' });
});

test('addItem refuses to send without credentials', async () => {
  const t = new FakeTransport(ok('{"ok":true}'));
  assert.deepEqual(await new SheetApi(new FixedCredentials(null), t).addItem(item), { ok: false, reason: 'no-credentials' });
  assert.equal(t.sent.length, 0);
});

test('testConnection sends a body with no item and uses explicit credentials first', async () => {
  const t = new FakeTransport(ok('{"ok":true}'));
  const api = new SheetApi(new FixedCredentials(null), t);
  assert.deepEqual(await api.testConnection(creds), { ok: true });
  assert.equal(t.sent[0]?.body, '{"v":1,"key":"' + creds.key + '"}');
});

test('testConnection reports a non-API page, a wrong key and a server error', async () => {
  const api = (r: TransportReply) => new SheetApi(new FixedCredentials(creds), new FakeTransport(r));
  assert.deepEqual(await api(ok('<html>sign in</html>')).testConnection(), { ok: false, reason: 'not-api', status: 200, detail: '<html>sign in</html>' });
  assert.deepEqual(await api(ok('{"ok":false,"error":"forbidden"}')).testConnection(), { ok: false, reason: 'forbidden' });
  assert.deepEqual(await api(ok('{"ok":false,"error":"unsupported version"}')).testConnection(), { ok: false, reason: 'server', detail: 'unsupported version' });
});

test('parseReply reads objects and rejects anything else', () => {
  assert.deepEqual(parseReply('{"ok":true}'), { ok: true });
  assert.equal(parseReply('<html>not json</html>'), null);
  assert.equal(parseReply('null'), null);
  assert.equal(parseReply('"text"'), null);
});

test('a connection check body has no item, an add body carries it', () => {
  assert.equal(buildBody('k'), '{"v":1,"key":"k"}');
  assert.equal(buildBody('k', item).startsWith('{"v":1,"key":"k","item":{"name":"Oat drink"'), true);
});

test('addItem sends the version, the key and every field of the item', async () => {
  const t = new FakeTransport(ok('{"ok":true}'));
  await new SheetApi(new FixedCredentials(creds), t).addItem({ ...item, expiry: '2027-03-12' });
  const sent = JSON.parse(t.sent[0]!.body);
  assert.equal(sent.v, 1);
  assert.equal(sent.key, creds.key);
  assert.equal(sent.item.name, 'Oat drink');
  assert.equal(sent.item.barcode, '5012345678905');
  assert.equal(sent.item.expiry, '2027-03-12');
  assert.equal(sent.item.location, 'Fridge');
  assert.equal(sent.item.quantity, 1);
});
