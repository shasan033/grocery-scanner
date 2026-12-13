# grocery-scanner

A phone page that scans food barcodes and adds items to a household inventory sheet.
This repo holds code only. It has no data, no web app link and no key. Each phone enters its own link and key once, and keeps them on that phone.

Live page: https://shasan033.github.io/grocery-scanner/

## Layout

Plain ES modules, no build step. `index.html` loads `js/main.js`, which only wires the feature folders together.

- `js/scanner/` reads barcodes from the camera. No network calls.
- `js/products/` looks up products (Open Food Facts) and remembers the answers.
- `js/settings/` owns the saved link and key on this phone, and the settings panel.
- `js/sheet-api/` sends items to the Apps Script API. The only code that talks to the sheet.
- `js/ui/` the Add button, the expiry chooser and the toast. Never imports `sheet-api`.
- `js/lib/` small shared date helpers.

Each feature folder's `index.js` is its only public entry point. Functions return outcome objects such as `{ ok: true }` or `{ ok: false, reason }`.

## Tests

```
node --test
```

Unit tests cover the pure modules. `tests/boundaries.test.js` enforces the import rules: no feature folder imports another, only `main.js` crosses folders, and only `index.js` files are imported from outside. GitHub Actions runs the same command on every push.
