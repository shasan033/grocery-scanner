import { recordFor } from '../domain/item.js';
import type { ItemDraft } from '../domain/item.js';
import type { ConnectionSource, SheetConnection, SheetGateway, SheetResponse } from './ports.js';

export type AddResult =
  | { ok: true }
  | { ok: false; reason: 'no-credentials' }
  | { ok: false; reason: 'network'; detail: string }
  | { ok: false; reason: 'forbidden' }
  | { ok: false; reason: 'rejected'; detail: string };

export type ConnectionResult =
  | { ok: true }
  | { ok: false; reason: 'no-credentials' }
  | { ok: false; reason: 'network'; detail: string }
  | { ok: false; reason: 'forbidden' }
  | { ok: false; reason: 'not-api'; status: number; detail: string }
  | { ok: false; reason: 'server'; detail: string };

// The inventory use cases: check the connection, and add an item to the sheet.
export class Inventory {
  constructor(private readonly connection: ConnectionSource, private readonly gateway: SheetGateway) {}

  // Connection check: a correct key with no item writes nothing.
  // Pass a connection to test values that are not saved yet; otherwise the saved ones are used.
  async testConnection(explicit?: SheetConnection): Promise<ConnectionResult> {
    const c = explicit ?? this.connection.get();
    if (!c) return { ok: false, reason: 'no-credentials' };
    const r = await this.gateway.send(c, { kind: 'check' });
    switch (r.kind) {
      case 'ok': return { ok: true };
      case 'forbidden': return { ok: false, reason: 'forbidden' };
      case 'unreachable': return { ok: false, reason: 'network', detail: r.detail };
      case 'no-json': return { ok: false, reason: 'not-api', status: r.status, detail: r.text.slice(0, 80) };
      case 'rejected': return { ok: false, reason: 'server', detail: r.error ?? 'unknown' };
    }
  }

  // Adds one item to the sheet.
  async add(draft: ItemDraft): Promise<AddResult> {
    const c = this.connection.get();
    if (!c) return { ok: false, reason: 'no-credentials' };
    const r: SheetResponse = await this.gateway.send(c, { kind: 'add', item: recordFor(draft) });
    switch (r.kind) {
      case 'ok': return { ok: true };
      case 'forbidden': return { ok: false, reason: 'forbidden' };
      case 'unreachable': return { ok: false, reason: 'network', detail: r.detail };
      case 'no-json': return { ok: false, reason: 'network', detail: 'no JSON reply' };
      case 'rejected': return { ok: false, reason: 'rejected', detail: r.error || 'Not added' };
    }
  }
}
