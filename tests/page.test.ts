// The one page test. It runs the real page (index.html plus the bundled src/) in jsdom and checks the parts are wired together.
// What goes into each request is checked in the sheet-api and add-flow tests.
// Only the camera, the Open Food Facts lookup and the sheet's network are faked. The decisions are tested in add-flow.test.ts.
import { build } from 'esbuild';
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const PAGE_URL = 'https://shasan033.github.io/grocery-scanner/';
const SHEET_URL = 'https://script.google.com/macros/s/TEST/exec';
const KEY = 'k'.repeat(20);
// A GS1 DataMatrix code: GTIN 05012345678905 and AI 17 expiry 2027-03-12.
const GS1_CODE = '01050123456789051727031210AB';
const MILK = { status: 1, product: { product_name: 'Milk', brands: 'Acme', nutriments: { 'energy-kcal_100g': 64 } } };

interface SheetRequest { credentials: string; headers: Record<string, string>; body: string }

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

async function until(check: () => boolean, ms = 3000): Promise<void> {
  const end = Date.now() + ms;
  while (!check()) {
    if (Date.now() > end) throw new Error('timed out waiting for the page');
    await sleep(20);
  }
}

const bundle = build({ entryPoints: ['src/main.ts'], bundle: true, format: 'iife', target: 'es2020', write: false, logLevel: 'warning' })
  .then(result => result.outputFiles[0].text);
const openPages: { close: () => void }[] = [];
// Closing each window stops its timers, so node can exit.
after(() => openPages.forEach(p => p.close()));

async function openPage() {
  const html = readFileSync('index.html', 'utf8').replace(/<script[\s\S]*?<\/script>/, '');
  const dom = new JSDOM(html, { url: PAGE_URL, runScripts: 'outside-only', pretendToBeVisual: true });
  // The window is driven by test code, so its globals are typed loosely here.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const w: any = dom.window;
  w.localStorage.setItem('apiBase', SHEET_URL);
  w.localStorage.setItem('apiKey', KEY);
  // jsdom has no crypto.randomUUID; the page needs it for each add's id.
  Object.defineProperty(w, 'crypto', { value: globalThis.crypto });

  // Fake camera. The detector reports the code set by the test.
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

  // The sheet accepts only text/plain without cookies, as Apps Script does. Anything else fails like a CORS preflight.
  const sheetRequests: SheetRequest[] = [];
  w.fetch = async (url: string, options?: SheetRequest) => {
    if (String(url).startsWith('https://world.openfoodfacts.org/')) {
      return { status: 200, ok: true, json: async () => MILK };
    }
    if (url === SHEET_URL && options) {
      if (options.headers['Content-Type'] !== 'text/plain') throw new TypeError('Failed to fetch');
      // The connection check (no item) says this server accepts ids; the adds are recorded.
      const isCheck = !JSON.parse(options.body).item;
      if (!isCheck) sheetRequests.push(options);
      return { status: 200, text: async () => (isCheck ? '{"ok":true,"ids":true}' : '{"ok":true}') };
    }
    throw new TypeError('unexpected request to ' + url);
  };

  w.eval(await bundle);
  openPages.push({ close: () => dom.window.close() });
  const $ = (q: string) => w.document.querySelector(q) as HTMLElement;
  return {
    sheetRequests,
    see: (value: string, format = 'ean_13') => { seen = { value, format }; },
    button: () => $('#addBtn') as HTMLButtonElement,
    // A tap on Add: the finger goes down and up on the button.
    tapAdd: () => {
      const b = $('#addBtn');
      b.dispatchEvent(new w.Event('pointerdown'));
      b.dispatchEvent(new w.Event('pointerup'));
    },
    chooseCodeDate: () => {
      const b = w.document.querySelector('#chips button.code') as HTMLButtonElement | null;
      if (!b) throw new Error('no chip for the code date');
      b.click();
    }
  };
}

// The wiring: a scanned code reaches the add flow, the chooser opens, and the save reaches the sheet and shows on the button.
// If the request were malformed, the sheet fake would refuse it and the button would show a failure instead.
test('scan, choose a date, add: the button shows the saved item', async () => {
  const page = await openPage();
  page.see(GS1_CODE, 'data_matrix');
  await until(() => !page.button().disabled);
  page.tapAdd();
  page.chooseCodeDate();
  await until(() => page.button().textContent === '✓ Milk');
  assert.equal(page.sheetRequests.length, 1);
});
