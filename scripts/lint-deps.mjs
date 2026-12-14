// Runs the import rules in .dependency-cruiser.cjs. Fails on any violation, and also when it sees no modules,
// so a broken setup can't pass silently.
import { spawnSync } from 'node:child_process';

const run = spawnSync('./node_modules/.bin/depcruise', ['src', '--config', '.dependency-cruiser.cjs', '--output-type', 'json'], { encoding: 'utf8' });
const out = JSON.parse(run.stdout);
if (out.summary.totalCruised === 0) { console.error('lint:deps saw no modules. The setup is broken.'); process.exit(1); }
if (out.summary.violations.some(v => v.rule.severity === 'error')) {
  for (const v of out.summary.violations) console.error(`${v.rule.severity} ${v.rule.name}: ${v.from} -> ${v.to}`);
  process.exit(1);
}
console.log(`lint:deps: ${out.summary.totalCruised} modules, ${out.summary.totalDependenciesCruised} dependencies, no violations.`);
