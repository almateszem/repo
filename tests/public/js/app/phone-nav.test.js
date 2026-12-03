import test from 'node:test';
import assert from 'node:assert/strict';

import { installFakeDom } from '../fake-dom.js';

installFakeDom();
const { prefs } = await import('../../../../public/js/shared/prefs.js');
const { getPhoneNav, setPhoneNav } = await import('../../../../public/js/app/phone-nav.js');

test('a telefonos navigáció alapból navsáv, ismeretlen mentett értéknél is', () => {
  assert.equal(getPhoneNav(), 'bar');
  prefs.set('phoneNav', 'valami');
  assert.equal(getPhoneNav(), 'bar');
});

test('a választás mentődik és azonnal látszik', () => {
  setPhoneNav('ring');
  assert.equal(prefs.get('phoneNav'), 'ring');
  assert.equal(globalThis.document.body.dataset.phoneNav, 'ring');
});
