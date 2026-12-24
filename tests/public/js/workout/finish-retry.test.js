/** Elveszett válaszú befejezés: az ismétlés megmondja a szervernek, mennyi
    ideje volt az első kísérlet (H4) — de csak UGYANARRA az edzésre, és egy
    régi edzés javításának hibája nem hagyhat maga után ilyen jelet. */

import assert from 'node:assert/strict';
import test from 'node:test';

import { elementFor, installFakeDom } from '../fake-dom.js';

installFakeDom();
globalThis.location ??= { hash: '' };
globalThis.window.scrollTo = () => {};
console.error = () => {};
elementFor('[data-list="history"]').insertBefore = () => {};
elementFor('[data-list="history"] [data-workout-id="5"]').replaceWith = () => {};

let offline = false;
let savedDate = '2020.01.01';
const sent = [];
globalThis.fetch = async (url, init = {}) => {
  if (offline) throw new TypeError('Failed to fetch');
  if (init.method === 'POST' && url === '/api/workouts') sent.push(JSON.parse(init.body));
  return Response.json({ id: 5, name: 'Láb', date: savedDate, exercises: [] });
};

const { hooks } = await import('../../../../public/js/shared/page-hooks.js');
const { clientDate } = await import('../../../../public/js/shared/api.js');
const { bindFinish } = await import('../../../../public/js/workout/finish.js');
const editing = { workoutId: null, planId: null, source: null, programStep: null, date: '' };
const list = elementFor('#proba-lista');
list.append({});
const titleInput = elementFor('#proba-nev');
bindFinish({
  list,
  titleInput,
  titleError: elementFor('#proba-hiba'),
  editing,
  draft: { schedule: () => {} },
  cancelAutosave: async () => {},
  doneSetCount: () => 1,
  readCurrentWorkout: () => [],
  clearEditor: async () => {
    editing.workoutId = null;
  },
  refreshAfterWorkoutChange: async () => {},
  confirmAction: async () => true,
});
const finish = async (name, { net = true } = {}) => {
  offline = !net;
  titleInput.value = name;
  sent.length = 0;
  elementFor('[data-action="finish-workout"]').dispatch('click');
  await new Promise((resolve) => setTimeout(resolve, 20));
  return sent[0]?.retryAge ?? null;
};

test('az elveszett válasz utáni ismétlés viszi az első kísérlet korát, egyszer', async () => {
  assert.equal(await finish('Láb'), null);
  await finish('Láb', { net: false });
  const age = await finish('Láb');
  assert.ok(age !== null && age >= 0 && age < 5, String(age));
  assert.equal(await finish('Láb'), null, 'a siker után nincs jel');
});

test('más edzés befejezése nem számít ismétlésnek', async () => {
  await finish('Láb', { net: false });
  assert.equal(await finish('Mell'), null);
});

test('egy régi edzés javításának hibája nem hagy jelet', async () => {
  editing.workoutId = 9;
  await finish('Láb', { net: false });
  await finish('Láb');
  assert.equal(editing.workoutId, null, 'a javítás sikerült');
  assert.equal(await finish('Láb'), null);
});

test('tegnapi edzés befejezése után a mai terv is betöltődik, maiénál nem', async () => {
  const reloads = [];
  hooks.reloadWorkoutTemplate = async (options) => reloads.push(options.programOnly);
  await finish('Tegnapi');
  savedDate = clientDate();
  await finish('Mai');
  assert.deepEqual(reloads, [false, true]);
});
