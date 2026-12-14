// Camera access and focus. Browser code, no network.
export interface CameraHandle { stream: MediaStream; track: MediaStreamTrack }
export type Notify = (text: string, ms: number) => void;

// Focus constraints are not in the standard typings for every browser, so they are built here.
function focusConstraints(mode: 'continuous' | 'single-shot'): MediaTrackConstraints {
  return { advanced: [{ focusMode: mode }] } as unknown as MediaTrackConstraints;
}

// Opens the back camera into the video element. Rejects if the camera is refused.
export async function openCamera(video: HTMLVideoElement): Promise<CameraHandle> {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false
  });
  video.srcObject = stream;
  const track = stream.getVideoTracks()[0];
  try { await track?.applyConstraints(focusConstraints('continuous')); } catch (e) { /* not supported */ }
  return { stream: stream, track: track as MediaStreamTrack };
}

// Tap the view to focus on that spot, where the phone supports single-shot focus.
export async function refocus(track: MediaStreamTrack | undefined, notify: Notify): Promise<void> {
  if (!track) return;
  const caps = (track.getCapabilities ? track.getCapabilities() : {}) as { focusMode?: string[] };
  if (!caps.focusMode || caps.focusMode.indexOf('single-shot') < 0) { notify('This phone cannot refocus from the screen.', 1500); return; }
  try {
    await track.applyConstraints(focusConstraints('single-shot'));
    setTimeout(() => { track.applyConstraints(focusConstraints('continuous')).catch(() => {}); }, 2500);
    notify('Focusing...', 1000);
  } catch (e) { notify('Refocus failed on this phone.', 1500); }
}
