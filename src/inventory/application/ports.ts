import type { ItemRecord } from '../domain/item.js';

// The link and key this phone uses for the sheet. Access satisfies this without importing it.
export interface SheetConnection { url: string; key: string }
export interface ConnectionSource { get(): SheetConnection | null }

export type SheetRequest = { kind: 'check' } | { kind: 'add'; item: ItemRecord };

// What the sheet's API said, already read from the wire format.
export type SheetResponse =
  | { kind: 'ok' }
  | { kind: 'forbidden' }
  | { kind: 'unreachable'; detail: string }
  | { kind: 'no-json'; status: number; text: string }
  | { kind: 'rejected'; error: string | null };

// Talks to the sheet's API. The adapter does the HTTP and the wire format.
export interface SheetGateway {
  send(connection: SheetConnection, request: SheetRequest): Promise<SheetResponse>;
}
