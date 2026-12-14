# grocery-scanner

A phone page that scans food barcodes and adds items to a household inventory sheet.
This repo holds code only. It has no data, no web app link and no key. Each phone enters its own link and key once, and keeps them on that phone.

Live page: https://shasan033.github.io/grocery-scanner/

## Layout

TypeScript with esbuild. No framework. `src/main.ts` is the composition root: it creates the real dependencies and passes them into classes.

- `src/scanner/` the `Scanner` class reads barcodes from the camera. `TargetTracker` (pure) decides which barcode is the target. No network calls.
- `src/products/` `ProductLookup` looks up products (Open Food Facts) and remembers the answers. The source and the retry timer are injected.
- `src/settings/` `ConnectionSettings` and `SettingsPanel`. `LocalStorageStore` is the only code that touches localStorage.
- `src/sheet-api/` `SheetApi` sends items to the Apps Script API. The network is an injected `Transport`. The only code that talks to the sheet.
- `src/ui/` the Add button, the expiry chooser and the toast. Never imports `sheet-api`.
- `src/lib/` shared helpers (dates, DOM lookup).

Each feature folder's `index.ts` is its only public entry point. Results are discriminated unions such as `{ ok: true }` or `{ ok: false, reason }`.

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

`architecture/` holds the architecture as LikeC4 models: the context, the containers, and the components of the scanner page. The planned adapters layer is marked `componentPlanned`. `npm run drift` fails when the model and the imports disagree:

- a relation in the model that the code doesn't have (planned elements excepted),
- an import between folders that the model doesn't show,
- a planned element that now exists in `src/` but is still marked planned.

Pages serves the interactive site at `/grocery-scanner/architecture/`.

The import rules live in `.dependency-cruiser.cjs`. They are generated from the list of feature folders. `tests/globals.test.ts` covers what dependency-cruiser can't see: browser globals such as `localStorage` and `fetch`.

## Workflow

Work on a branch and open a pull request. The `ci / verify` check runs typecheck, tests and build. Pages deploys from `main` only, after `verify` passes.
