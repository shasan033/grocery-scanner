// Enforces the layout rules of src/:
//   1. Feature folders (scanner, products, settings, sheet-api, ui) import nothing from another feature folder.
//   2. Only main.ts imports across feature folders, and only each folder's index.ts.
//   3. lib/ is shared and imports nothing from a feature folder.
//   4. Pure modules touch no browser API (lib/dom.ts is the one lib file that does, on purpose).
//   5. Only settings/storage.ts touches localStorage, and only sheet-api/client.ts and products/openfoodfacts.ts call fetch.
// Run from the repository root (npm test does).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, dirname, relative, resolve, sep } from 'node:path';

const root = resolve(process.cwd(), 'src');
const FEATURES = ['scanner', 'products', 'settings', 'sheet-api', 'ui'];
const PURE = [
  'lib/dates.ts', 'scanner/gs1.ts', 'scanner/target.ts', 'scanner/tracker.ts', 'products/parse.ts',
  'settings/url.ts', 'settings/credentials.ts', 'sheet-api/payload.ts', 'ui/expiry-options.ts'
];

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name): string[] => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return walk(p);
    return p.endsWith('.ts') ? [p] : [];
  });
}

const toRel = (abs: string): string => relative(root, abs).split(sep).join('/');
const folderOf = (rel: string): string => (rel === 'main.ts' ? 'main' : rel.includes('/') ? rel.split('/')[0]! : 'root');

// Static imports, re-exports and dynamic imports.
const STATIC_FROM = /^\s*(?:import|export)\s[^'"`;]*?from\s*['"]([^'"]+)['"]/gm;
const SIDE_EFFECT = /^\s*import\s*['"]([^'"]+)['"]/gm;
const DYNAMIC = /import\(\s*['"]([^'"]+)['"]\s*\)/g;

function specifiers(src: string): string[] {
  const out: string[] = [];
  for (const re of [STATIC_FROM, SIDE_EFFECT, DYNAMIC]) {
    for (const m of src.matchAll(re)) out.push(m[1]!);
  }
  return out;
}

const files = walk(root).map(abs => ({ abs, rel: toRel(abs), src: readFileSync(abs, 'utf8') }));

test('feature folders import only through index.ts, and only main.ts crosses folders', () => {
  const violations: string[] = [];
  for (const f of files) {
    const own = folderOf(f.rel);
    for (const spec of specifiers(f.src)) {
      if (!spec.startsWith('.')) continue;
      const abs = resolve(dirname(f.abs), spec.replace(/\.js$/, '.ts'));
      if (!existsSync(abs)) { violations.push(`${f.rel}: ${spec} does not exist`); continue; }
      const target = toRel(abs);
      const tf = folderOf(target);

      if (tf === 'main') { violations.push(`${f.rel}: nothing may import main.ts`); continue; }
      if (own === 'main') {
        if (FEATURES.includes(tf) && target !== `${tf}/index.ts`) {
          violations.push(`${f.rel}: imports ${target}, but only ${tf}/index.ts is public`);
        }
        continue;
      }
      if (FEATURES.includes(tf) && tf !== own) {
        violations.push(`${f.rel}: imports from ${tf}/, but only main.ts may cross feature folders`);
      }
    }
  }
  assert.deepEqual(violations, []);
});

test('the pure modules touch no browser API', () => {
  const pure = new Set(PURE);
  const violations: string[] = [];
  for (const f of files) {
    if (!pure.has(f.rel)) continue;
    if (/\b(window|document|localStorage|fetch|navigator)\b/.test(f.src)) violations.push(f.rel);
  }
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
