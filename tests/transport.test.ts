import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FetchTransport } from '../src/sheet-api/index.js';

// The sheet request must need no CORS preflight: plain text, no cookies. Apps Script cannot answer a preflight.
test('the sheet request is text/plain with no cookies', async () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    return new Response('{"ok":true}');
  }) as typeof fetch;
  try {
    const r = await new FetchTransport().post('https://script.example/exec', '{}');
    assert.deepEqual(r, { kind: 'reply', status: 200, text: '{"ok":true}' });
  } finally {
    globalThis.fetch = realFetch;
  }
  assert.equal(calls.length, 1);
  assert.equal(calls[0].init.credentials, 'omit');
  assert.deepEqual(calls[0].init.headers, { 'Content-Type': 'text/plain' });
});

test('a network failure is reported as failed, not thrown', async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async () => { throw new TypeError('Failed to fetch'); }) as typeof fetch;
  try {
    const r = await new FetchTransport().post('https://script.example/exec', '{}');
    assert.deepEqual(r, { kind: 'failed', detail: 'Failed to fetch' });
  } finally {
    globalThis.fetch = realFetch;
  }
});
