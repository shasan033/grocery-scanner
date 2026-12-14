# grocery-scanner

A phone page that scans food barcodes and adds items to a household inventory sheet.
This repo holds code only. It has no data, no web app link and no key. Each phone enters its own link and key once, and keeps them on that phone.

Live page: https://shasan033.github.io/grocery-scanner/

## Layout

TypeScript with esbuild. No framework. The code is organised as four bounded contexts, with a pure domain and an application layer in each. `src/main.ts` is the composition root: it builds the adapters and hands them to the contexts.

- `src/catalog/` turns a barcode into a product (Open Food Facts). `ProductCatalog` caches answers and retries failed lookups. Domain: `Product`, `Nutrition`.
- `src/capture/` reads barcodes from the camera and picks the target. Domain: GS1 parsing, target choice, `TargetTracker`. Application: `ScanSession`.
- `src/inventory/` adds an item to the sheet and checks the connection. Domain: `ItemDraft`, the sheet row, expiry options. Application: `Inventory`.
- `src/access/` the saved link and key, and their validation. Application: `ConnectionSettings`.
- `src/shared/` pure date helpers. Imports nothing else.
- `src/adapters/` the only code that touches the browser, the network or the page: camera, barcode detector, canvas, timers, `fetch`, localStorage, and the DOM widgets. Each adapter implements a port declared by a context.

Each context has `domain/` (pure), `application/` (use cases and ports) and an `index.ts`, its only public entry point. Contexts never import each other. Results are discriminated unions such as `{ ok: true }` or `{ ok: false, reason }`.

## Scripts

```
npm ci
npm run typecheck           # tsc --noEmit
npm test                    # bundles tests/*.test.ts with esbuild, runs node --test
npm run lint:deps           # import rules in .dependency-cruiser.cjs
npm run architecture:validate  # likec4 validate architecture/
npm run drift               # model in architecture/ must match the real imports
npm run build               # dist/: the scanner, the architecture site, and a 404 fallback
npm run verify              # all of the above
```

## Architecture

`architecture/` holds the architecture as LikeC4 models: the context, the containers, and the components of the scanner page. `npm run drift` fails when the model and the imports disagree:

- a relation in the model that the code doesn't have,
- an import between folders that the model doesn't show.

Pages serves the interactive site at `/grocery-scanner/architecture/`.

The import rules live in `.dependency-cruiser.cjs`: contexts stay isolated, the domain is innermost, packages and browser code stay in adapters, and `main.ts` and the adapters use contexts only through their `index.ts`. `tests/globals.test.ts` covers what dependency-cruiser can't see: browser globals and timers in the pure layers.

## Workflow

Work on a branch and open a pull request. The `ci / verify` check runs typecheck, tests and build. Pages deploys from `main` only, after `verify` passes.
