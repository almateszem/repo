/** Visszatéréskor az el nem küldött változás magától újra elindul (H3):
    a lapelrejtéskori mentés net nélkül elveszik, és időzítő sincs már. */

import assert from 'node:assert/strict';
import test from 'node:test';

import { installFakeDom } from '../fake-dom.js';

installFakeDom();
const listeners = [];
globalThis.document.addEventListener = (type, fn) => {
  if (type === 'visibilitychange') listeners.push(fn);
};
let offline = true;
let saves = 0;
globalThis.fetch = async () => {
  if (offline) throw new TypeError('Failed to fetch');
  saves += 1;
  return Response.json({});
};
const { createDraftAutosave } = await import('../../../../public/js/workout/autosave.js');

test('a net nélkül elrejtett lap visszatérve elmenti a változást', async () => {
  const autosave = createDraftAutosave({ buildBody: () => ({ name: 'Láb', exercises: [] }) });
  const show = (state) => {
    globalThis.document.visibilityState = state;
    listeners.forEach((fn) => fn());
  };
  autosave.schedule();
  show('hidden');
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(autosave.isSynced(), false);
  offline = false;
  show('visible');
  await new Promise((resolve) => setTimeout(resolve, 700));
  assert.equal(saves, 1);
  assert.equal(autosave.isSynced(), true);
});
