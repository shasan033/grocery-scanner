import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeLink } from '../src/settings/url.js';
import { validateCredentials } from '../src/settings/credentials.js';
import { ConnectionSettings } from '../src/settings/index.js';
import type { CredentialStore, StoredValues } from '../src/settings/index.js';

// A made-up deployment ID. Real ones are never committed.
const ID = 'AKfycbxFAKEFAKEFAKEFAKEFAKEFAKEFAKEFAKE000000000000000000000000';
const CLEAN = `https://script.google.com/macros/s/${ID}/exec`;

// A fake store: the real one is LocalStorageStore.
class MemoryStore implements CredentialStore {
  constructor(public values: StoredValues = { url: '', key: '' }) {}
  read(): StoredValues { return this.values; }
  write(url: string, key: string): void { this.values = { url, key }; }
}

test('a clean link is kept', () => {
  assert.equal(normalizeLink(CLEAN), CLEAN);
});

test('surrounding spaces and a trailing slash are removed', () => {
  assert.equal(normalizeLink(`  ${CLEAN}/  `), CLEAN);
});

test('a /u/N/ account segment is removed, before or after macros', () => {
  assert.equal(normalizeLink(`https://script.google.com/macros/u/2/s/${ID}/exec`), CLEAN);
  assert.equal(normalizeLink(`https://script.google.com/u/2/macros/s/${ID}/exec`), CLEAN);
});

test('an /a/<domain>/ segment is removed', () => {
  assert.equal(normalizeLink(`https://script.google.com/a/example.com/macros/s/${ID}/exec`), CLEAN);
  assert.equal(normalizeLink(`https://script.google.com/macros/a/*/s/${ID}/exec`), CLEAN);
});

test('other hosts, http and other paths are refused', () => {
  assert.equal(normalizeLink(`http://script.google.com/macros/s/${ID}/exec`), null);
  assert.equal(normalizeLink(`https://evil.example/macros/s/${ID}/exec`), null);
  assert.equal(normalizeLink(`https://script.google.com/macros/s/${ID}/dev`), null);
  assert.equal(normalizeLink(''), null);
  assert.equal(normalizeLink(undefined), null);
});

test('validateCredentials refuses a bad link first', () => {
  assert.deepEqual(validateCredentials('nope', 'x'.repeat(16)), { ok: false, reason: 'bad-url' });
});

test('validateCredentials refuses a short key', () => {
  assert.deepEqual(validateCredentials(CLEAN, 'short'), { ok: false, reason: 'short-key' });
});

test('validateCredentials trims the key and cleans the link', () => {
  const key = '  ' + 'k'.repeat(16) + '  ';
  assert.deepEqual(validateCredentials(`${CLEAN}/`, key), { ok: true, url: CLEAN, key: 'k'.repeat(16) });
});

test('ConnectionSettings returns null until both values are stored', () => {
  const store = new MemoryStore({ url: CLEAN, key: '' });
  const settings = new ConnectionSettings(store);
  assert.equal(settings.get(), null);
  store.write(CLEAN, 'k'.repeat(16));
  assert.deepEqual(settings.get(), { url: CLEAN, key: 'k'.repeat(16) });
});
