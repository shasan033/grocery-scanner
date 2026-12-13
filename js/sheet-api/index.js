// Public entry point of sheet-api. The only place that sends items to the sheet.
// getCredentials() returns { url, key } or null. It is passed in, so this folder reads nothing itself.
// Outcomes:
//   { ok: true }
//   { ok: false, reason: 'no-credentials' | 'network' | 'forbidden' | 'rejected' | 'not-api' | 'server', detail? }
import { post } from './client.js';
import { buildBody, parseReply } from './payload.js';

export function createSheetApi(getCredentials) {

  // Connection check: a correct key with no item writes nothing.
  // creds is optional; the saved credentials are used when it is left out.
  async function testConnection(creds) {
    const c = creds || getCredentials();
    if (!c) return { ok: false, reason: 'no-credentials' };
    const r = await post(c.url, buildBody(c.key));
    if (!r.ok) return { ok: false, reason: 'network', detail: r.detail };
    const data = parseReply(r.text);
    if (!data) return { ok: false, reason: 'not-api', status: r.status, detail: r.text.slice(0, 80) };
    if (data.ok) return { ok: true };
    if (data.error === 'forbidden') return { ok: false, reason: 'forbidden' };
    return { ok: false, reason: 'server', detail: data.error || 'unknown' };
  }

  // Sends one finished item to the sheet.
  async function addItem(item) {
    const c = getCredentials();
    if (!c) return { ok: false, reason: 'no-credentials' };
    const r = await post(c.url, buildBody(c.key, item));
    if (!r.ok) return { ok: false, reason: 'network', detail: r.detail };
    const data = parseReply(r.text);
    if (!data) return { ok: false, reason: 'network', detail: 'no JSON reply' };
    if (data.ok) return { ok: true };
    if (data.error === 'forbidden') return { ok: false, reason: 'forbidden' };
    return { ok: false, reason: 'rejected', detail: data.error || 'Not added' };
  }

  return { addItem: addItem, testConnection: testConnection };
}
