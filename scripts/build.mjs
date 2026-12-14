// Builds the site into dist/: the scanner (app.js plus index.html) and the architecture site under architecture/.
import { build } from 'esbuild';
import { copyFileSync, mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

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

// The architecture site is served under /grocery-scanner/architecture/ on Pages, so its asset paths need that base.
execFileSync('./node_modules/.bin/likec4', [
  'build', '-o', 'dist/architecture', '--base', '/grocery-scanner/architecture/', '--title', 'Grocery scanner architecture', 'architecture'
], { stdio: 'inherit' });

// GitHub Pages serves only one site-wide 404.html and has no rewrites. The architecture app reads the URL,
// so using its page as the fallback makes deep links such as /architecture/view/context/ work on reload.
copyFileSync('dist/architecture/index.html', 'dist/404.html');
console.log('built dist/');
