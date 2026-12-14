import type { SheetConnection, SheetGateway, SheetRequest, SheetResponse } from '../inventory/index.js';

// The wire format of the Apps Script API. Bump it only together with the script.
export const API_VERSION = 1;

// Shape of the JSON reply, as far as it is read.
interface ApiReply { ok?: unknown; error?: unknown }

// Reads a reply as an object, or returns null when it is not JSON.
export function parseReply(text: string): ApiReply | null {
  try {
    const data: unknown = JSON.parse(text);
    return data && typeof data === 'object' ? (data as ApiReply) : null;
  } catch (e) {
    return null;
  }
}

// The body of one request. A check has no item and writes nothing.
export function buildBody(key: string, item?: unknown): string {
  return JSON.stringify({ v: API_VERSION, key: key, item: item });   // undefined item is left out
}

// Turns the raw HTTP outcome into the inventory's response. Pure.
export function interpret(status: number, text: string): SheetResponse {
  const data = parseReply(text);
  if (!data) return { kind: 'no-json', status: status, text: text };
  if (data.ok) return { kind: 'ok' };
  if (data.error === 'forbidden') return { kind: 'forbidden' };
  return { kind: 'rejected', error: typeof data.error === 'string' ? data.error : null };
}

// Sends requests to the Apps Script API with one fetch. text/plain avoids a CORS preflight.
export class SheetApiGateway implements SheetGateway {
  async send(connection: SheetConnection, request: SheetRequest): Promise<SheetResponse> {
    const body = buildBody(connection.key, request.kind === 'add' ? request.item : undefined);
    try {
      const res = await fetch(connection.url, {
        method: 'POST',
        mode: 'cors',
        credentials: 'omit',
        redirect: 'follow',
        headers: { 'Content-Type': 'text/plain' },
        body: body
      });
      return interpret(res.status, await res.text());
    } catch (e) {
      return { kind: 'unreachable', detail: e instanceof Error ? e.message : String(e) };
    }
  }
}
