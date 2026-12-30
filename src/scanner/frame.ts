// Copies the camera's current picture into pixels a reader can use. Browser code, no network.
import type { Frame } from '../shared/expiry-contract.js';

let canvas: HTMLCanvasElement | null = null;

export function grabFrame(video: HTMLVideoElement): Frame {
  const w = video.videoWidth;
  const h = video.videoHeight;
  if (!canvas) canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('no 2d canvas');
  ctx.drawImage(video, 0, 0, w, h);
  return { width: w, height: h, rgba: ctx.getImageData(0, 0, w, h).data };
}
