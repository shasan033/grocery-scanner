// Builds the site into dist/: the scanner (app.js plus index.html). Deploy publishes dist/ as built here.
import { build } from 'esbuild';
import { copyFileSync, mkdirSync, rmSync } from 'node:fs';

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
copyFileSync('index.html', 'dist/index.html');
console.log('built dist/');
