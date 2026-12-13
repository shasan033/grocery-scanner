// Public entry point of the scanner. Reads barcodes from the camera and reports the target.
// It makes no network calls: product lookups belong to products/.
import { openCamera, refocus } from './camera.js';
import { createOverlay } from './overlay.js';
import { pickTarget } from './target.js';

const DETECT_EVERY_MS = 150;   // how often a frame is read
const LOST_AFTER_MS = 800;     // a barcode must be out of view this long before it counts as lost
const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'data_matrix'];

// Starts the camera and the detection loop.
//   onTarget({ code, expiry, seenAt })  every frame that shows a barcode
//   onLost()                            when the target has been out of view for a while
//   onStatus(text)                      status line for the page
//   onMessage(text, ms)                 short notice for the page
// Returns { stop() }.
export async function startScanner({ video, canvas, onTarget, onLost, onStatus, onMessage }) {
  const idle = { stop() {} };
  if (!('BarcodeDetector' in window)) { onStatus('Live scanning needs Chrome on Android.'); return idle; }

  let cam;
  try { cam = await openCamera(video); } catch (e) {
    onStatus('Camera blocked (' + e.name + '). Allow camera access for this site.');
    return idle;
  }

  const detector = new BarcodeDetector({ formats: FORMATS });
  const overlay = createOverlay(canvas);
  const onTap = () => refocus(cam.track, onMessage);
  video.addEventListener('click', onTap);
  onStatus('Point the camera at a barcode. Tap the screen to refocus.');

  let running = true, lastDetect = 0, seen = null;
  async function loop() {
    if (!running) return;
    if (video.readyState >= 2 && Date.now() - lastDetect > DETECT_EVERY_MS) {
      lastDetect = Date.now();
      try {
        const found = await detector.detect(video);
        const t = pickTarget(found, video.videoWidth, video.videoHeight);
        overlay.draw(found, video.videoWidth, video.videoHeight, t ? t.code : null);
        if (t) {
          seen = { code: t.code, expiry: t.expiry, seenAt: Date.now() };
          onTarget({ code: seen.code, expiry: seen.expiry, seenAt: seen.seenAt });
        } else if (seen && Date.now() - seen.seenAt > LOST_AFTER_MS) {
          seen = null;
          onLost();
        }
      } catch (e) { /* frame not ready */ }
    }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  return {
    stop() {
      running = false;
      video.removeEventListener('click', onTap);
      cam.stream.getTracks().forEach(t => t.stop());
    }
  };
}
