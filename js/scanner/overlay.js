import { parseCode } from './gs1.js';

// Draws the barcode boxes on the full-screen overlay: green for the target, faint for the rest.
export function createOverlay(canvas) {
  const ctx = canvas.getContext('2d');

  // Maps a point in the camera image to the screen, for a full-screen video cropped to fill it.
  function mapPoint(x, y, vw, vh) {
    const W = window.innerWidth, H = window.innerHeight;
    const s = Math.max(W / vw, H / vh);
    return [x * s + (W - vw * s) / 2, y * s + (H - vh * s) / 2];
  }

  return {
    draw(found, vw, vh, targetCode) {
      if (canvas.width !== window.innerWidth || canvas.height !== window.innerHeight) {
        canvas.width = window.innerWidth; canvas.height = window.innerHeight;
      }
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      found.forEach(f => {
        const b = f.boundingBox, isT = targetCode !== null && parseCode(f.rawValue).gtin === targetCode;
        const p0 = mapPoint(b.x, b.y, vw, vh), p1 = mapPoint(b.x + b.width, b.y + b.height, vw, vh);
        ctx.lineWidth = isT ? 6 : 2;
        ctx.strokeStyle = isT ? '#34a853' : 'rgba(255,255,255,0.5)';
        ctx.strokeRect(p0[0], p0[1], p1[0] - p0[0], p1[1] - p0[1]);
      });
    }
  };
}
