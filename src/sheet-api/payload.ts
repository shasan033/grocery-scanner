import type { ItemPayload } from './types.js';

// Request and reply handling for the Apps Script API. Pure.
export const API_VERSION = 1;

// The body of one request. With no item it is a connection check and writes nothing.
// The id, when given, is the same for every retry of one add, so the server saves that add once.
export function buildBody(key: string, item?: ItemPayload, id?: string): string {
  return JSON.stringify({ v: API_VERSION, key: key, id: id, item: item });   // undefined fields are left out
}

export interface ApiReply { ok?: unknown; error?: unknown; ids?: unknown }

// Reads a reply as an object, or returns null when it is not JSON.
export function parseReply(text: string): ApiReply | null {
  try {
    const data: unknown = JSON.parse(text);
    return data && typeof data === 'object' ? (data as ApiReply) : null;
  } catch (e) {
    return null;
  }
}
