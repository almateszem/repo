/** A részletes check-in szám-mezője: az értelmezhetetlen beírás („82..5") nem
    üres mező — különben a mentés a testsúly nélkül sikerülne. */

import assert from 'node:assert/strict';
import test from 'node:test';

import { installFakeDom } from '../fake-dom.js';

installFakeDom();
const { numberFieldValue } = await import('../../../../public/js/recovery/recovery.js');

test('üres, érvényes és értelmezhetetlen szám-mező', () => {
  assert.equal(numberFieldValue({ value: '', validity: { badInput: false } }), null);
  assert.equal(numberFieldValue({ value: '82.5', validity: { badInput: false } }), 82.5);
  assert.ok(Number.isNaN(numberFieldValue({ value: '', validity: { badInput: true } })));
});
