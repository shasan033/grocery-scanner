import { parseCode } from '../domain/gs1.js';
import { pickTarget } from '../domain/target.js';
import { TargetTracker } from '../domain/tracker.js';
import type { SeenTarget } from '../domain/tracker.js';
import type { BarcodeReader, Camera, FrameClock, ScanView } from './ports.js';

const DETECT_EVERY_MS = 150;   // how often a frame is read
const LOST_AFTER_MS = 800;     // a barcode must be out of view this long before it counts as lost

export interface ScanDeps {
  camera: Camera;
  reader: BarcodeReader | null;   // null when the browser has no barcode reader
  view: ScanView;
  clock: FrameClock;
}

export interface ScanHandlers {
  onTarget(t: SeenTarget): void;
  onLost(): void;
  onStatus(text: string): void;
  onMessage(text: string, ms: number): void;
}

// Reads barcodes from the camera and reports the target. It makes no network calls.
export class ScanSession {
  private running = false;
  private lastDetect = 0;
  private untap: (() => void) | null = null;
  private readonly tracker = new TargetTracker(LOST_AFTER_MS);

  constructor(private readonly deps: ScanDeps, private readonly handlers: ScanHandlers) {}

  // Starts the camera and the detection loop.
  async start(): Promise<void> {
    const reader = this.deps.reader;
    if (!reader) { this.handlers.onStatus('Live scanning needs Chrome on Android.'); return; }
    const opened = await this.deps.camera.open();
    if (!opened.ok) {
      this.handlers.onStatus('Camera blocked (' + opened.reason + '). Allow camera access for this site.');
      return;
    }
    this.running = true;
    this.untap = this.deps.camera.onTap(() => { void this.refocus(); });
    this.handlers.onStatus('Point the camera at a barcode. Tap the screen to refocus.');
    this.deps.clock.nextFrame(() => { void this.loop(reader); });
  }

  stop(): void {
    this.running = false;
    this.untap?.();
    this.untap = null;
    this.deps.camera.stop();
  }

  private async refocus(): Promise<void> {
    const r = await this.deps.camera.refocus();
    if (r === 'unsupported') this.handlers.onMessage('This phone cannot refocus from the screen.', 1500);
    else if (r === 'focusing') this.handlers.onMessage('Focusing...', 1000);
    else this.handlers.onMessage('Refocus failed on this phone.', 1500);
  }

  private async loop(reader: BarcodeReader): Promise<void> {
    if (!this.running) return;
    const frame = this.deps.camera.currentFrame();
    if (frame && this.deps.clock.now() - this.lastDetect > DETECT_EVERY_MS) {
      this.lastDetect = this.deps.clock.now();
      try {
        const found = await reader.read();
        const t = pickTarget(found, frame.width, frame.height);
        this.deps.view.show(
          found.map(f => ({ box: f.boundingBox, isTarget: t !== null && parseCode(f.rawValue).gtin === t.code })),
          frame
        );
        const ev = this.tracker.observe(t, this.deps.clock.now());
        if (ev.kind === 'target') this.handlers.onTarget(ev.target);
        else if (ev.kind === 'lost') this.handlers.onLost();
      } catch (e) { /* frame not ready */ }
    }
    this.deps.clock.nextFrame(() => { void this.loop(reader); });
  }
}
