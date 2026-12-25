// The rule that the same barcode cannot be added again too soon. A save starts the cooldown; a failed save releases it.
// The clock and the period are injected, so tests run without waiting.
export class Cooldown {
  private readonly started = new Map<string, number>();

  constructor(private readonly clock: () => number, private readonly periodMs: number) {}

  active(code: string): boolean {
    const at = this.started.get(code);
    return at !== undefined && this.clock() - at < this.periodMs;
  }

  start(code: string): void {
    this.started.set(code, this.clock());
  }

  release(code: string): void {
    this.started.delete(code);
  }
}
