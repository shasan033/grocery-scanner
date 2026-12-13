// Camera access and focus. Browser code, no network.

// Opens the back camera into the video element. Throws if the camera is refused.
export async function openCamera(video) {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false
  });
  video.srcObject = stream;
  const track = stream.getVideoTracks()[0];
  try { await track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }); } catch (e) { /* not supported */ }
  return { stream: stream, track: track };
}

// Tap the view to focus on that spot, where the phone supports single-shot focus.
export async function refocus(track, onMessage) {
  if (!track) return;
  const caps = track.getCapabilities ? track.getCapabilities() : {};
  if (!caps.focusMode || caps.focusMode.indexOf('single-shot') < 0) { onMessage('This phone cannot refocus from the screen.', 1500); return; }
  try {
    await track.applyConstraints({ advanced: [{ focusMode: 'single-shot' }] });
    setTimeout(() => { track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {}); }, 2500);
    onMessage('Focusing...', 1000);
  } catch (e) { onMessage('Refocus failed on this phone.', 1500); }
}
