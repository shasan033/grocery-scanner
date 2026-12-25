import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBarcodeDetector } from '../src/scanner/detector.js';

// Retail barcodes and GS1 DataMatrix codes (which carry the expiry date) must both be asked for.
test('the barcode detector is asked for DataMatrix as well as retail barcodes', () => {
  let asked: string[] = [];
  const g = globalThis as unknown as { window?: unknown };
  g.window = {
    BarcodeDetector: class {
      constructor(options: { formats: string[] }) { asked = options.formats; }
      async detect() { return []; }
    }
  };
  try {
    assert.ok(createBarcodeDetector());
  } finally {
    delete g.window;
  }
  assert.ok(asked.includes('data_matrix'));
  assert.ok(asked.includes('ean_13'));
});
