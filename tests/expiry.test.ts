import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ModelDateReader, WorkerModelRunner } from '../src/expiry/index.js';
import type { ModelResult, ModelRunner, WorkerLike } from '../src/expiry/index.js';
import type { ReadReply, ReadRequest } from '../src/expiry/protocol.js';
import type { Frame } from '../src/shared/expiry-contract.js';

const FRAME: Frame = { width: 2, height: 1, rgba: new Uint8ClampedArray([1, 2, 3, 255, 4, 5, 6, 255]) };
const TODAY = new Date(2026, 11, 30);

// A runner whose answer the test sets.
class FakeRunner implements ModelRunner {
  answer: ModelResult = { date: null, reason: 'no date read' };
  seen: { frame: Frame; today: Date }[] = [];
  async run(frame: Frame, today: Date): Promise<ModelResult> {
    this.seen.push({ frame, today });
    return this.answer;
  }
}

test('a full date from the model is passed on to the add flow', async () => {
  const runner = new FakeRunner();
  runner.answer = { date: '2027-03-12', reason: 'ok' };
  const reader = new ModelDateReader(runner, () => TODAY);
  assert.deepEqual(await reader.read(FRAME), { date: '2027-03-12' });
  assert.equal(runner.seen[0]?.frame, FRAME);
  assert.equal(runner.seen[0]?.today, TODAY);
});

test('a month-only or day-only reading is refused, never filled in', async () => {
  for (const date of ['2027-03', '03-12']) {
    const runner = new FakeRunner();
    runner.answer = { date, reason: 'ok' };
    assert.equal(await new ModelDateReader(runner).read(FRAME), null, date);
  }
});

test('no date from the model gives no date', async () => {
  const runner = new FakeRunner();
  assert.equal(await new ModelDateReader(runner).read(FRAME), null);
});

// A worker that records what it was sent and lets the test send replies.
class FakeWorker implements WorkerLike {
  sent: { request: ReadRequest; transfer: Transferable[] }[] = [];
  onmessage: ((event: MessageEvent<ReadReply>) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  postMessage(request: ReadRequest, transfer: Transferable[]): void {
    this.sent.push({ request, transfer });
  }
  reply(data: ReadReply): void {
    this.onmessage?.({ data } as MessageEvent<ReadReply>);
  }
}

test('the worker runner sends the pixels by transfer and matches each reply to its request', async () => {
  const worker = new FakeWorker();
  const runner = new WorkerModelRunner(worker);
  const first = runner.run(FRAME, TODAY);
  const second = runner.run(FRAME, TODAY);
  assert.equal(worker.sent[0]?.request.width, 2);
  assert.equal(worker.sent[0]?.request.today, TODAY.getTime());
  assert.equal(worker.sent[0]?.transfer[0], worker.sent[0]?.request.buffer);
  // The caller's own pixels are untouched by the transfer.
  assert.equal(FRAME.rgba[0], 1);

  worker.reply({ type: 'result', id: 2, date: null, reason: 'no date read' });
  worker.reply({ type: 'result', id: 1, date: '2027-01-01', reason: 'ok' });
  assert.deepEqual(await first, { date: '2027-01-01', reason: 'ok' });
  assert.deepEqual(await second, { date: null, reason: 'no date read' });
});

test('a worker error rejects only that read, and a worker failure rejects every read still waiting', async () => {
  const worker = new FakeWorker();
  const runner = new WorkerModelRunner(worker);
  const failed = runner.run(FRAME, TODAY);
  worker.reply({ type: 'error', id: 1, message: 'models missing' });
  await assert.rejects(failed, /models missing/);

  const pending = runner.run(FRAME, TODAY);
  worker.onerror?.({ message: 'crashed' } as ErrorEvent);
  await assert.rejects(pending, /crashed/);
});

test('a runner failure reaches the caller, so the add flow can skip that frame', async () => {
  const failing: ModelRunner = { run: () => Promise.reject(new Error('models missing')) };
  // The adapter does not catch failures: the add flow does, and then the frame gives no date.
  await assert.rejects(new ModelDateReader(failing).read(FRAME), /models missing/);
});
