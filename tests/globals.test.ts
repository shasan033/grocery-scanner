// Checks what dependency-cruiser can't see: which browser globals each file uses.
//   1. Contexts and shared/ use no browser globals and no timers. They get them through ports.
//   2. Only one adapter may use each API: localStorage, fetch, BarcodeDetector.
// Import rules are in .dependency-cruiser.cjs. Run from the repository root (npm test does).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

const root = resolve(process.cwd(), 'src');

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name): string[] => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return walk(p);
    return p.endsWith('.ts') ? [p] : [];
  });
}

// Source with comments removed, so a word in a comment does not count as a use.
function code(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

const files = walk(root).map(abs => ({
  rel: relative(root, abs).split(sep).join('/'),
  src: code(readFileSync(abs, 'utf8'))
}));

const BROWSER = /\b(window|document|localStorage|sessionStorage|fetch|navigator|BarcodeDetector|requestAnimationFrame|setTimeout|setInterval|clearTimeout|performance)\b|\bDate\.now\(/;
const PURE_LAYER = /^(catalog|capture|inventory|access)\/(domain|application)\/|^shared\//;

test('contexts and shared use no browser globals and no timers', () => {
  const violations = files.filter(f => PURE_LAYER.test(f.rel) && BROWSER.test(f.src)).map(f => f.rel);
  assert.deepEqual(violations, []);
});

test('only the adapters and main.ts touch the browser at all', () => {
  const violations = files
    .filter(f => !PURE_LAYER.test(f.rel) && !f.rel.startsWith('adapters/') && f.rel !== 'main.ts' && BROWSER.test(f.src))
    .map(f => f.rel);
  assert.deepEqual(violations, []);
});

test('each browser API has one adapter that owns it', () => {
  const owners: Record<string, string> = {
    localStorage: 'adapters/local-storage.ts',
    BarcodeDetector: 'adapters/barcode-reader.ts',
  };
  const violations: string[] = [];
  for (const f of files) {
    for (const [api, owner] of Object.entries(owners)) {
      if (new RegExp('\\b' + api + '\\b').test(f.src) && f.rel !== owner) violations.push(`${f.rel} uses ${api}`);
    }
  }
  assert.deepEqual(violations, []);
});

test('only the two network adapters call fetch', () => {
  const fetchOk = new Set(['adapters/open-food-facts.ts', 'adapters/sheet-gateway.ts']);
  const violations = files.filter(f => /\bfetch\(/.test(f.src) && !fetchOk.has(f.rel)).map(f => `${f.rel} calls fetch`);
  assert.deepEqual(violations, []);
});
