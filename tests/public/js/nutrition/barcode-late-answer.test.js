/** Lassú vonalkód-válasz: ha a felhasználó közben másik oldalra ment, vagy
    kézzel nyitotta meg a saját étel űrlapját, a késő találat nem nyithat
    ablakot, és nem törölheti a már beírt adatot (H13). */

import assert from 'node:assert/strict';
import test from 'node:test';

import { elementFor, installFakeDom } from '../fake-dom.js';

installFakeDom();
globalThis.location = { hash: '#nutrition' };
let release;
globalThis.fetch = async (url) => {
  if (!url.includes('barcode')) return Response.json([]);
  await new Promise((resolve) => (release = resolve));
  return Response.json({ source: 'openfoodfacts', product: { name: 'Késő joghurt' } });
};

const { setupCustomFood } = await import('../../../../public/js/nutrition/custom-food.js');
const { scanAndOpen } = await setupCustomFood({ scanner: { scan: async () => '5901234123457' } });
const name = elementFor('#cf-name');
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

const scanWhile = async (between) => {
  name.value = '';
  globalThis.location.hash = '#nutrition';
  const done = scanAndOpen();
  await settle();
  between();
  release();
  await done;
  return name.value;
};

test('helyben maradva a találat kitölti az űrlapot', async () => {
  assert.equal(await scanWhile(() => {}), 'Késő joghurt');
});

test('elnavigálás után a késő találat nem nyit ablakot', async () => {
  assert.equal(await scanWhile(() => (globalThis.location.hash = '#home')), '');
});

test('a közben kézzel megnyitott űrlap tartalma megmarad', async () => {
  const value = await scanWhile(() => {
    elementFor('[data-action="add-custom-food"]').dispatch('click');
    name.value = 'Kézzel írt';
  });
  assert.equal(value, 'Kézzel írt');
});
