// Composition root: creates the real dependencies and connects the feature folders.
// Only this file imports from more than one feature folder, and only through their index.ts files.
import { Scanner, createBarcodeDetector, openCamera } from './scanner/index.js';
import { createOpenFoodFactsLookup } from './products/index.js';
import { ConnectionSettings, LocalStorageStore, SettingsPanel } from './settings/index.js';
import { FetchTransport, SheetApi } from './sheet-api/index.js';
import { AddFlow } from './add/index.js';
import type { AddEvent } from './add/index.js';
import { AddButton, ExpiryChips, Toast } from './ui/index.js';
import { byId } from './lib/dom.js';

const COOLDOWN_MS = 5000;   // the same barcode cannot be added twice within this time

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
  inventory: { addItem: item => sheet.addItem(item) },
  location: () => location.value,
  clock: () => Date.now(),
  cooldownMs: COOLDOWN_MS
});
const panel = new SettingsPanel(byId('panel'), {
  store: store,
  testConnection: c => sheet.testConnection(c)
});
const button = new AddButton(byId<HTMLButtonElement>('addBtn'), () => flow.tapAdd());
const chips = new ExpiryChips(byId('chips'), { onChoose: d => flow.chooseDate(d), onCancel: () => flow.cancel() });

function setHint(text: string): void { byId('hint').textContent = text; }

// Shows what the flow decided. The flow decides; this only draws it.
function show(e: AddEvent): void {
  switch (e.type) {
    case 'target': button.setTarget({ enabled: e.view.enabled, text: e.view.text }); setHint(e.view.hint); return;
    case 'needs-settings': panel.open(); toast.show('Set the link and key first.', 3000); return;
    case 'refused': button.flash('fail', 'Already added: ' + e.label, 2000); return;
    case 'chooser-opened': chips.open(e.title, e.codeExpiry); button.setWaiting('Choose a date above'); return;
    case 'chooser-closed': chips.close(); button.setWaiting(null); return;
    case 'saving': button.flash('pending', 'Adding... ' + e.label, 0); return;
    case 'saved': button.flash('ok', '✓ ' + e.label, 1000); return;
    case 'save-failed': button.flash('fail', '✕ ' + e.text, 4000); return;
    default: return e satisfies never;   // a new event that nobody draws is a compile error
  }
}
flow.subscribe(show);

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
  onStatus: setHint,
  onMessage: (text, ms) => toast.show(text, ms)
});
void scanner.start();

if (!settings.get()) { panel.open(); toast.show('Set the link and key first.', 4000); }
