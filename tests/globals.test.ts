// Checks what dependency-cruiser can't see: which browser globals each file uses.
//   1. Pure modules use no browser globals at all.
//   2. Only settings/storage.ts uses localStorage.
//   3. Only the two network modules call fetch.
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

const files = walk(root).map(abs => ({ rel: relative(root, abs).split(sep).join('/'), src: readFileSync(abs, 'utf8') }));

const PURE = [
  'lib/dates.ts', 'scanner/gs1.ts', 'scanner/target.ts', 'scanner/tracker.ts', 'products/parse.ts',
  'settings/url.ts', 'settings/credentials.ts', 'sheet-api/payload.ts', 'ui/expiry-options.ts', 'add/add-flow.ts'
];

test('pure modules use no browser globals', () => {
  const violations = files
    .filter(f => PURE.includes(f.rel) && /\b(window|document|localStorage|fetch|navigator)\b/.test(f.src))
    .map(f => f.rel);
  assert.deepEqual(violations, []);
});

test('only settings/storage.ts uses localStorage, and only two modules call fetch', () => {
  const storageOk = new Set(['settings/storage.ts']);
  const fetchOk = new Set(['sheet-api/client.ts', 'products/openfoodfacts.ts']);
  const violations: string[] = [];
  for (const f of files) {
    if (/\blocalStorage\b/.test(f.src) && !storageOk.has(f.rel)) violations.push(`${f.rel} uses localStorage`);
    if (/\bfetch\(/.test(f.src) && !fetchOk.has(f.rel)) violations.push(`${f.rel} calls fetch`);
  }
  assert.deepEqual(violations, []);
});
