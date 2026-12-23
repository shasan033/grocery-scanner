// Composition root: creates the real dependencies and connects the feature folders.
// Only this file imports from more than one feature folder, and only through their index.ts files.
import { Scanner, createBarcodeDetector, openCamera } from './scanner/index.js';
import type { SeenTarget } from './scanner/index.js';
import { createOpenFoodFactsLookup } from './products/index.js';
import type { Product } from './products/index.js';
import { ConnectionSettings, LocalStorageStore, SettingsPanel } from './settings/index.js';
import { FetchTransport, SheetApi } from './sheet-api/index.js';
import { AddFlow } from './add/index.js';
import { AddButton, ExpiryChips, Toast } from './ui/index.js';
import { byId } from './lib/dom.js';

const COOLDOWN_MS = 5000;   // the same barcode cannot be added twice within this time

const toast = new Toast(byId('msg'));
const store = new LocalStorageStore();
const settings = new ConnectionSettings(store);
const sheet = new SheetApi(settings, new FetchTransport());
const products = createOpenFoodFactsLookup();
const addFlow = new AddFlow({
  isConfigured: () => settings.get() !== null,
  product: code => products.product(code),
  inventory: { addItem: item => sheet.addItem(item) },
  clock: () => Date.now(),
  cooldownMs: COOLDOWN_MS
});
const panel = new SettingsPanel(byId('panel'), {
  store: store,
  testConnection: c => sheet.testConnection(c)
});
const button = new AddButton(byId<HTMLButtonElement>('addBtn'), () => addTarget());
const chips = new ExpiryChips(byId('chips'), { onChoose: chosen, onCancel: closeChooser });
const location = byId<HTMLSelectElement>('location');
let target: SeenTarget | null = null;   // the barcode the scanner sees now
let chooser: { code: string; product: Product } | null = null;   // set while the date chips are open

function setHint(text: string): void { byId('hint').textContent = text; }

byId('gear').addEventListener('click', () => panel.open());

// Scanner callbacks.
function onTargetSeen(t: SeenTarget): void {
  target = t;
  void products.lookup(t.code).then(() => {
    if (target && target.code === t.code) refreshTarget();
  });
  refreshTarget();
}

function onLost(): void {
  target = null;
  refreshTarget();
  setHint('Point the camera at a barcode.');
}

// Shows the target on the button and in the hint, from the product lookup state.
function refreshTarget(): void {
  if (!target) { button.setTarget({ enabled: false, text: 'Add' }); return; }
  const st = products.status(target.code);
  const p = products.product(target.code);
  if (st === 'found' && p) {
    button.setTarget({ enabled: true, text: 'Add: ' + p.name.slice(0, 28) });
    setHint(p.brand ? p.brand + ' · ' + target.code : target.code);
  } else if (st === 'missing') {
    button.setTarget({ enabled: false, text: 'Not in database' });
    setHint(target.code + ' is not in the database.');
  } else {
    button.setTarget({ enabled: false, text: 'Looking up...' });
    setHint(target.code);
  }
}

// Step 1: Add opens the expiry chooser for the targeted product.
function addTarget(): void {
  const out = addFlow.tap(target ? target.code : null, target && target.expiry ? target.expiry : '');
  if (out.kind === 'needs-settings') { panel.open(); toast.show('Set the link and key first.', 3000); return; }
  if (out.kind === 'duplicate') { button.flash('fail', 'Already added: ' + out.label, 2000); return; }
  if (out.kind === 'choose-date') openChooser(out.code, out.product, out.codeExpiry);
}

// Step 2: one row of chips. The chosen date is sent with the item.
function openChooser(code: string, p: Product, codeExpiry: string): void {
  chooser = { code: code, product: p };
  chips.open('Best before? ' + p.name.slice(0, 30), codeExpiry);
  button.setWaiting('Choose a date above');
}

function closeChooser(): void {
  chooser = null;
  chips.close();
  button.setWaiting(null);
}

function chosen(expiry: string): void {
  if (!chooser) return;
  const c = chooser;
  closeChooser();
  void doAdd(c.code, c.product, expiry);
}

// Step 3: send the item and show the result on the button.
async function doAdd(code: string, p: Product, expiry: string): Promise<void> {
  button.flash('pending', 'Adding... ' + p.name.slice(0, 26), 0);
  const r = await addFlow.confirm(code, p, expiry, location.value);
  if (r.kind === 'added') button.flash('ok', '✓ ' + r.label, 1000);
  else button.flash('fail', '✕ ' + r.text, 4000);
}

const scanner = new Scanner({
  video: byId<HTMLVideoElement>('cam'),
  canvas: byId<HTMLCanvasElement>('ov'),
  detector: createBarcodeDetector(),
  openCamera: openCamera,
  now: () => Date.now(),
  requestFrame: cb => { requestAnimationFrame(() => cb()); }
}, {
  onTarget: onTargetSeen,
  onLost: onLost,
  onStatus: setHint,
  onMessage: (text, ms) => toast.show(text, ms)
});
void scanner.start();

if (!settings.get()) { panel.open(); toast.show('Set the link and key first.', 4000); }
