// Composition root: creates the real dependencies, builds the add flow and attaches each piece of the page to it.
// Only this file imports from more than one feature folder, and only through their index.ts files.
import { Scanner, createBarcodeDetector, openCamera } from './scanner/index.js';
import { createOpenFoodFactsLookup } from './products/index.js';
import { ConnectionSettings, LocalStorageStore, SettingsPanel } from './settings/index.js';
import { FetchTransport, SheetApi } from './sheet-api/index.js';
import { AddFlow } from './add/index.js';
import { ModelDateReader, WorkerModelRunner } from './expiry/index.js';
import { AddButton, ExpiryChips, Hint, Notices, Toast } from './ui/index.js';
import { byId } from './lib/dom.js';

const toast = new Toast(byId('msg'));
const store = new LocalStorageStore();
const settings = new ConnectionSettings(store);
const sheet = new SheetApi(settings, new FetchTransport());
const products = createOpenFoodFactsLookup();
const location = byId<HTMLSelectElement>('location');

// The date is read by the model in a worker. Without Worker support, releasing Add opens the date choice as before.
const dateReader = typeof Worker === 'function'
  ? new ModelDateReader(new WorkerModelRunner(new Worker(new URL('./expiry-worker.js', import.meta.url), { type: 'module' })))
  : undefined;

const flow = new AddFlow({
  dateReader: dateReader,
  isConfigured: () => settings.get() !== null,
  products: {
    lookup: code => products.lookup(code),
    status: code => products.status(code),
    product: code => products.product(code)
  },
  inventory: { addItem: (item, id) => sheet.addItem(item, id) },
  location: () => location.value,
  newId: () => crypto.randomUUID(),
});

const panel = new SettingsPanel(byId('panel'), {
  store: store,
  testConnection: c => sheet.testConnection(c)
});

// Each piece draws itself from the flow and sends its actions back to it.
new AddButton(byId<HTMLButtonElement>('addBtn'), flow);
new ExpiryChips(byId('chips'), flow);
const hint = new Hint(byId('hint'), flow);
new Notices((text, ms) => toast.show(text, ms), flow, () => panel.open());

byId('gear').addEventListener('click', () => panel.open());

const scanner = new Scanner({
  video: byId<HTMLVideoElement>('cam'),
  canvas: byId<HTMLCanvasElement>('ov'),
  detector: createBarcodeDetector(),
  openCamera: openCamera,
  now: () => Date.now(),
  requestFrame: cb => { requestAnimationFrame(() => cb()); }
}, {
  onTarget: t => flow.targetSeen(t),
  onLost: () => flow.targetLost(),
  onFrame: capture => flow.frameAvailable(capture),
  onStatus: text => hint.set(text),
  onMessage: (text, ms) => toast.show(text, ms)
});
void scanner.start();

flow.start();
