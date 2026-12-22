// Runs the real page (index.html plus the bundled src/) in jsdom, against the real server code in server/Api.gs.
// Only the phone camera, the Open Food Facts lookup and the network are faked. Everything else is the real code.
import { build } from 'esbuild';
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { JSDOM } from 'jsdom';

const KEY = 'k'.repeat(20);

interface FetchOptions { method: string; mode: string; credentials: string; headers: Record<string, string>; body: string }
const PAGE_URL = 'https://shasan033.github.io/grocery-scanner/';
const SHEET_URL = 'https://script.google.com/macros/s/TEST/exec';
const BARCODE = '5012345678905';

// The real server code, run in a sandbox with fake Apps Script globals. Rows are kept in memory.
function startServer() {
  const rows: unknown[][] = [];
  const sandbox = {
    SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: () => ({ appendRow: (r: unknown[]) => rows.push(r) }) }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (name: string) => (name === 'API_KEY' ? KEY : null) }) },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (text: string) => ({ setMimeType: () => text })
    }
  };
  vm.createContext(sandbox);
  vm.runInContext(readFileSync('server/Api.gs', 'utf8'), sandbox);
  const doPost = (body: string): string => (sandbox as unknown as { doPost: (e: unknown) => string }).doPost({ postData: { contents: body } });
  return { rows, doPost };
}

// The app bundle, built the same way as the deploy build.
async function bundleApp(): Promise<string> {
  const result = await build({ entryPoints: ['src/main.ts'], bundle: true, format: 'iife', target: 'es2020', write: false, logLevel: 'warning' });
  return result.outputFiles[0].text;
}

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

async function until(check: () => boolean, ms = 3000): Promise<void> {
  const end = Date.now() + ms;
  while (!check()) {
    if (Date.now() > end) throw new Error('timed out waiting for the page');
    await sleep(20);
  }
}

const bundle = bundleApp();
const openPages: { close: () => void }[] = [];
// Closing each window stops its timers, so node can exit.
after(() => openPages.forEach(p => p.close()));

async function openPage(openFoodFacts: unknown) {
  const server = startServer();
  const html = readFileSync('index.html', 'utf8').replace(/<script[\s\S]*?<\/script>/, '');
  const dom = new JSDOM(html, { url: PAGE_URL, runScripts: 'outside-only', pretendToBeVisual: true });
  // The window is driven by test code, so its globals are typed loosely here.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const w: any = dom.window;

  w.localStorage.setItem('apiBase', SHEET_URL);
  w.localStorage.setItem('apiKey', KEY);

  // Fake camera. The detector reports the barcode set by the test.
  let seen: { value: string; format: string } | null = null;
  w.BarcodeDetector = class {
    constructor(private options: { formats: string[] }) {}
    async detect() {
      return seen && this.options.formats.includes(seen.format)
        ? [{ rawValue: seen.value, boundingBox: { x: 1, y: 1, width: 5, height: 5 } }]
        : [];
    }
  };
  Object.defineProperty(w.navigator, 'mediaDevices', {
    value: { getUserMedia: async () => ({ getVideoTracks: () => [{ applyConstraints: async () => {} }], getTracks: () => [] }) }
  });
  w.HTMLCanvasElement.prototype.getContext = () => new Proxy({}, { get: () => () => {}, set: () => true }) as never;
  Object.defineProperty(w.HTMLMediaElement.prototype, 'readyState', { get: () => 4 });

  const sheetRequests: FetchOptions[] = [];
  // Only two network targets exist: the product database and the sheet API. Anything else is an error.
  w.fetch = async (url: string, options?: FetchOptions) => {
    if (String(url).startsWith('https://world.openfoodfacts.org/')) {
      return { status: 200, ok: true, json: async () => openFoodFacts };
    }
    if (url === SHEET_URL && options) {
      sheetRequests.push(options);
      // Apps Script cannot answer a CORS preflight, so any header beyond text/plain fails as a network error.
      if (options.headers['Content-Type'] !== 'text/plain') throw new TypeError('Failed to fetch');
      const text = server.doPost(options.body);
      return { status: 200, text: async () => text };
    }
    throw new TypeError('unexpected request to ' + url);
  };

  w.eval(await bundle);
  openPages.push({ close: () => dom.window.close() });
  const $ = (q: string) => w.document.querySelector(q) as HTMLElement;
  return {
    window: w as Window,
    sheetRequests,
    rows: server.rows,
    chipCodeDate: () => {
      const b = w.document.querySelector('#chips button.code') as HTMLButtonElement | null;
      if (!b) throw new Error('no chip for the code date');
      b.click();
    },
    setLocation: (value: string) => { (w.document.querySelector('#location') as HTMLSelectElement).value = value; },
    see: (value: string, format = 'ean_13') => { seen = { value, format }; },
    button: () => $('#addBtn') as HTMLButtonElement,
    chip: (prefix: string) => {
      const b = [...(w.document.querySelectorAll('#chips button') as NodeListOf<HTMLButtonElement>)].find(x => (x.textContent || '').startsWith(prefix));
      if (!b) throw new Error('no chip starting with ' + prefix);
      b.click();
    }
  };
}

const MILK = { status: 1, product: { product_name: 'Milk', brands: 'Acme', nutriments: { 'energy-kcal_100g': 64 } } };

test('adding a found product with no date writes one row and shows the name', async () => {
  const page = await openPage(MILK);
  page.see(BARCODE);
  await until(() => !page.button().disabled);
  page.button().click();
  page.chip('No date');
  await until(() => page.button().textContent === '✓ Milk');

  assert.equal(page.rows.length, 1);
  const [name, brand, barcode, quantity, unit, expiry, , , location] = page.rows[0];
  assert.equal(name, 'Milk');
  assert.equal(brand, 'Acme');
  assert.equal(barcode, BARCODE);
  assert.equal(quantity, 1);
  assert.equal(unit, 'pcs');
  assert.equal(expiry, '');
  assert.equal(location, 'Fridge');
});

test('a date chosen from the chips is written to the row', async () => {
  const page = await openPage(MILK);
  page.see(BARCODE);
  await until(() => !page.button().disabled);
  page.button().click();
  page.chip('+1 week');
  await until(() => page.rows.length === 1);

  const expiry = page.rows[0][5] as Date;
  assert.equal(Object.prototype.toString.call(expiry), '[object Date]');
  assert.ok(expiry.getTime() > Date.now());
});

test('a wrong key is reported on the button and nothing is written', async () => {
  const page = await openPage(MILK);
  page.see(BARCODE);
  await until(() => !page.button().disabled);
  page.button().click();

  // Overwrite the saved key so the server refuses it.
  page.window.localStorage.setItem('apiKey', 'x'.repeat(20));
  page.chip('No date');
  await until(() => page.button().textContent === '✕ Key is wrong');
  assert.equal(page.rows.length, 0);
});

test('a product that is not in the database cannot be added', async () => {
  const page = await openPage({ status: 0 });
  page.see(BARCODE);
  await until(() => page.button().textContent === 'Not in database');
  assert.equal(page.button().disabled, true);
  assert.equal(page.rows.length, 0);
});

test('the request is sent without cookies and as text/plain, so no preflight is needed', async () => {
  const page = await openPage(MILK);
  page.see(BARCODE);
  await until(() => !page.button().disabled);
  page.button().click();
  page.chip('No date');
  await until(() => page.button().textContent === '✓ Milk');

  assert.equal(page.sheetRequests.length, 1);
  assert.equal(page.sheetRequests[0].credentials, 'omit');
  assert.equal(page.sheetRequests[0].headers['Content-Type'], 'text/plain');
});

test('the location chosen on the page is the one written', async () => {
  const page = await openPage(MILK);
  page.see(BARCODE);
  await until(() => !page.button().disabled);
  page.setLocation('Freezer');
  page.button().click();
  page.chip('No date');
  await until(() => page.button().textContent === '✓ Milk');

  assert.equal(page.rows[0][8], 'Freezer');
});

test('a GS1 DataMatrix code offers its expiry date and writes it', async () => {
  // AI 17 holds the expiry, here 2027-03-12.
  const page = await openPage(MILK);
  page.see('01050123456789051727031210AB', 'data_matrix');
  await until(() => !page.button().disabled);
  page.button().click();
  page.chipCodeDate();
  await until(() => page.rows.length === 1);

  const expiry = page.rows[0][5] as Date;
  assert.equal(expiry.getFullYear(), 2027);
  assert.equal(expiry.getMonth(), 2);
  assert.equal(expiry.getDate(), 12);
});

test('the same product cannot be added twice in a row', async () => {
  const page = await openPage(MILK);
  page.see(BARCODE);
  await until(() => !page.button().disabled);
  page.button().click();
  page.chip('No date');
  await until(() => page.button().textContent === '✓ Milk');
  await until(() => page.button().textContent === 'Add: Milk', 5000);

  page.button().click();
  await until(() => page.button().textContent === 'Already added: Milk');
  assert.equal(page.rows.length, 1);
});
