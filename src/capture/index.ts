// Public entry point of the capture context: reads barcodes from the camera and reports the target.
export { ScanSession } from './application/scan-session.js';
export type { ScanDeps, ScanHandlers } from './application/scan-session.js';
export type { BarcodeReader, Camera, Frame, FrameClock, OpenResult, RefocusResult, ScanView, ViewBox } from './application/ports.js';
export type { Box, Detection } from './domain/detection.js';
export type { SeenTarget } from './domain/tracker.js';
