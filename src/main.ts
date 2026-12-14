// Composition root: builds the real adapters, hands them to the contexts, and runs the page.
// The only file that imports from more than one context, and it does so through their index.ts files.
import { ScanSession } from './capture/index.js';
import type { SeenTarget } from './capture/index.js';
import { ProductCatalog } from './catalog/index.js';
import type { Product } from './catalog/index.js';
import { ConnectionSettings } from './access/index.js';
import { Inventory } from './inventory/index.js';
import type { AddResult } from './inventory/index.js';
import {
  AddButton, BrowserCamera, BrowserClock, CanvasScanView, ExpiryChips, LocalStorageStore, OpenFoodFactsSource,
  SettingsPanel, SheetApiGateway, Toast, byId, createBarcodeReader
} from './adapters/index.js';

const COOLDOWN_MS = 5000;   // the same barcode cannot be added twice within this time

const clock = new BrowserClock();
const settings = new ConnectionSettings(new LocalStorageStore());
const inventory = new Inventory(settings, new SheetApiGateway());
const catalog = new ProductCatalog(new OpenFoodFactsSource(), clock, 3000);
const toast = new Toast(byId('msg'));
const panel = new SettingsPanel(byId('panel'), {
  settings: settings,
  testConnection: c => inventory.testConnection(c)
});
const button = new AddButton(byId<HTMLButtonElement>('addBtn'), () => addTarget());
const chips = new ExpiryChips(byId('chips'), { onChoose: chosen, onCancel: closeChooser });
const lastAdded = new Map<string, number>();
const location = byId<HTMLSelectElement>('location');
let target: SeenTarget | null = null;   // the barcode the scanner sees now
let chooser: { code: string; product: Product } | null = null;   // set while the date chips are open

function setHint(text: string): void { byId('hint').textContent = text; }

byId('gear').addEventListener('click', () => panel.open());

// Scanner callbacks.
function onTargetSeen(t: SeenTarget): void {
  target = t;
  void catalog.lookup(t.code).then(() => {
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
  const st = catalog.status(target.code);
  const p = catalog.product(target.code);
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
  if (!settings.get()) { panel.open(); toast.show('Set the link and key first.', 3000); return; }
  if (!target) return;
  const code = target.code;
  const p = catalog.product(code);
  if (!p) return;
  const label = p.name.slice(0, 26);
  if (Date.now() - (lastAdded.get(code) ?? 0) < COOLDOWN_MS) {
    button.flash('fail', 'Already added: ' + label, 2000);
    return;
  }
  openChooser(code, p, target.expiry || '');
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
  const label = p.name.slice(0, 26);
  lastAdded.set(code, Date.now());
  button.flash('pending', 'Adding... ' + label, 0);
  const r: AddResult = await inventory.add({
    name: p.name, brand: p.brand, barcode: code, nutrition: p.nutrition,
    expiry: expiry, location: location.value
  });
  if (r.ok) {
    button.flash('ok', '✓ ' + label, 1000);
    return;
  }
  lastAdded.delete(code);
  button.flash('fail', '✕ ' + failText(r), 4000);
}

function failText(r: { reason: string; detail?: string }): string {
  if (r.reason === 'forbidden') return 'Key is wrong';
  if (r.reason === 'network') return 'No connection';
  if (r.reason === 'no-credentials') return 'Set the link and key first';
  return r.detail || 'Not added';
}

const video = byId<HTMLVideoElement>('cam');
const scan = new ScanSession({
  camera: new BrowserCamera(video),
  reader: createBarcodeReader(video),
  view: new CanvasScanView(byId<HTMLCanvasElement>('ov')),
  clock: clock
}, {
  onTarget: onTargetSeen,
  onLost: onLost,
  onStatus: setHint,
  onMessage: (text, ms) => toast.show(text, ms)
});
void scan.start();

if (!settings.get()) { panel.open(); toast.show('Set the link and key first.', 4000); }
