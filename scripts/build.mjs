// Builds the site into dist/: the scanner (app.js plus index.html), the reader worker and the files it loads.
// Deploy publishes dist/ as built here.
import { build } from 'esbuild';
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist');
await build({
  entryPoints: ['src/main.ts'],
  bundle: true,
  format: 'esm',
  target: 'es2020',
  outfile: 'dist/app.js',
  logLevel: 'warning'
});
await build({
  entryPoints: ['src/expiry/worker.ts'],
  bundle: true,
  format: 'esm',
  target: 'es2020',
  outfile: 'dist/expiry-worker.js',
  logLevel: 'warning'
});
copyFileSync('index.html', 'dist/index.html');

// onnxruntime loads these beside the worker.
const ort = join('node_modules', 'onnxruntime-web', 'dist');
for (const f of ['ort-wasm-simd-threaded.wasm', 'ort-wasm-simd-threaded.mjs']) copyFileSync(join(ort, f), join('dist', f));

// The reader's model files, when they are present in expiry-models/. The app works without them and then asks for the date.
if (existsSync('expiry-models')) {
  mkdirSync('dist/expiry');
  for (const f of readdirSync('expiry-models')) copyFileSync(join('expiry-models', f), join('dist/expiry', f));
  console.log('copied expiry model files');
} else {
  console.log('no expiry-models/ folder: the date reader will report no date');
}
console.log('built dist/');
