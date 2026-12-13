import { parseCode } from './gs1.js';

// Picks the barcode closest to the centre of the image.
// found is the BarcodeDetector result: [{ rawValue, boundingBox }]. Pure.
// Returns { code, expiry } or null when nothing was found.
export function pickTarget(found, vw, vh) {
  let best = null, bestD = Infinity;
  found.forEach(f => {
    const b = f.boundingBox;
    const d = Math.hypot(b.x + b.width / 2 - vw / 2, b.y + b.height / 2 - vh / 2);
    if (d < bestD) { bestD = d; best = parseCode(f.rawValue); }
  });
  return best ? { code: best.gtin, expiry: best.expiry } : null;
}
