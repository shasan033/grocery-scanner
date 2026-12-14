import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBody, interpret, parseReply } from '../src/adapters/sheet-gateway.js';

test('parseReply reads objects and rejects anything else', () => {
  assert.deepEqual(parseReply('{"ok":true}'), { ok: true });
  assert.equal(parseReply('<html>not json</html>'), null);
  assert.equal(parseReply('null'), null);
  assert.equal(parseReply('"text"'), null);
});

test('a check body has no item, an add body carries it', () => {
  assert.equal(buildBody('k'), '{"v":1,"key":"k"}');
  assert.equal(buildBody('k', { name: 'Oat drink' }), '{"v":1,"key":"k","item":{"name":"Oat drink"}}');
});

test('interpret turns the raw reply into the inventory response', () => {
  assert.deepEqual(interpret(200, '{"ok":true}'), { kind: 'ok' });
  assert.deepEqual(interpret(200, '{"ok":false,"error":"forbidden"}'), { kind: 'forbidden' });
  assert.deepEqual(interpret(200, '{"ok":false,"error":"invalid item"}'), { kind: 'rejected', error: 'invalid item' });
  assert.deepEqual(interpret(200, '{"ok":false}'), { kind: 'rejected', error: null });
  assert.deepEqual(interpret(302, '<html>'), { kind: 'no-json', status: 302, text: '<html>' });
});
