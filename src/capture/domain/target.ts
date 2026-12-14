import { parseCode } from './gs1.js';
import type { Detection } from './detection.js';

export interface Target { code: string; expiry: string }

// Picks the barcode closest to the centre of the frame. Pure.
export function pickTarget(found: readonly Detection[], vw: number, vh: number): Target | null {
  let best: { gtin: string; expiry: string } | null = null;
  let bestD = Infinity;
  for (const f of found) {
    const b = f.boundingBox;
    const d = Math.hypot(b.x + b.width / 2 - vw / 2, b.y + b.height / 2 - vh / 2);
    if (d < bestD) { bestD = d; best = parseCode(f.rawValue); }
  }
  return best ? { code: best.gtin, expiry: best.expiry } : null;
}
