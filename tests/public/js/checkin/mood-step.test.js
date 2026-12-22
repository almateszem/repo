/**
 * Podium — a közérzet-lépés a check-in varázslóban
 * ------------------------------------------------------------------------
 * A közérzet 1-es értéke („beteg vagyok") az egész napot korlátozza, de
 * korábban csak a részletes űrlap kérdezte.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { installFakeDom } from '../fake-dom.js';

installFakeDom();
const { CI_SCALE_STEPS, ci, ciStepOrder } =
  await import('../../../../public/js/checkin/session.js');
const { DAILY_SCALES } = await import('../../../../public/js/shared/readiness.js');

test('a varázsló a stressz után megkérdezi a közérzetet', () => {
  const order = ciStepOrder();
  assert.equal(order[order.indexOf('stress') + 1], 'mood');
  assert.equal(ci.answers.mood, null, 'válasz, nem hordozott érték');
});

test('minden skála-lépésnek van kérdése és két végpontja', () => {
  for (const field of Object.values(CI_SCALE_STEPS)) {
    const scale = DAILY_SCALES.find(([name]) => name === field);
    assert.ok(scale?.[3], `${field}: hiányzó kérdés`);
    assert.equal(scale[2].length, 2);
  }
});
