// Enforces the layout rules of js/:
//   1. Feature folders (scanner, products, settings, sheet-api, ui) import nothing from another feature folder.
//   2. Only main.js imports across feature folders, and it imports only each folder's index.js.
//   3. lib/ is shared and imports nothing from a feature folder.
//   4. Pure modules touch no browser API.
//   5. Only settings/storage.js touches localStorage, and only sheet-api/client.js and products/openfoodfacts.js call fetch.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'js');
const FEATURES = ['scanner', 'products', 'settings', 'sheet-api', 'ui'];
const PURE = [
  'lib/dates.js', 'scanner/gs1.js', 'scanner/target.js', 'products/parse.js',
  'settings/url.js', 'settings/credentials.js', 'sheet-api/payload.js', 'ui/expiry-options.js'
];

function walk(dir) {
  return readdirSync(dir).flatMap(name => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return walk(p);
    return p.endsWith('.js') ? [p] : [];
  });
}

const toRel = abs => relative(root, abs).split(sep).join('/');
const folderOf = rel => (rel === 'main.js' ? 'main' : rel.split('/').length > 1 ? rel.split('/')[0] : 'root');

// Static imports, re-exports and dynamic imports.
const STATIC_FROM = /^\s*(?:import|export)\s[^'"`;]*?from\s*['"]([^'"]+)['"]/gm;
const SIDE_EFFECT = /^\s*import\s*['"]([^'"]+)['"]/gm;
const DYNAMIC = /import\(\s*['"]([^'"]+)['"]\s*\)/g;

function specifiers(src) {
  const out = [];
  for (const re of [STATIC_FROM, SIDE_EFFECT, DYNAMIC]) {
    for (const m of src.matchAll(re)) out.push(m[1]);
  }
  return out;
}

const files = walk(root).map(abs => ({ abs, rel: toRel(abs), src: readFileSync(abs, 'utf8') }));

test('feature folders import only through index.js, and only main.js crosses folders', () => {
  const violations = [];
  for (const f of files) {
    const own = folderOf(f.rel);
    for (const spec of specifiers(f.src)) {
      if (!spec.startsWith('.')) continue;
      const abs = resolve(dirname(f.abs), spec);
      if (!existsSync(abs)) { violations.push(`${f.rel}: ${spec} does not exist`); continue; }
      const target = toRel(abs);
      const tf = folderOf(target);

      if (tf === 'main') { violations.push(`${f.rel}: nothing may import main.js`); continue; }
      if (own === 'main') {
        if (FEATURES.includes(tf) && target !== `${tf}/index.js`) {
          violations.push(`${f.rel}: imports ${target}, but only ${tf}/index.js is public`);
        }
        continue;
      }
      if (FEATURES.includes(tf) && tf !== own) {
        violations.push(`${f.rel}: imports from ${tf}/, but only main.js may cross feature folders`);
      }
    }
  }
  assert.deepEqual(violations, []);
});

test('lib/ and the pure modules touch no browser API', () => {
  const violations = [];
  for (const rel of PURE) {
    const src = readFileSync(join(root, rel), 'utf8');
    if (/\b(window|document|localStorage|fetch|navigator)\b/.test(src)) violations.push(rel);
  }
  assert.deepEqual(violations, []);
  for (const f of files.filter(f => f.rel.startsWith('lib/'))) {
    assert.doesNotMatch(f.src, /\b(window|document|localStorage|fetch|navigator)\b/, f.rel);
  }
});

test('only settings/storage.js uses localStorage, and only two modules call fetch', () => {
  const storageOk = new Set(['settings/storage.js']);
  const fetchOk = new Set(['sheet-api/client.js', 'products/openfoodfacts.js']);
  const violations = [];
  for (const f of files) {
    if (/\blocalStorage\b/.test(f.src) && !storageOk.has(f.rel)) violations.push(`${f.rel} uses localStorage`);
    if (/\bfetch\(/.test(f.src) && !fetchOk.has(f.rel)) violations.push(`${f.rel} calls fetch`);
  }
  assert.deepEqual(violations, []);
});
