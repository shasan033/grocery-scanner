import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Notices } from '../src/ui/notices.js';
import type { AddEvent, AddEvents } from '../src/shared/add-contract.js';

// A flow stand-in that lets the test send events by hand.
class FakeFlow implements AddEvents {
  private listener: (e: AddEvent) => void = () => {};
  subscribe(listener: (e: AddEvent) => void): void { this.listener = listener; }
  send(e: AddEvent): void { this.listener(e); }
}

test('a missing link and key opens settings and says so, for longer at start-up', () => {
  const flow = new FakeFlow();
  const shown: [string, number][] = [];
  let opened = 0;
  new Notices((text, ms) => shown.push([text, ms]), flow, () => opened++);

  flow.send({ type: 'needs-settings', at: 'start' });
  flow.send({ type: 'needs-settings', at: 'add' });

  assert.equal(opened, 2);
  assert.deepEqual(shown, [['Set the link and key first.', 4000], ['Set the link and key first.', 3000]]);
});

test('other events do nothing', () => {
  const flow = new FakeFlow();
  let calls = 0;
  new Notices(() => calls++, flow, () => calls++);
  flow.send({ type: 'chooser-closed' });
  assert.equal(calls, 0);
});
