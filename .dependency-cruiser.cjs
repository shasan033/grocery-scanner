// Import rules for src/. Run with: npm run lint:deps
// The rules say what may import what. The model in architecture/ says what the design is,
// and scripts/drift-check.mjs checks that the two agree.

const FEATURES = ['scanner', 'products', 'settings', 'sheet-api', 'ui'];
const ALL_FEATURES = `(${FEATURES.join('|')})`;

// A feature folder may not import another feature folder.
const crossFeature = FEATURES.map(f => ({
  name: `no-${f}-into-other-features`,
  severity: 'error',
  comment: `${f}/ imports nothing from another feature folder. Only main.ts wires them together.`,
  from: { path: `^src/${f}/` },
  to: { path: `^src/(${FEATURES.filter(x => x !== f).join('|')})/` }
}));

module.exports = {
  forbidden: [
    ...crossFeature,
    {
      name: 'main-imports-feature-folders-through-index-only',
      severity: 'error',
      comment: 'main.ts may import a feature folder only through its index.ts.',
      from: { path: '^src/main\\.ts$' },
      to: { path: `^src/${ALL_FEATURES}/`, pathNot: `^src/${ALL_FEATURES}/index\\.ts$` }
    },
    {
      name: 'lib-imports-no-feature-folders',
      severity: 'error',
      comment: 'lib/ is shared by every folder, so it imports no feature folder.',
      from: { path: '^src/lib/' },
      to: { path: `^src/${ALL_FEATURES}/` }
    },
    {
      name: 'nothing-imports-main',
      severity: 'error',
      comment: 'main.ts is the composition root. Nothing imports it.',
      from: { pathNot: '^src/main\\.ts$' },
      to: { path: '^src/main\\.ts$' }
    }
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    includeOnly: '^src/',
    tsConfig: { fileName: 'tsconfig.json' },
    tsPreCompilationDeps: true,
    enhancedResolveOptions: { extensions: ['.ts', '.js'] }
  }
};
