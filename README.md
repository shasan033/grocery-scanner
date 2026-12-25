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
- `src/add/` the add flow (`AddFlow`) and its `Cooldown`. Decides what happens on Add, the date choice and the save. Publishes data-only events; no page text, no network code.
- `src/shared/` the event and command types between the add flow and the page. Types only.
- `src/ui/` the Add button, the expiry chooser, hint, notices and toast. Each draws itself from the add flow's events and sends actions back. Never imports `sheet-api`.
- `src/lib/` shared helpers (dates, DOM lookup).
- `server/Api.gs` the Apps Script API that writes to the sheet. Pasted into the script by hand and redeployed by hand; it is not built or deployed by CI. Tested in `tests/server.test.ts` against the page's own request bodies.

Each feature folder's `index.ts` is its only public entry point. Results are discriminated unions such as `{ ok: true }` or `{ ok: false, reason }`.

## Scripts

```
npm ci
npm run typecheck           # tsc --noEmit
npm test                    # bundles tests/*.test.ts with esbuild, runs node --test
npm run lint:deps           # import rules in .dependency-cruiser.cjs
npm run build               # dist/: the scanner
npm run verify              # all of the above
```

## Workflow

Work on a branch and open a pull request. The `ci / verify` check runs typecheck, tests and build. Pages deploys from `main` only, and publishes the `dist/` that `verify` built and tested.
