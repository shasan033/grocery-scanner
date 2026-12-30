import { parseCode } from './gs1.js';
import type { Detection } from './target.js';

// Draws the barcode boxes on the full-screen overlay: green for the target, faint for the rest.
export class Overlay {
  private readonly ctx: CanvasRenderingContext2D;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2d canvas not available');
    this.ctx = ctx;
  }

  draw(found: readonly Detection[], vw: number, vh: number, targetCode: string | null, label: { code: string; text: string } | null): void {
    if (this.canvas.width !== window.innerWidth || this.canvas.height !== window.innerHeight) {
      this.canvas.width = window.innerWidth;
      this.canvas.height = window.innerHeight;
    }
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    for (const f of found) {
      const b = f.boundingBox;
      const isT = targetCode !== null && parseCode(f.rawValue).gtin === targetCode;
      const p0 = this.mapPoint(b.x, b.y, vw, vh), p1 = this.mapPoint(b.x + b.width, b.y + b.height, vw, vh);
      this.ctx.lineWidth = isT ? 6 : 2;
      this.ctx.strokeStyle = isT ? '#34a853' : 'rgba(255,255,255,0.5)';
      this.ctx.strokeRect(p0[0], p0[1], p1[0] - p0[0], p1[1] - p0[1]);
      if (isT && label && parseCode(f.rawValue).gtin === label.code) {
        this.ctx.font = 'bold 18px system-ui, sans-serif';
        this.ctx.fillStyle = '#34a853';
        this.ctx.fillText(label.text, p0[0], Math.max(20, p0[1] - 8));
      }
    }
  }

  // Maps a point in the camera image to the screen, for a full-screen video cropped to fill it.
  private mapPoint(x: number, y: number, vw: number, vh: number): [number, number] {
    const W = window.innerWidth, H = window.innerHeight;
    const s = Math.max(W / vw, H / vh);
    return [x * s + (W - vw * s) / 2, y * s + (H - vh * s) / 2];
  }
}
