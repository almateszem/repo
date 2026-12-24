/** A „82,5" nem magyar nyelvű böngészőben 825 lett: ott a szám-mező a vesszőt
    eldobja, a számjegyeket megtartja. A vessző helyére ezért pont kerül. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { replaceDecimalComma } from '../../../../public/js/shared/decimal-comma.js';

function type(data, target) {
  const inserted = [];
  let prevented = false;
  replaceDecimalComma({ data, target, preventDefault: () => (prevented = true) }, (text) =>
    inserted.push(text),
  );
  return { inserted, prevented };
}

test('szám-mezőben a vessző helyett pont kerül be', () => {
  assert.deepEqual(type(',', { type: 'number' }), { inserted: ['.'], prevented: true });
});

test('szöveges mezőben a vessző vessző marad, a számjegyhez nem nyúl', () => {
  assert.deepEqual(type(',', { type: 'text' }), { inserted: [], prevented: false });
  assert.deepEqual(type('8', { type: 'number' }), { inserted: [], prevented: false });
});
