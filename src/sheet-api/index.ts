// Public entry point of sheet-api. The only place that sends items to the sheet.
// It gets its link and key from a CredentialSource, and its network from a Transport, both injected.
import { parseReply, buildBody } from './payload.js';
import type { AddResult, CredentialSource, Credentials, ItemPayload, TestResult, Transport, TransportReply } from './types.js';

export type { AddResult, Credentials, CredentialSource, ItemPayload, Nutrition, TestResult, Transport, TransportReply } from './types.js';
export { FetchTransport } from './client.js';

// Waits between tries of one add. Injected so tests run without waiting.
export type Wait = (ms: number) => Promise<void>;

// The pauses before the second, third and fourth try of an add that got no reply.
export const RETRY_DELAYS_MS = [1000, 3000, 9000];

export class SheetApi {
  private probed: { url: string; ids: boolean } | null = null;

  constructor(
    private readonly creds: CredentialSource,
    private readonly transport: Transport,
    private readonly wait: Wait = ms => new Promise(resolve => setTimeout(resolve, ms))
  ) {}

  // Connection check: a correct key with no item writes nothing.
  // Pass credentials to test values that are not saved yet; otherwise the saved ones are used.
  async testConnection(explicit?: Credentials): Promise<TestResult> {
    const c = explicit ?? this.creds.get();
    if (!c) return { ok: false, reason: 'no-credentials' };
    const r = await this.transport.post(c.url, buildBody(c.key));
    if (r.kind === 'failed') return { ok: false, reason: 'network', detail: r.detail };
    const data = parseReply(r.text);
    if (!data) return { ok: false, reason: 'not-api', status: r.status, detail: r.text.slice(0, 80) };
    if (data.ok) return { ok: true, ids: data.ids === true };
    if (data.error === 'forbidden') return { ok: false, reason: 'forbidden' };
    return { ok: false, reason: 'server', detail: typeof data.error === 'string' ? data.error : 'unknown' };
  }

  // Sends one finished item to the sheet. The id is the same for every try of this add.
  // A server that supports ids is retried on no reply; an older one gets one try, as before.
  async addItem(item: ItemPayload, id: string): Promise<AddResult> {
    const c = this.creds.get();
    if (!c) return { ok: false, reason: 'no-credentials' };
    const ids = await this.supportsIds(c);
    const tries = ids ? RETRY_DELAYS_MS.length + 1 : 1;
    let last: AddResult = { ok: false, reason: 'network', detail: 'no reply' };
    for (let i = 0; i < tries; i++) {
      if (i > 0) await this.wait(RETRY_DELAYS_MS[i - 1]!);
      const r = await this.transport.post(c.url, buildBody(c.key, item, ids ? id : undefined));
      const result = readAddReply(r);
      if (result.ok || result.reason === 'forbidden' || result.reason === 'rejected') return result;
      last = result;
    }
    if (ids) return { ok: false, reason: 'unconfirmed' };
    return last;
  }

  // Asks the server once per link whether it accepts ids. A failed check is not remembered, so the next add asks again.
  private async supportsIds(c: Credentials): Promise<boolean> {
    if (this.probed && this.probed.url === c.url) return this.probed.ids;
    const r = await this.transport.post(c.url, buildBody(c.key));
    if (r.kind === 'failed') return false;
    const data = parseReply(r.text);
    if (!data || data.ok !== true) return false;
    this.probed = { url: c.url, ids: data.ids === true };
    return this.probed.ids;
  }
}

// What one reply to an add means. 'network' means no answer, or an answer that says nothing was written (busy).
function readAddReply(r: TransportReply): AddResult {
  if (r.kind === 'failed') return { ok: false, reason: 'network', detail: r.detail };
  const data = parseReply(r.text);
  if (!data) return { ok: false, reason: 'network', detail: 'no JSON reply' };
  if (data.ok) return { ok: true };
  if (data.error === 'forbidden') return { ok: false, reason: 'forbidden' };
  if (data.error === 'busy') return { ok: false, reason: 'network', detail: 'busy' };
  return { ok: false, reason: 'rejected', detail: typeof data.error === 'string' && data.error ? data.error : 'Not added' };
}
