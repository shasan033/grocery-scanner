// Composition root: creates the real dependencies, builds the add flow and attaches each piece of the page to it.
// Only this file imports from more than one feature folder, and only through their index.ts files.
import { Scanner, createBarcodeDetector, openCamera } from './scanner/index.js';
import { createOpenFoodFactsLookup } from './products/index.js';
import { ConnectionSettings, LocalStorageStore, SettingsPanel } from './settings/index.js';
import { FetchTransport, SheetApi } from './sheet-api/index.js';
import { AddFlow } from './add/index.js';
import { AddButton, BoxNote, Chime, ExpiryChips, HandsFreeToggle, Hint, Notices, Toast, WaitingList, playBeep } from './ui/index.js';
import { byId } from './lib/dom.js';

const toast = new Toast(byId('msg'));
const store = new LocalStorageStore();
const settings = new ConnectionSettings(store);
const sheet = new SheetApi(settings, new FetchTransport());
const products = createOpenFoodFactsLookup();
const location = byId<HTMLSelectElement>('location');

const flow = new AddFlow({
  isConfigured: () => settings.get() !== null,
  products: {
    lookup: code => products.lookup(code),
    status: code => products.status(code),
    product: code => products.product(code)
  },
  inventory: { addItem: (item, id) => sheet.addItem(item, id) },
  location: () => location.value,
  newId: () => crypto.randomUUID(),
  // No date reader yet: the on-device model is not wired in. Until then, releasing Add opens the date choice.
});

const panel = new SettingsPanel(byId('panel'), {
  store: store,
  testConnection: c => sheet.testConnection(c)
});

// Each piece draws itself from the flow and sends its actions back to it.
new AddButton(byId<HTMLButtonElement>('addBtn'), flow);
new ExpiryChips(byId('chips'), flow);
new WaitingList(byId('waiting'), flow);
new Chime(playBeep, flow);
new HandsFreeToggle(byId<HTMLButtonElement>('handsFree'), flow);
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
new BoxNote(flow, label => scanner.setLabel(label));
void scanner.start();

flow.start();
