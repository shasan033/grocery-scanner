// Fails when the architecture model and the real imports disagree.
//   - A relation in the model between two folders must exist in the code.
//   - A relation in the code between two folders must be in the model.
//   - Every folder in src/ that the model maps must exist.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';

const MODEL_JSON = 'build/model.json';
mkdirSync('build', { recursive: true });
execFileSync('./node_modules/.bin/likec4', ['export', 'json', '-o', MODEL_JSON, 'architecture'], { stdio: 'ignore' });
const model = JSON.parse(readFileSync(MODEL_JSON, 'utf8'));

// The model's component ids, mapped to the folder or file in src/ that implements each one.
const FOLDER_OF = {
  'inventory.scanner.main': 'main',
  'inventory.scanner.catalogCtx': 'catalog',
  'inventory.scanner.captureCtx': 'capture',
  'inventory.scanner.inventoryCtx': 'inventory',
  'inventory.scanner.accessCtx': 'access',
  'inventory.scanner.sharedKernel': 'shared',
  'inventory.scanner.adapters': 'adapters'
};

const modelEdges = new Set();
for (const r of Object.values(model.relations)) {
  const a = FOLDER_OF[r.source.model], b = FOLDER_OF[r.target.model];
  if (a && b) modelEdges.add(`${a} -> ${b}`);
}

// The real imports, from dependency-cruiser.
const run = spawnSync('./node_modules/.bin/depcruise', ['src', '--config', '.dependency-cruiser.cjs', '--output-type', 'json'], { encoding: 'utf8' });
const cruise = JSON.parse(run.stdout);
const folderOf = p => { const r = p.replace(/^src\//, ''); return r === 'main.ts' ? 'main' : r.split('/')[0].replace(/\.ts$/, ''); };
const codeEdges = new Set();
const codeFolders = new Set();
for (const m of cruise.modules) {
  codeFolders.add(folderOf(m.source));
  for (const d of m.dependencies) {
    if (!d.resolved || !d.resolved.startsWith('src/')) continue;
    const a = folderOf(m.source), b = folderOf(d.resolved);
    if (a !== b) codeEdges.add(`${a} -> ${b}`);
  }
}

const problems = [];
for (const e of modelEdges) {
  if (!codeEdges.has(e)) problems.push(`in model, not in code: ${e}`);
}
for (const e of codeEdges) {
  if (!modelEdges.has(e)) problems.push(`in code, not in model: ${e}`);
}
for (const f of new Set(Object.values(FOLDER_OF))) {
  if (!codeFolders.has(f)) problems.push(`${f} is in the model but not in src/.`);
}

if (problems.length) {
  console.error('Architecture drift:\n  ' + problems.join('\n  '));
  process.exit(1);
}
console.log(`No drift: ${modelEdges.size} model relations and ${codeEdges.size} code edges agree.`);
