import type { Frame, ScanView, ViewBox } from '../capture/index.js';

// Draws the barcode boxes on the full-screen overlay: green for the target, faint for the rest.
export class CanvasScanView implements ScanView {
  private readonly ctx: CanvasRenderingContext2D;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2d canvas not available');
    this.ctx = ctx;
  }

  show(boxes: ViewBox[], frame: Frame): void {
    if (this.canvas.width !== window.innerWidth || this.canvas.height !== window.innerHeight) {
      this.canvas.width = window.innerWidth;
      this.canvas.height = window.innerHeight;
    }
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    for (const v of boxes) {
      const b = v.box;
      const p0 = this.mapPoint(b.x, b.y, frame), p1 = this.mapPoint(b.x + b.width, b.y + b.height, frame);
      this.ctx.lineWidth = v.isTarget ? 6 : 2;
      this.ctx.strokeStyle = v.isTarget ? '#34a853' : 'rgba(255,255,255,0.5)';
      this.ctx.strokeRect(p0[0], p0[1], p1[0] - p0[0], p1[1] - p0[1]);
    }
  }

  // Maps a point in the camera image to the screen, for a full-screen video cropped to fill it.
  private mapPoint(x: number, y: number, frame: Frame): [number, number] {
    const W = window.innerWidth, H = window.innerHeight;
    const s = Math.max(W / frame.width, H / frame.height);
    return [x * s + (W - frame.width * s) / 2, y * s + (H - frame.height * s) / 2];
  }
}
