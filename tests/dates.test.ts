import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fmtDate, plusDate } from '../src/shared/dates.js';
import { chipOptions } from '../src/inventory/index.js';

test('fmtDate writes yyyy-mm-dd with zero padding', () => {
  assert.equal(fmtDate(new Date(2026, 4, 9)), '2026-05-09');
});

test('plusDate adds days across a year end', () => {
  assert.equal(plusDate(0, 0, 7, new Date(2026, 11, 28)), '2027-01-04');
});

test('plusDate rolls month overflow forward', () => {
  assert.equal(plusDate(1, 0, 0, new Date(2026, 0, 31)), '2026-03-03');
});

test('plusDate adds a year from 29 February', () => {
  assert.equal(plusDate(0, 1, 0, new Date(2026, 1, 28)), '2027-02-28');
  assert.equal(plusDate(0, 1, 0, new Date(2028, 1, 29)), '2029-03-01');
});

test('chip options without a code date', () => {
  const opts = chipOptions('', new Date(2026, 0, 15));
  assert.deepEqual(opts.map(o => o.label), [
    '+3 days', '+1 week', '+2 weeks', '+1 month', '+3 months', '+6 months', '+1 year',
    'No date', 'Pick date', 'Cancel'
  ]);
  const values = opts.flatMap(o => (o.kind === 'value' ? [o.value] : []));
  assert.deepEqual(values.slice(0, 7), [
    '2026-01-18', '2026-01-22', '2026-01-29', '2026-02-15', '2026-04-15', '2026-07-15', '2027-01-15'
  ]);
});

test('chip options start with the code date when there is one', () => {
  const opts = chipOptions('2027-03-12', new Date(2026, 0, 15));
  assert.deepEqual(opts[0], { kind: 'value', label: 'From code: 2027-03-12', cls: 'code', value: '2027-03-12' });
  assert.equal(opts.length, 11);
});
