/** Az edzésnapló hálózati hibánál és éjfélkor:
    - a sikeres mentés/törlés UTÁNI frissítés hibája nem látszhat a mentés
      hibájának (H23) — a felhasználó újra befejezné a már mentett edzést,
    - a „Korábbi edzések" gombjai szólnak, ha a lista nem kérhető le (H22),
    - az éjfél utáni első pipa nem indítja újra az edzés óráját (H24). */

import assert from 'node:assert/strict';
import test from 'node:test';

import { elementFor, installFakeDom } from '../fake-dom.js';

installFakeDom();
globalThis.location ??= { hash: '' };
console.error = () => {};
const created = [];
const realCreate = globalThis.document.createElement;
globalThis.document.createElement = (tag) => {
  const el = realCreate(tag);
  created.push(el);
  return el;
};
const texts = () => created.map((el) => el.textContent).filter(Boolean);

const saved = { id: 5, name: 'Láb', date: '2026.12.24', exercises: [] };
let listFails = false;
globalThis.fetch = async (url, init = {}) => {
  if (String(url).startsWith('/api/workouts') && !(init.method && init.method !== 'GET')) {
    if (listFails) throw new TypeError('Failed to fetch');
    return Response.json([saved]);
  }
  return Response.json(saved);
};

const { hooks } = await import('../../../../public/js/shared/page-hooks.js');
const { prefs } = await import('../../../../public/js/shared/prefs.js');
const { bindFinish } = await import('../../../../public/js/workout/finish.js');
const { bindHistoryActions } = await import('../../../../public/js/workout/history.js');
const { WORKOUT_START_KEY, markWorkoutStarted } =
  await import('../../../../public/js/workout/summary-data.js');

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
const failing = async () => {
  throw new Error('Nincs kapcsolat a szerverrel — próbáld újra.');
};
const editing = { workoutId: null, planId: null, source: null, programStep: null, date: '' };
const list = elementFor('#proba-lista');
list.append(realCreate('div'));
const titleInput = elementFor('#proba-nev');
titleInput.value = 'Láb';
let rescheduled = 0;
elementFor('[data-list="history"]').insertBefore = () => {};

bindFinish({
  list,
  titleInput,
  titleError: elementFor('#proba-hiba'),
  editing,
  draft: { schedule: () => (rescheduled += 1) },
  cancelAutosave: async () => {},
  doneSetCount: () => 1,
  readCurrentWorkout: () => [],
  clearEditor: async () => {},
  refreshAfterWorkoutChange: failing,
  confirmAction: async () => true,
});
bindHistoryActions({
  editing,
  reopenWorkout: async () => {},
  setUndo: () => {},
  syncEditingState: () => {},
  autosave: () => {},
  refreshAfterWorkoutChange: failing,
  confirmAction: async () => true,
});

test('sikeres befejezés után a frissítés hibája nem mentési hiba', async () => {
  created.length = 0;
  hooks.reloadWorkoutTemplate = failing;
  elementFor('[data-action="finish-workout"]').dispatch('click');
  await settle();
  assert.ok(texts().includes('Edzés befejezve és naplózva'), texts().join(' | '));
  assert.ok(!texts().some((text) => /Nincs kapcsolat/.test(text)), texts().join(' | '));
  assert.equal(rescheduled, 0, 'a lezárt edzés nem indít új piszkozat-mentést');
  assert.equal(prefs.get('workoutFinishLost', false), false);
});

const clickHistory = async (action) => {
  created.length = 0;
  const row = { dataset: { workoutId: '5' }, remove() {} };
  const button = { dataset: { action }, closest: () => row };
  elementFor('[data-list="history"]').dispatch('click', { target: { closest: () => button } });
  await settle();
};

test('sikeres törlés után a frissítés hibája nem törlési hiba', async () => {
  await clickHistory('delete-workout');
  assert.ok(texts().includes('Edzés törölve'), texts().join(' | '));
});

test('a Javítás és a törlés gomb szól, ha a lista nem kérhető le', async () => {
  listFails = true;
  for (const action of ['reopen-workout', 'delete-workout']) {
    await clickHistory(action);
    assert.ok(
      texts().some((text) => /Nincs kapcsolat/.test(text)),
      `${action}: ${texts().join(' | ')}`,
    );
  }
});

test('az éjfélen átnyúló edzés órája nem indul újra, az elfelejtetté igen', () => {
  const hour = 3_600_000;
  const started = Date.now() - hour;
  prefs.set(WORKOUT_START_KEY, { day: 'tegnap', ts: started });
  markWorkoutStarted();
  assert.equal(prefs.get(WORKOUT_START_KEY, null).ts, started);
  prefs.set(WORKOUT_START_KEY, { day: 'tegnap', ts: Date.now() - 20 * hour });
  markWorkoutStarted();
  assert.ok(Date.now() - prefs.get(WORKOUT_START_KEY, null).ts < 5000);
});
