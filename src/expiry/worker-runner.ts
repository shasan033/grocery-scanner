// The page side of the reader worker. It sends frames to the worker and matches each reply to its request.
// It takes the Worker as a parameter, so tests can use a fake one.
import type { Frame } from '../shared/expiry-contract.js';
import type { ModelResult, ModelRunner } from './model.js';
import type { ReadReply, ReadRequest } from './protocol.js';

// The part of Worker this class uses.
export interface WorkerLike {
  postMessage(message: ReadRequest, transfer: Transferable[]): void;
  onmessage: ((event: MessageEvent<ReadReply>) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
}

interface Waiting { resolve(r: ModelResult): void; reject(e: Error): void }

export class WorkerModelRunner implements ModelRunner {
  private seq = 0;
  private readonly waiting = new Map<number, Waiting>();

  constructor(private readonly worker: WorkerLike) {
    worker.onmessage = e => this.settle(e.data);
    // If the worker itself fails, every read still waiting fails with it.
    worker.onerror = e => this.failAll(new Error(e.message || 'reader worker failed'));
  }

  run(frame: Frame, today: Date): Promise<ModelResult> {
    const id = ++this.seq;
    // A copy, so the frame the caller holds stays usable after the transfer.
    const pixels = frame.rgba.slice();
    const request: ReadRequest = {
      type: 'read', id, width: frame.width, height: frame.height, buffer: pixels.buffer, today: today.getTime()
    };
    return new Promise<ModelResult>((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
      this.worker.postMessage(request, [pixels.buffer]);
    });
  }

  private settle(reply: ReadReply): void {
    const w = this.waiting.get(reply.id);
    if (!w) return;
    this.waiting.delete(reply.id);
    if (reply.type === 'result') w.resolve({ date: reply.date, reason: reply.reason });
    else w.reject(new Error(reply.message));
  }

  private failAll(error: Error): void {
    for (const w of this.waiting.values()) w.reject(error);
    this.waiting.clear();
  }
}
