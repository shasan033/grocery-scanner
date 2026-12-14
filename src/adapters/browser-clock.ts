import type { FrameClock } from '../capture/index.js';
import type { Scheduler } from '../catalog/index.js';

// Real time, timers and animation frames.
export class BrowserClock implements FrameClock, Scheduler {
  now(): number {
    return Date.now();
  }

  nextFrame(cb: () => void): void {
    requestAnimationFrame(() => cb());
  }

  schedule(fn: () => void, ms: number): void {
    setTimeout(fn, ms);
  }
}
