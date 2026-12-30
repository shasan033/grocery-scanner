// Public entry point of the scanner. Reads barcodes from the camera and reports the target.
// It makes no network calls: product lookups belong to products/.
import { openCamera, refocus } from './camera.js';
import { grabFrame } from './frame.js';
import type { CameraHandle, Notify } from './camera.js';
import { Overlay } from './overlay.js';
import type { Detector } from './detector.js';
import { pickTarget } from './target.js';
import type { Detection } from './target.js';
import { TargetTracker } from './tracker.js';
import type { SeenTarget } from './tracker.js';
import type { Frame } from '../shared/expiry-contract.js';

export type { CameraHandle, Notify } from './camera.js';
export type { Detector } from './detector.js';
export type { SeenTarget } from './tracker.js';
export { createBarcodeDetector } from './detector.js';
export { openCamera } from './camera.js';

const DETECT_EVERY_MS = 150;   // how often a frame is read
const LOST_AFTER_MS = 800;     // a barcode must be out of view this long before it counts as lost

export interface ScannerHandlers {
  onTarget(t: SeenTarget): void;
  onLost(): void;
  // Called after each detection pass. The picture is copied only if the handler asks for it.
  onFrame(capture: () => Frame): void;
  onStatus(text: string): void;
  onMessage: Notify;
}

// Everything the scanner touches from outside, passed in so the page wiring decides what is real.
export interface ScannerDeps {
  video: HTMLVideoElement;
  canvas: HTMLCanvasElement;
  detector: Detector | null;   // null when the browser has no barcode detector
  openCamera: (video: HTMLVideoElement) => Promise<CameraHandle>;
  now: () => number;
  requestFrame: (cb: () => void) => void;
}

export class Scanner {
  private cam: CameraHandle | null = null;
  private running = false;
  private lastDetect = 0;
  private readonly tracker = new TargetTracker(LOST_AFTER_MS);
  private readonly overlay: Overlay;
  private readonly onTap = (): void => { void refocus(this.cam?.track, this.handlers.onMessage); };
  private label: { code: string; text: string } | null = null;

  constructor(private readonly deps: ScannerDeps, private readonly handlers: ScannerHandlers) {
    this.overlay = new Overlay(deps.canvas);
  }

  // The label drawn on the box of the barcode it names, such as 'need date'. null removes it.
  setLabel(label: { code: string; text: string } | null): void {
    this.label = label;
  }

  // Starts the camera and the detection loop.
  async start(): Promise<void> {
    const detector = this.deps.detector;
    if (!detector) { this.handlers.onStatus('Live scanning needs Chrome on Android.'); return; }
    let cam: CameraHandle;
    try {
      cam = await this.deps.openCamera(this.deps.video);
    } catch (e) {
      const name = (e as { name?: string }).name ?? 'error';
      this.handlers.onStatus('Camera blocked (' + name + '). Allow camera access for this site.');
      return;
    }
    this.cam = cam;
    this.running = true;
    this.deps.video.addEventListener('click', this.onTap);
    this.handlers.onStatus('Point the camera at a barcode. Tap the screen to refocus.');
    this.deps.requestFrame(() => { void this.loop(detector); });
  }

  stop(): void {
    this.running = false;
    this.deps.video.removeEventListener('click', this.onTap);
    this.cam?.stream.getTracks().forEach(t => t.stop());
  }

  private async loop(detector: Detector): Promise<void> {
    if (!this.running) return;
    const v = this.deps.video;
    if (v.readyState >= 2 && this.deps.now() - this.lastDetect > DETECT_EVERY_MS) {
      this.lastDetect = this.deps.now();
      try {
        const found: Detection[] = await detector.detect(v);
        const t = pickTarget(found, v.videoWidth, v.videoHeight);
        this.overlay.draw(found, v.videoWidth, v.videoHeight, t ? t.code : null, this.label);
        const ev = this.tracker.observe(t, this.deps.now());
        if (ev.kind === 'target') this.handlers.onTarget(ev.target);
        else if (ev.kind === 'lost') this.handlers.onLost();
        this.handlers.onFrame(() => grabFrame(v));
      } catch (e) { /* frame not ready */ }
    }
    this.deps.requestFrame(() => { void this.loop(detector); });
  }
}
