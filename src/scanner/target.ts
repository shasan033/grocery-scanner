import { parseCode } from './gs1.js';
import type { CodeReading } from './gs1.js';

export interface Box { x: number; y: number; width: number; height: number }
export interface Detection { rawValue: string; boundingBox: Box }
export interface Target { code: string; expiry: string }

// Picks the barcode closest to the centre of the image. Pure.
export function pickTarget(found: readonly Detection[], vw: number, vh: number): Target | null {
  let best: CodeReading | null = null;
  let bestD = Infinity;
  for (const f of found) {
    const b = f.boundingBox;
    const d = Math.hypot(b.x + b.width / 2 - vw / 2, b.y + b.height / 2 - vh / 2);
    if (d < bestD) { bestD = d; best = parseCode(f.rawValue); }
  }
  return best ? { code: best.gtin, expiry: best.expiry } : null;
}
