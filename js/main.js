// Wiring only. Connects the feature folders. Only this file imports from more than one of them.
import { startScanner } from './scanner/index.js';
import { lookupProduct, productStatus, getProduct } from './products/index.js';
import { getCredentials, createSettingsPanel } from './settings/index.js';
import { createSheetApi } from './sheet-api/index.js';
import { createAddButton, createExpiryChips, createToast } from './ui/index.js';

const COOLDOWN_MS = 5000;   // the same barcode cannot be added twice within this time

const $ = id => document.getElementById(id);
const toast = createToast($('msg'));
const sheetApi = createSheetApi(getCredentials);
const panel = createSettingsPanel($('panel'), { testConnection: creds => sheetApi.testConnection(creds) });
const button = createAddButton($('addBtn'), { onPress: addTarget });
const chips = createExpiryChips($('chips'), { onChoose: chosen, onCancel: closeChooser });
const lastAdded = new Map();   // code -> time added
let target = null;             // { code, expiry, seenAt } from the scanner
let chooser = null;            // { code, product } while the date chips are open

function setHint(text) { $('hint').textContent = text; }

$('gear').addEventListener('click', () => panel.open());

// Scanner callbacks.
function onTargetSeen(t) {
  target = t;
  lookupProduct(t.code).then(() => {
    if (target && target.code === t.code) refreshTarget();
  });
  refreshTarget();
}

function onLost() {
  target = null;
  refreshTarget();
  setHint('Point the camera at a barcode.');
}

// Shows the target on the button and in the hint, from the product lookup state.
function refreshTarget() {
  if (!target) { button.setTarget({ enabled: false, text: 'Add' }); return; }
  const st = productStatus(target.code);
  const p = getProduct(target.code);
  if (st === 'found') {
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
function addTarget() {
  if (!getCredentials()) { panel.open(); toast.show('Set the link and key first.', 3000); return; }
  if (!target) return;
  const code = target.code;
  const p = getProduct(code);
  if (!p) return;
  const label = p.name.slice(0, 26);
  if (Date.now() - (lastAdded.get(code) || 0) < COOLDOWN_MS) {
    button.flash('fail', 'Already added: ' + label, 2000);
    return;
  }
  openChooser(code, p, target.expiry || '');
}

// Step 2: one row of chips. The chosen date is sent with the item.
function openChooser(code, p, codeExpiry) {
  chooser = { code: code, product: p };
  chips.open({ title: 'Best before? ' + p.name.slice(0, 30), codeExpiry: codeExpiry });
  button.setWaiting('Choose a date above');
}

function closeChooser() {
  chooser = null;
  chips.close();
  button.setWaiting(null);
}

function chosen(expiry) {
  if (!chooser) return;
  const c = chooser;
  closeChooser();
  doAdd(c.code, c.product, expiry);
}

// Step 3: send the item and show the result on the button.
async function doAdd(code, p, expiry) {
  const label = p.name.slice(0, 26);
  lastAdded.set(code, Date.now());
  button.flash('pending', 'Adding... ' + label, 0);
  const r = await sheetApi.addItem({
    name: p.name, brand: p.brand, barcode: code, quantity: 1, unit: 'pcs', expiry: expiry,
    location: $('location').value, nutrition: p.nutrition, notes: ''
  });
  if (r.ok) {
    button.flash('ok', '✓ ' + label, 1000);
    return;
  }
  lastAdded.delete(code);
  button.flash('fail', '✕ ' + failText(r), 4000);
}

function failText(r) {
  if (r.reason === 'forbidden') return 'Key is wrong';
  if (r.reason === 'network') return 'No connection';
  if (r.reason === 'no-credentials') return 'Set the link and key first';
  return r.detail || 'Not added';
}

startScanner({
  video: $('cam'),
  canvas: $('ov'),
  onTarget: onTargetSeen,
  onLost: onLost,
  onStatus: setHint,
  onMessage: (text, ms) => toast.show(text, ms)
});

if (!getCredentials()) { panel.open(); toast.show('Set the link and key first.', 4000); }
