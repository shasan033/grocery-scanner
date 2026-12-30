// The reader worker. It loads the reader package and answers one read request at a time.
// Runs in its own thread, so a slow read never holds up the camera view.
// Built by scripts/build.mjs into dist/expiry-worker.js, beside the onnxruntime files it loads.
import * as ort from 'onnxruntime-web/wasm';
import { createExpiryReader } from './vendor/expiry-reader.mjs';
import type { ExpiryReaderModule } from './vendor/expiry-reader.mjs';
import type { ReadReply, ReadRequest } from './protocol.js';

// The onnxruntime wasm files sit beside this worker; the model files sit in expiry/ beside the app.
ort.env.wasm.wasmPaths = new URL('./', self.location.href).href;

let loadError: unknown = null;
const reader: Promise<ExpiryReaderModule | null> = createExpiryReader({
  ort,
  base: new URL('expiry/', self.location.href).href,
  providers: ['wasm'],
  threads: 1
}).catch(e => { loadError = e; return null; });

self.onmessage = async (event: MessageEvent<ReadRequest>) => {
  const req = event.data;
  const send = (reply: ReadReply): void => self.postMessage(reply);
  try {
    const r = await reader;
    if (!r) throw new Error('reader models did not load: ' + String(loadError));
    const image = { data: new Uint8ClampedArray(req.buffer), width: req.width, height: req.height };
    const result = await r.read(image, { today: new Date(req.today) });
    send({ type: 'result', id: req.id, date: result.date, reason: result.reason });
  } catch (e) {
    send({ type: 'error', id: req.id, message: String(e) });
  }
};
