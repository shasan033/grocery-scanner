// Import rules for src/. Run with: npm run lint:deps
// The rules say what may import what. The model in architecture/ says what the design is,
// and scripts/drift-check.mjs checks that the two agree.
//
// Layout: four bounded contexts (catalog, capture, inventory, access), each with domain/ and application/
// folders and an index.ts. shared/ holds pure helpers. adapters/ is the only code that touches the browser,
// the network or npm packages. main.ts wires it all together.

const CONTEXTS = ['catalog', 'capture', 'inventory', 'access'];
const ALL_CONTEXTS = `(${CONTEXTS.join('|')})`;
// Node built-ins and npm packages. Contexts and shared/ may use neither.
const PACKAGES = ['npm', 'npm-dev', 'npm-optional', 'npm-peer', 'npm-bundled', 'npm-no-pkg', 'core'];

// A context imports no other context. Cross-context work goes through main.ts.
const isolation = CONTEXTS.map(c => ({
  name: `no-${c}-into-other-contexts`,
  severity: 'error',
  comment: `${c}/ imports nothing from another context. main.ts is the only place where contexts meet.`,
  from: { path: `^src/${c}/` },
  to: { path: `^src/(${CONTEXTS.filter(x => x !== c).join('|')})/` }
}));

// The domain is the innermost layer: it imports nothing of its context's application layer.
const domainIsInnermost = CONTEXTS.map(c => ({
  name: `${c}-domain-imports-no-application`,
  severity: 'error',
  comment: `${c}/domain/ is pure. It imports only from its own domain/ and from shared/.`,
  from: { path: `^src/${c}/domain/` },
  to: { path: `^src/${c}/`, pathNot: `^src/${c}/domain/` }
}));

module.exports = {
  forbidden: [
    ...isolation,
    ...domainIsInnermost,
    {
      name: 'contexts-import-no-adapters-or-main',
      severity: 'error',
      comment: 'Contexts know nothing of the browser or of the wiring. Adapters implement their ports.',
      from: { path: `^src/${ALL_CONTEXTS}/` },
      to: { path: '^src/(adapters/|main\\.ts$)' }
    },
    {
      name: 'contexts-and-shared-use-no-packages',
      severity: 'error',
      comment: 'Contexts and shared/ use no npm packages and no Node built-ins. Only adapters/ may.',
      from: { path: `^src/(${ALL_CONTEXTS}|shared)/` },
      to: { dependencyTypes: PACKAGES }
    },
    {
      name: 'shared-imports-nothing-else',
      severity: 'error',
      comment: 'shared/ is the shared kernel: pure helpers that import nothing outside shared/.',
      from: { path: '^src/shared/' },
      to: { path: '^src/', pathNot: '^src/shared/' }
    },
    {
      name: 'adapters-use-contexts-through-index-only',
      severity: 'error',
      comment: 'Adapters implement ports and call use cases through a context index.ts, never its inner files.',
      from: { path: '^src/adapters/' },
      to: { path: `^src/${ALL_CONTEXTS}/`, pathNot: `^src/${ALL_CONTEXTS}/index\\.ts$` }
    },
    {
      name: 'main-uses-contexts-and-adapters-through-index-only',
      severity: 'error',
      comment: 'main.ts may import a context or the adapters only through its index.ts.',
      from: { path: '^src/main\\.ts$' },
      to: { path: `^src/(${ALL_CONTEXTS}|adapters)/`, pathNot: `^src/(${ALL_CONTEXTS}|adapters)/index\\.ts$` }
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
