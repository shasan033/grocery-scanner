import type { Box, Detection } from '../domain/detection.js';

export interface Frame { width: number; height: number }

export type OpenResult = { ok: true } | { ok: false; reason: string };
export type RefocusResult = 'unsupported' | 'focusing' | 'failed';

// The camera. The adapter owns the video element and the stream.
export interface Camera {
  open(): Promise<OpenResult>;
  stop(): void;
  // The current frame size, or null until the camera has picked up video.
  currentFrame(): Frame | null;
  refocus(): Promise<RefocusResult>;
  // Calls handler on a tap of the view. Returns the function that removes it.
  onTap(handler: () => void): () => void;
}

// Reads every barcode in the camera's current frame.
export interface BarcodeReader {
  read(): Promise<Detection[]>;
}

export interface ViewBox { box: Box; isTarget: boolean }

// Draws the barcode boxes over the camera view.
export interface ScanView {
  show(boxes: ViewBox[], frame: Frame): void;
}

export interface FrameClock {
  now(): number;
  nextFrame(cb: () => void): void;
}
