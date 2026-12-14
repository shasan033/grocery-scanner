import type { Camera, Frame, OpenResult, RefocusResult } from '../capture/index.js';

// Focus constraints are not in the standard typings for every browser, so they are built here.
function focusConstraints(mode: 'continuous' | 'single-shot'): MediaTrackConstraints {
  return { advanced: [{ focusMode: mode }] } as unknown as MediaTrackConstraints;
}

// The back camera, shown in the video element. Browser code.
export class BrowserCamera implements Camera {
  private stream: MediaStream | null = null;
  private track: MediaStreamTrack | null = null;

  constructor(private readonly video: HTMLVideoElement) {}

  async open(): Promise<OpenResult> {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false
      });
      this.video.srcObject = stream;
      this.stream = stream;
      this.track = stream.getVideoTracks()[0] ?? null;
      try { await this.track?.applyConstraints(focusConstraints('continuous')); } catch (e) { /* not supported */ }
      return { ok: true };
    } catch (e) {
      return { ok: false, reason: (e as { name?: string }).name ?? 'error' };
    }
  }

  stop(): void {
    this.stream?.getTracks().forEach(t => t.stop());
  }

  currentFrame(): Frame | null {
    const v = this.video;
    return v.readyState >= 2 ? { width: v.videoWidth, height: v.videoHeight } : null;
  }

  onTap(handler: () => void): () => void {
    this.video.addEventListener('click', handler);
    return () => this.video.removeEventListener('click', handler);
  }

  // Taps the view to focus on that spot, where the phone supports single-shot focus.
  async refocus(): Promise<RefocusResult> {
    const track = this.track;
    if (!track) return 'unsupported';
    const caps = (track.getCapabilities ? track.getCapabilities() : {}) as { focusMode?: string[] };
    if (!caps.focusMode || caps.focusMode.indexOf('single-shot') < 0) return 'unsupported';
    try {
      await track.applyConstraints(focusConstraints('single-shot'));
      setTimeout(() => { track.applyConstraints(focusConstraints('continuous')).catch(() => {}); }, 2500);
      return 'focusing';
    } catch (e) {
      return 'failed';
    }
  }
}
