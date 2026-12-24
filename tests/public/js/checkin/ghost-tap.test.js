/** A check-in lépésváltása után a dupla koppintás második fele nem válaszol
    a következő kérdésre: az izomláz „nincs"-e a fájdalomra is „nincs" lett. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { installFakeDom } from '../fake-dom.js';

installFakeDom();
const { isGhostTap } = await import('../../../../public/js/checkin/session.js');

test('közvetlenül a lépésváltás utáni koppintás nem számít', () => {
  assert.equal(isGhostTap({ detail: 1 }, 1000, 1120), true);
  assert.equal(isGhostTap({ detail: 2 }, 1000, 1300), true);
});

test('a szándékos koppintás és a billentyűzet igen', () => {
  assert.equal(isGhostTap({ detail: 1 }, 1000, 1400), false);
  assert.equal(isGhostTap({ detail: 0 }, 1000, 1010), false);
  assert.equal(isGhostTap({ detail: 1 }, -Infinity, 5), false, 'az első lépés azonnal kattintható');
});
