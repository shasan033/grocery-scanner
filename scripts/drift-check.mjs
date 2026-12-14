// Fails when the architecture model and the real imports disagree.
//   - A relation in the model between two built folders must exist in the code.
//   - A relation in the code between folders must be in the model.
//   - Planned elements (kind componentPlanned) may be absent from code. Once one appears in src/, the check fails
//     until the model marks it as built.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';

const MODEL_JSON = 'build/model.json';
mkdirSync('build', { recursive: true });
execFileSync('./node_modules/.bin/likec4', ['export', 'json', '-o', MODEL_JSON, 'architecture'], { stdio: 'ignore' });
const model = JSON.parse(readFileSync(MODEL_JSON, 'utf8'));

// The model's component ids, mapped to the folder in src/ that implements each one.
const FOLDER_OF = {
  'inventory.scanner.main': 'main',
  'inventory.scanner.scannerFolder': 'scanner',
  'inventory.scanner.productsFolder': 'products',
  'inventory.scanner.settingsFolder': 'settings',
  'inventory.scanner.sheetApi': 'sheet-api',
  'inventory.scanner.uiFolder': 'ui',
  'inventory.scanner.libFolder': 'lib',
  'inventory.scanner.adapters': 'adapters'
};

const modelEdges = new Set();
const plannedFolders = new Set();
for (const [id, el] of Object.entries(model.elements)) {
  if (FOLDER_OF[id] && String(el.kind).toLowerCase().includes('planned')) plannedFolders.add(FOLDER_OF[id]);
}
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
  const [a] = e.split(' -> ');
  if (plannedFolders.has(a)) continue;   // planned source: not built yet
  if (!codeEdges.has(e)) problems.push(`in model, not in code: ${e}`);
}
for (const e of codeEdges) {
  if (!modelEdges.has(e)) problems.push(`in code, not in model: ${e}`);
}
for (const f of plannedFolders) {
  if (codeFolders.has(f)) problems.push(`${f} is marked planned but exists in src/. Mark it built in architecture/model.c4.`);
}

if (problems.length) {
  console.error('Architecture drift:\n  ' + problems.join('\n  '));
  process.exit(1);
}
console.log(`No drift: ${modelEdges.size} model relations and ${codeEdges.size} code edges agree (planned: ${[...plannedFolders].join(', ') || 'none'}).`);
