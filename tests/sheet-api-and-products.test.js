import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBody, parseReply } from '../js/sheet-api/payload.js';
import { parseProduct } from '../js/products/parse.js';

test('a connection check body has no item', () => {
  assert.equal(buildBody('k', undefined), '{"v":1,"key":"k"}');
});

test('an add body carries the item', () => {
  assert.equal(buildBody('k', { name: 'x' }), '{"v":1,"key":"k","item":{"name":"x"}}');
});

test('parseReply reads objects and rejects anything else', () => {
  assert.deepEqual(parseReply('{"ok":true}'), { ok: true });
  assert.equal(parseReply('<html>not json</html>'), null);
  assert.equal(parseReply('null'), null);
  assert.equal(parseReply('"text"'), null);
});

test('parseProduct maps Open Food Facts nutriments per 100 g', () => {
  const p = parseProduct({
    product_name: 'Oat drink', brands: 'Acme',
    nutriments: {
      'energy-kcal_100g': 120.456, fat_100g: 2, 'saturated-fat_100g': 0.5, carbohydrates_100g: 20,
      sugars_100g: 3, fiber_100g: null, proteins_100g: '4', salt_100g: 0.1
    }
  }, '5012345678905');
  assert.deepEqual(p, {
    code: '5012345678905', name: 'Oat drink', brand: 'Acme',
    nutrition: { kcal: 120.5, fat: 2, satFat: 0.5, carbs: 20, sugars: 3, fiber: null, protein: 4, salt: 0.1 }
  });
});

test('parseProduct falls back to kJ and to the barcode as the name', () => {
  const p = parseProduct({ nutriments: { energy_100g: 418.4 } }, '4006381333931');
  assert.equal(p.name, '4006381333931');
  assert.equal(p.brand, '');
  assert.equal(p.nutrition.kcal, 100);
});
