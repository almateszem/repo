/**
 * Podium — a súlycsökkentés naponta egyszer (HTTP)
 * ------------------------------------------------------------------------
 * Az elfogadott javaslat után az újramentett check-in korábban a már
 * csökkentett súlyokra kínált újabb levételt: 100 → 90 → 80 kg.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer, cookieFrom } from './test-harness.js';

const { request } = await startServer({ label: 'session-advice-once' });

const BAD_DAY = { sleepHours: 8, sleepQuality: 4, energy: 2, stress: 5 };
const bench = (weight) => ({
  name: 'Fekvenyomás',
  sets: [{ reps: '5', weight, rpe: '8', type: 'work', done: false }],
});

let seq = 0;
/** Friss fiók rossz napi check-innel és egy 100 kg-os piszkozattal. */
async function setup() {
  seq += 1;
  const reg = await request('POST', '/api/auth/register', {
    body: { username: `egyszer${seq}`, displayName: `Teszt ${seq}`, password: 'jelszo123' },
  });
  const cookie = cookieFrom(reg);
  const api = {
    checkin: () => request('PUT', '/api/checkin', { cookie, body: BAD_DAY }),
    draft: (exercises) =>
      request('PUT', '/api/workout-draft', { cookie, body: { name: 'Mellnap', exercises } }),
    advice: async () => (await request('GET', '/api/readiness/advice', { cookie })).json,
    apply: (token) => request('POST', '/api/readiness/advice/apply', { cookie, body: { token } }),
    clear: () => request('DELETE', '/api/workout-draft', { cookie }),
  };
  await api.checkin();
  await api.draft([bench('100')]);
  return api;
}

test('elfogadás, automatikus mentés és új check-in után sincs második levétel', async () => {
  const api = await setup();
  const { items, token } = await api.advice();
  assert.equal(items.length, 1);
  const { json } = await api.apply(token);
  const reduced = json.template.exercises;
  assert.equal(reduced[0].sets[0].weight, '90');

  await api.draft(reduced); // a felület automatikus mentése
  await api.checkin();
  assert.deepEqual((await api.advice()).items, []);
});

test('a régi javaslat második elfogadása 409, a súly nem változik', async () => {
  const api = await setup();
  const { token } = await api.advice();
  await api.apply(token);
  const again = await api.apply(token);
  assert.equal(again.status, 409);
  assert.equal(again.json.template.exercises[0].sets[0].weight, '90');
});

test('az elfogadás után felvett gyakorlatra jön javaslat, és az első jelölése is megmarad', async () => {
  const api = await setup();
  const first = await api.apply((await api.advice()).token);
  const squat = { ...bench('120'), name: 'Guggolás' };
  await api.draft([...first.json.template.exercises, squat]);

  const second = await api.advice();
  assert.deepEqual(
    second.items.map((item) => item.name),
    ['Guggolás'],
  );
  await api.apply(second.token);
  assert.deepEqual((await api.advice()).items, []);
});

test('új edzésnél (törölt piszkozat) újra jön javaslat', async () => {
  const api = await setup();
  await api.apply((await api.advice()).token);
  await api.clear();
  await api.draft([bench('100')]);
  assert.equal((await api.advice()).items.length, 1);
});
