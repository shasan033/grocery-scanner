// Hands-free adding: the barcode in view is the current item, one at a time.
// An item is saved when the camera moves on (another barcode comes into view, or none is in view for a moment).
// An item with no date yet waits in a list until its date is chosen. This is plain state: no page, camera or network code.
import type { Product } from './add-flow.js';

export interface Item {
  code: string;
  product: Product;
  codeExpiry: string;      // the date printed in the barcode, or ''
  expiry: string | null;   // the date to save with, once known
  id: string | null;       // the id of an add that was not confirmed; its retry reuses it
}

export class HandsFree {
  private current: Item | null = null;
  // Barcodes already dealt with while they stay in view. Cleared when nothing is in view, so a second identical
  // item is added only after the first has left the camera's view.
  private done = new Set<string>();
  // Items that have no date yet, or whose save was not confirmed. They stay here until the person chooses a date.
  private waiting: Item[] = [];

  item(): Item | null {
    return this.current;
  }

  waitingItems(): readonly Item[] {
    return this.waiting;
  }

  // The code of the current item when it still needs a date, otherwise null.
  needingDate(): string | null {
    return this.current && this.current.expiry === null ? this.current.code : null;
  }

  // A barcode is in view. Returns the items to save now: the previous item, if this barcode is a new one.
  seen(code: string, product: Product, codeExpiry: string): Item[] {
    if (this.done.has(code) || (this.current && this.current.code === code)) return [];
    const finished = this.finish();
    this.current = { code: code, product: product, codeExpiry: codeExpiry, expiry: codeExpiry || null, id: null };
    return finished;
  }

  // Nothing is in view for a moment. A barcode whose date is still missing stays current: the date is often on
  // another side of the item, and the person is looking for it. Anything else is finished.
  lost(): Item[] {
    if (this.needingDate() !== null) return [];
    const finished = this.finish();
    this.done.clear();
    return finished;
  }

  // Hands-free is switched off: the current item is finished now.
  stop(): Item[] {
    return this.finish();
  }

  // The person cancelled the current item. It is not saved, and its barcode is not added again while it stays in view.
  discard(): void {
    const c = this.current;
    if (!c) return;
    this.current = null;
    this.done.add(c.code);
  }

  // A barcode was added by holding Add. That add saves it, so hands-free must not add it again.
  claim(code: string): void {
    if (this.current && this.current.code === code) this.current = null;
    this.done.add(code);
  }

  setDate(code: string, date: string): boolean {
    if (!this.current || this.current.code !== code || this.current.expiry !== null) return false;
    this.current.expiry = date;
    return true;
  }

  // Takes an item out of the waiting list, to choose its date.
  take(code: string): Item | null {
    const i = this.waiting.findIndex(w => w.code === code);
    if (i < 0) return null;
    return this.waiting.splice(i, 1)[0] ?? null;
  }

  // Puts an item back on the waiting list, after a cancel or a save that was not confirmed.
  restore(item: Item): void {
    this.waiting.push(item);
  }

  // Ends the current item: it is returned if it can be saved now, otherwise it waits for a date.
  private finish(): Item[] {
    const c = this.current;
    if (!c) return [];
    this.current = null;
    this.done.add(c.code);
    if (c.expiry) return [c];
    this.waiting.push(c);
    return [];
  }
}
