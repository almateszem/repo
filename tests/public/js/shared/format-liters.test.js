/** A víz 250 ml-es lépései pontosan látszanak: a 0,25 liter nem „0,3" (H14). */

import assert from 'node:assert/strict';
import test from 'node:test';

import { installFakeDom } from '../fake-dom.js';

installFakeDom();
const { formatLiters } = await import('../../../../public/js/shared/format.js');

test('a liter két tizedesig pontos, vesszővel', () => {
  assert.deepEqual([0, 0.25, 1.5, 1.75, 3].map(formatLiters), ['0', '0,25', '1,5', '1,75', '3']);
});
