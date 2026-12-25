// Bundles each tests/*.test.ts with esbuild, then runs them with node --test.
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync } from 'node:fs';

rmSync('build/test', { recursive: true, force: true });
mkdirSync('build/test', { recursive: true });
const files = readdirSync('tests').filter(f => f.endsWith('.test.ts'));
await build({
  entryPoints: files.map(f => 'tests/' + f),
  bundle: true,
  platform: 'node',
  packages: 'external',
  format: 'esm',
  outdir: 'build/test',
  outExtension: { '.js': '.mjs' },
  logLevel: 'warning'
});
execFileSync(process.execPath, ['--test', ...files.map(f => 'build/test/' + f.replace(/\.ts$/, '.mjs'))], { stdio: 'inherit' });
