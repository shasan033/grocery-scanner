// The reader's answer as the app takes it, and the rule that keeps guesses out.
import type { DateReading, ExpiryReader, Frame } from '../shared/expiry-contract.js';

// What a model run gives back. date may be partial: yyyy-mm-dd, yyyy-mm or mm-dd.
export interface ModelResult { date: string | null; reason: string }

// Runs the model on one frame. The real one runs in a worker; tests pass a fake.
export interface ModelRunner {
  run(frame: Frame, today: Date): Promise<ModelResult>;
}

const FULL_DATE = /^\d{4}-\d{2}-\d{2}$/;

// Adapts a model runner to the ExpiryReader the add flow uses.
// Only a full date is passed on. A month-only or day-only reading is refused, because saving needs a full date and a missing part must not be filled in.
export class ModelDateReader implements ExpiryReader {
  constructor(
    private readonly runner: ModelRunner,
    private readonly now: () => Date = () => new Date()
  ) {}

  async read(frame: Frame): Promise<DateReading | null> {
    const r = await this.runner.run(frame, this.now());
    return r.date !== null && FULL_DATE.test(r.date) ? { date: r.date } : null;
  }
}
