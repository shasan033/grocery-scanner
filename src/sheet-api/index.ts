// Public entry point of sheet-api. The only place that sends items to the sheet.
// It gets its link and key from a CredentialSource, and its network from a Transport, both injected.
import { parseReply, buildBody } from './payload.js';
import type { AddResult, CredentialSource, Credentials, ItemPayload, TestResult, Transport } from './types.js';

export type { AddResult, Credentials, CredentialSource, ItemPayload, Nutrition, TestResult, Transport, TransportReply } from './types.js';
export { FetchTransport } from './client.js';

export class SheetApi {
  constructor(private readonly creds: CredentialSource, private readonly transport: Transport) {}

  // Connection check: a correct key with no item writes nothing.
  // Pass credentials to test values that are not saved yet; otherwise the saved ones are used.
  async testConnection(explicit?: Credentials): Promise<TestResult> {
    const c = explicit ?? this.creds.get();
    if (!c) return { ok: false, reason: 'no-credentials' };
    const r = await this.transport.post(c.url, buildBody(c.key));
    if (r.kind === 'failed') return { ok: false, reason: 'network', detail: r.detail };
    const data = parseReply(r.text);
    if (!data) return { ok: false, reason: 'not-api', status: r.status, detail: r.text.slice(0, 80) };
    if (data.ok) return { ok: true };
    if (data.error === 'forbidden') return { ok: false, reason: 'forbidden' };
    return { ok: false, reason: 'server', detail: typeof data.error === 'string' ? data.error : 'unknown' };
  }

  // Sends one finished item to the sheet.
  async addItem(item: ItemPayload): Promise<AddResult> {
    const c = this.creds.get();
    if (!c) return { ok: false, reason: 'no-credentials' };
    const r = await this.transport.post(c.url, buildBody(c.key, item));
    if (r.kind === 'failed') return { ok: false, reason: 'network', detail: r.detail };
    const data = parseReply(r.text);
    if (!data) return { ok: false, reason: 'network', detail: 'no JSON reply' };
    if (data.ok) return { ok: true };
    if (data.error === 'forbidden') return { ok: false, reason: 'forbidden' };
    return { ok: false, reason: 'rejected', detail: typeof data.error === 'string' && data.error ? data.error : 'Not added' };
  }
}
