import type { Transport, TransportReply } from './types.js';

// The real transport: one fetch with text/plain, so the browser needs no preflight.
export class FetchTransport implements Transport {
  async post(url: string, body: string): Promise<TransportReply> {
    try {
      const res = await fetch(url, {
        method: 'POST',
        mode: 'cors',
        credentials: 'omit',
        redirect: 'follow',
        headers: { 'Content-Type': 'text/plain' },
        body: body
      });
      return { kind: 'reply', status: res.status, text: await res.text() };
    } catch (e) {
      return { kind: 'failed', detail: e instanceof Error ? e.message : String(e) };
    }
  }
}
