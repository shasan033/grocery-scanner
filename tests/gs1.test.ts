import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCode } from '../src/capture/domain/gs1.js';
import { pickTarget } from '../src/capture/domain/target.js';

test('plain EAN-13 is returned as is, with no expiry', () => {
  assert.deepEqual(parseCode('5012345678905'), { gtin: '5012345678905', expiry: '' });
});

test('EAN-8 and UPC-A digits pass through', () => {
  assert.deepEqual(parseCode('96385074'), { gtin: '96385074', expiry: '' });
  assert.deepEqual(parseCode('036000291452'), { gtin: '036000291452', expiry: '' });
});

test('GS1 AI 01 with AI 17 gives the EAN and the expiry', () => {
  assert.deepEqual(parseCode('0105012345678905172703121038ABC'), { gtin: '5012345678905', expiry: '2027-03-12' });
});

test('AI 01 without AI 17 gives the EAN and no expiry', () => {
  assert.deepEqual(parseCode('0105012345678905'), { gtin: '5012345678905', expiry: '' });
});

test('DD 00 means the last day of the month', () => {
  assert.deepEqual(parseCode('010501234567890517200200'), { gtin: '5012345678905', expiry: '2020-02-29' });
});

test('an invalid month gives no expiry', () => {
  assert.deepEqual(parseCode('010501234567890517131300'), { gtin: '5012345678905', expiry: '' });
});

test('the ]d2 symbology prefix is removed', () => {
  assert.deepEqual(parseCode(']d20105012345678905'), { gtin: '5012345678905', expiry: '' });
});

test('a group separator before AI 17 is accepted', () => {
  assert.deepEqual(parseCode('0105012345678905\x1D17270312'), { gtin: '5012345678905', expiry: '2027-03-12' });
});

test('pickTarget chooses the barcode nearest the centre', () => {
  const found = [
    { rawValue: '0105012345678905', boundingBox: { x: 0, y: 0, width: 10, height: 10 } },
    { rawValue: '4006381333931', boundingBox: { x: 305, y: 225, width: 20, height: 20 } }
  ];
  assert.deepEqual(pickTarget(found, 640, 480), { code: '4006381333931', expiry: '' });
});

test('pickTarget returns null when nothing is found', () => {
  assert.equal(pickTarget([], 640, 480), null);
});
