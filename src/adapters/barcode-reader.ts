import type { BarcodeReader, Detection } from '../capture/index.js';

interface NativeBarcode { rawValue: string; boundingBox: DOMRectReadOnly }
interface NativeDetector { detect(source: CanvasImageSource): Promise<NativeBarcode[]> }
type NativeDetectorConstructor = new (options: { formats: string[] }) => NativeDetector;

const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'data_matrix'];

// Reads barcodes from the video with the browser's own detector. Null where the browser has none (only Chrome on Android).
export function createBarcodeReader(video: HTMLVideoElement): BarcodeReader | null {
  const Ctor = (window as unknown as { BarcodeDetector?: NativeDetectorConstructor }).BarcodeDetector;
  if (!Ctor) return null;
  const detector = new Ctor({ formats: FORMATS });
  return {
    async read(): Promise<Detection[]> {
      const found = await detector.detect(video);
      return found.map(b => ({
        rawValue: b.rawValue,
        boundingBox: { x: b.boundingBox.x, y: b.boundingBox.y, width: b.boundingBox.width, height: b.boundingBox.height }
      }));
    }
  };
}
