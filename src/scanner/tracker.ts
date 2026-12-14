import type { Target } from './target.js';

export interface SeenTarget extends Target { seenAt: number }
export type TrackerEvent =
  | { kind: 'target'; target: SeenTarget }
  | { kind: 'lost' }
  | { kind: 'none' };

// Remembers the last target so a barcode that flickers out of view is not reported as lost at once. Pure: time is passed in.
export class TargetTracker {
  private seen: SeenTarget | null = null;

  constructor(private readonly lostAfterMs: number) {}

  observe(t: Target | null, now: number): TrackerEvent {
    if (t) {
      this.seen = { code: t.code, expiry: t.expiry, seenAt: now };
      return { kind: 'target', target: { ...this.seen } };
    }
    if (this.seen && now - this.seen.seenAt > this.lostAfterMs) {
      this.seen = null;
      return { kind: 'lost' };
    }
    return { kind: 'none' };
  }
}
