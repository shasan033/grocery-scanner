import type { Detection } from './target.js';

export interface Detector { detect(source: CanvasImageSource): Promise<Detection[]> }

type DetectorConstructor = new (options: { formats: string[] }) => Detector;

const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'data_matrix'];

// The browser's barcode detector, or null where it is not available (only Chrome on Android has it).
export function createBarcodeDetector(): Detector | null {
  const Ctor = (window as unknown as { BarcodeDetector?: DetectorConstructor }).BarcodeDetector;
  return Ctor ? new Ctor({ formats: FORMATS }) : null;
}
