// Write-only API for the scanner page. One endpoint: POST <web app>/exec (bare, no path)
// Request body (text/plain, JSON): { "v": 1, "key": "<API_KEY>", "item": { ...allow-listed fields... } }
// The version is in the body, not the path: a path after /exec breaks cross-origin replies from GitHub Pages.
// Responses: { "ok": true } or { "ok": false, "error": "..." }. Apps Script always answers HTTP 200.
// Set the script property API_KEY under Project Settings > Script properties. Never log it.

const API_VERSION = 1;
const MAX_BODY = 4000;
const ROOT_FIELDS = ['v', 'key', 'item'];
const ITEM_FIELDS = ['name', 'brand', 'barcode', 'quantity', 'unit', 'expiry', 'location', 'nutrition', 'notes'];
const NUTRITION_FIELDS = ['kcal', 'fat', 'satFat', 'carbs', 'sugars', 'fiber', 'protein', 'salt'];
const UNITS = ['pcs', 'g', 'kg', 'ml', 'l', 'pack'];
const LOCATIONS = ['Fridge', 'Freezer', 'Pantry', 'Other'];

function doPost(e) {
  if (!e || !e.postData || typeof e.postData.contents !== 'string') return reply({ ok: false, error: 'bad request' });
  const body = e.postData.contents;
  if (body.length === 0 || body.length > MAX_BODY) return reply({ ok: false, error: 'bad request' });

  let req;
  try { req = JSON.parse(body); } catch (err) { return reply({ ok: false, error: 'bad request' }); }
  if (!isPlainObject(req) || !onlyKeys(req, ROOT_FIELDS)) return reply({ ok: false, error: 'bad request' });
  if (req.v !== API_VERSION) return reply({ ok: false, error: 'unsupported version' });
  if (!keyMatches(req.key)) return reply({ ok: false, error: 'forbidden' });

  // Connection check: a correct key with no item writes nothing.
  if (req.item === undefined) return reply({ ok: true });

  let item;
  try { item = validateItem(req.item); } catch (err) { return reply({ ok: false, error: 'invalid item' }); }

  try {
    appendItem(item);
  } catch (err) {
    return reply({ ok: false, error: 'save failed' });
  }
  return reply({ ok: true });
}

function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// Constant-time comparison against the script property. Keys shorter than 16 characters are refused.
function keyMatches(given) {
  const expected = PropertiesService.getScriptProperties().getProperty('API_KEY') || '';
  if (expected.length < 16 || typeof given !== 'string' || given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ given.charCodeAt(i);
  return diff === 0;
}

function isPlainObject(x) {
  return x !== null && typeof x === 'object' && !Array.isArray(x);
}

function onlyKeys(obj, allowed) {
  return Object.keys(obj).every(k => allowed.indexOf(k) >= 0);
}

function text(v, max, required) {
  if (v === undefined || v === null || v === '') {
    if (required) throw new Error('missing');
    return '';
  }
  if (typeof v !== 'string') throw new Error('type');
  const t = v.trim();
  if (t.length > max || (required && t.length === 0)) throw new Error('length');
  return t;
}

function number(v, min, max, fallback) {
  if (v === undefined || v === null || v === '') return fallback;
  const n = typeof v === 'string' ? Number(v) : v;
  if (typeof n !== 'number' || !isFinite(n) || n < min || n > max) throw new Error('number');
  return n;
}

function oneOf(v, list, fallback) {
  if (v === undefined || v === null || v === '') return fallback;
  if (list.indexOf(v) < 0) throw new Error('choice');
  return v;
}

function validateItem(raw) {
  if (!isPlainObject(raw) || !onlyKeys(raw, ITEM_FIELDS)) throw new Error('fields');

  const barcode = text(raw.barcode, 14, false);
  if (barcode && !/^\d{8,14}$/.test(barcode)) throw new Error('barcode');

  const expiry = text(raw.expiry, 10, false);
  if (expiry && !/^\d{4}-\d{2}-\d{2}$/.test(expiry)) throw new Error('expiry');

  let nutrition = {};
  if (raw.nutrition !== undefined && raw.nutrition !== null) {
    if (!isPlainObject(raw.nutrition) || !onlyKeys(raw.nutrition, NUTRITION_FIELDS)) throw new Error('nutrition');
    NUTRITION_FIELDS.forEach(k => {
      nutrition[k] = number(raw.nutrition[k], 0, 10000, null);
    });
  }

  return {
    name: text(raw.name, 100, true),
    brand: text(raw.brand, 100, false),
    barcode: barcode,
    quantity: number(raw.quantity, 0, 100000, 1),
    unit: oneOf(raw.unit, UNITS, 'pcs'),
    expiry: expiry,
    location: oneOf(raw.location, LOCATIONS, 'Other'),
    nutrition: nutrition,
    notes: text(raw.notes, 200, false)
  };
}

// Stops a text value being read as a formula by the sheet.
function safeCell(v) {
  return typeof v === 'string' && /^[=+\-@]/.test(v) ? "'" + v : v;
}

function appendItem(item) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Inventory');
  if (!sh) throw new Error('no sheet');
  const d = item.expiry ? item.expiry.split('-').map(Number) : null;
  const expiry = d ? new Date(d[0], d[1] - 1, d[2]) : '';
  const n = item.nutrition;
  const v = x => (x === null || x === undefined ? '' : x);
  sh.appendRow([safeCell(item.name), safeCell(item.brand), item.barcode, item.quantity, item.unit,
    expiry, new Date(), '', item.location,
    v(n.kcal), v(n.fat), v(n.satFat), v(n.carbs), v(n.sugars), v(n.fiber), v(n.protein), v(n.salt),
    safeCell(item.notes)]);
}
