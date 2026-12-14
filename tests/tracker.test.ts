import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TargetTracker } from '../src/capture/domain/tracker.js';

test('a seen target is reported, then lost only after the grace period', () => {
  const t = new TargetTracker(800);
  assert.deepEqual(t.observe({ code: '111', expiry: '' }, 1000), {
    kind: 'target', target: { code: '111', expiry: '', seenAt: 1000 }
  });
  assert.equal(t.observe(null, 1500).kind, 'none');
  assert.equal(t.observe(null, 1800).kind, 'none');   // exactly 800 ms: not yet lost
  assert.equal(t.observe(null, 1801).kind, 'lost');
  assert.equal(t.observe(null, 2000).kind, 'none');   // lost once, not again
});

test('a barcode seen again keeps the target alive', () => {
  const t = new TargetTracker(800);
  t.observe({ code: '111', expiry: '2027-01-01' }, 0);
  t.observe({ code: '111', expiry: '2027-01-01' }, 700);
  assert.equal(t.observe(null, 1400).kind, 'none');
});
