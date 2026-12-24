/** A −/+ gomb a beírt századokat nem kerekíti el: 61,25 kg + 2,5 = 63,75 kg,
    1,5 liter + 0,25 = 1,75 liter (H16). */

import assert from 'node:assert/strict';
import test from 'node:test';

import { elementFor, installFakeDom } from '../fake-dom.js';

installFakeDom();
globalThis.Event ??= class {};
const { handleStepClick } = await import('../../../../public/js/shared/stepper.js');

const step = (value, size, dir = '1') => {
  const input = elementFor('.wk-num-input');
  Object.assign(input, { value, step: size, min: '0', max: '999', dispatchEvent() {} });
  const button = { dataset: { dir }, parentElement: { querySelector: () => input } };
  handleStepClick({ target: { closest: () => button } });
  return input.value;
};

test('a léptetés megtartja a századokat', () => {
  assert.equal(step('61.25', '2.5'), '63.75');
  assert.equal(step('1.5', '0.25'), '1.75');
  assert.equal(step('82.3', '0.1'), '82.4');
  assert.equal(step('1', '2.5', '-1'), '0');
});
