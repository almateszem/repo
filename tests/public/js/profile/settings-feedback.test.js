/** A Beállítások visszajelzései: sikertelen exportnál nincs siker-üzenet
    (H17), a nem mentésének szövege nem olvasható „nincs mentve"-ként (H18),
    a név mentése után a profiloldal is az új nevet mutatja (H20). */

import assert from 'node:assert/strict';
import test from 'node:test';

import { elementFor, installFakeDom } from '../fake-dom.js';

installFakeDom();
globalThis.Option = class {};
console.error = () => {};
const created = [];
const realCreate = globalThis.document.createElement;
globalThis.document.createElement = (tag) => {
  const el = realCreate(tag);
  created.push(el);
  return el;
};
const texts = () => created.map((el) => el.textContent).filter(Boolean);

globalThis.fetch = async (url) => {
  if (url === '/api/export') {
    return Response.json({ error: 'A szerver most nem érhető el.' }, { status: 503 });
  }
  if (url === '/api/goals') return Response.json([]);
  return Response.json({ id: 1, name: 'Teszt', username: 'teszt', sex: 'female' });
};

const { hooks } = await import('../../../../public/js/shared/page-hooks.js');
const { setupSettingsModal } = await import('../../../../public/js/profile/settings.js');
await setupSettingsModal();
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

test('sikertelen export: hibaüzenet, nem „exportálva"', async () => {
  created.length = 0;
  elementFor('[data-action="export-data"]').dispatch('click');
  await settle();
  assert.ok(!texts().some((text) => /exportálva/.test(text)), texts().join(' | '));
  assert.ok(
    texts().some((text) => /nem/.test(text)),
    texts().join(' | '),
  );
});

test('a nem mentésének üzenete egyértelmű', async () => {
  created.length = 0;
  elementFor('#st-sex').dispatch('change');
  await settle();
  assert.ok(texts().includes('A nemed elmentve'), texts().join(' | '));
});

test('a név mentése után a profiloldal is frissül', async () => {
  let refreshed = 0;
  hooks.refreshProfile = async () => {
    refreshed += 1;
  };
  elementFor('#st-display-name').value = 'Új Név';
  elementFor('#st-display-name').dispatch('change');
  await settle();
  assert.equal(refreshed, 1);
});
