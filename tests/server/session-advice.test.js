/**
 * Podium — a mai edzés-javaslat és a napi korlátok
 * ------------------------------------------------------------------------
 * A Regeneráció oldal rossz közérzetnél, kimerültség + stressznél és erős
 * fájdalomnál korlátozza a készenlétet. A mai naplóra adott javaslatnak
 * ugyanezt kell mondania akkor is, ha az izmok pihentek.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { computeReadiness } from '../../server/recovery.js';
import { applyAdvice, sessionAdvice } from '../../server/session-advice.js';

const TODAY = '2026.03.15';
const GOOD = { date: TODAY, sleepHours: 8, sleepQuality: 5, energy: 5, stress: 1, mood: 5 };

const report = (checkin = {}) =>
  computeReadiness({ checkins: [{ ...GOOD, ...checkin }], today: TODAY });
const set = (weight, done = false) => ({ reps: '5', weight, rpe: '8', type: 'work', done });
const log = (sets, name = 'Fekvenyomás') => ({ name: 'Mai edzés', exercises: [{ name, sets }] });
const adviceOn = (checkin, sets = [set('100')], name = undefined) =>
  sessionAdvice(log(sets, name), report(checkin), []);

test('jó napon, pihent izomra nincs javaslat', () => {
  assert.deepEqual(adviceOn({}).items, []);
});

test('nagyon rossz közérzetnél pihent izomra is 10% levételt javasol', () => {
  const [item] = adviceOn({ mood: 1 }).items;
  assert.equal(item?.action, 'reduce');
  assert.equal(item.percent, 10);
  assert.match(item.reason, /közérzet/);
  assert.match(item.detail, /100 kg → 90 kg/);
});

test('alacsony energia és magas stressz együtt is javaslatot ad', () => {
  const [item] = adviceOn({ energy: 2, stress: 4 }).items;
  assert.equal(item?.percent, 10);
  assert.match(item.reason, /energia.*stressz/i);
});

test('az alacsony energia önmagában nem korlát', () => {
  assert.deepEqual(adviceOn({ energy: 2 }).items, []);
});

test('erős fájdalomnál a nem érintett gyakorlat is könnyebb lesz', () => {
  const [item] = adviceOn({ pain: { calves: 8 } }).items;
  assert.equal(item?.action, 'reduce');
  assert.match(item.reason, /fájdalm/);
});

test('a fájdalmas izom gyakorlata a korlátos napon is kimarad', () => {
  const [item] = adviceOn({ mood: 1, pain: { chest: 8 } }).items;
  assert.equal(item.action, 'skip');
});

test('a korlát alatti, még rosszabb napon is jön javaslat', () => {
  const bad = { mood: 1, energy: 1, stress: 5, sleepHours: 4, sleepQuality: 1 };
  const result = report(bad);
  assert.ok(result.overall < 40, 'a készenlét eleve a korlát alatt van');
  assert.deepEqual(result.caps, [], 'a sapkának nincs mit levágnia');
  assert.equal(adviceOn(bad).items[0]?.percent, 10);
});

test('a nagyon fáradt izom 15%-a megmarad, a korlát nem adódik hozzá', () => {
  const [item] = adviceOn({ mood: 1, soreness: { chest: 10 } }).items;
  assert.equal(item.percent, 15);
  assert.match(item.reason, /nem állt helyre/);
});

test('elfogadáskor a kész szett súlya marad, a hátralévőé csökken', () => {
  const template = log([set('100', true), set('100')]);
  const { items } = sessionAdvice(template, report({ mood: 1 }), []);
  const [exercise] = applyAdvice(template.exercises, items);
  assert.deepEqual(
    exercise.sets.map((s) => s.weight),
    ['100', '90'],
  );
});

test('súly nélküli gyakorlatra a korlát sem ad javaslatot', () => {
  assert.deepEqual(adviceOn({ mood: 1 }, [set('')], 'Húzódzkodás').items, []);
});

/* ---- Egy nap egy gyakorlat súlya csak egyszer csökken ---- */

test('a ma már csökkentett gyakorlatra nincs újabb levétel, a többire igen', () => {
  const template = {
    name: 'Mai edzés',
    exercises: [
      { name: 'Fekvenyomás', sets: [set('90')] },
      { name: 'Guggolás', sets: [set('120')] },
    ],
  };
  const { items } = sessionAdvice(template, report({ mood: 1 }), [], ['Fekvenyomás']);
  assert.deepEqual(
    items.map((item) => item.name),
    ['Guggolás'],
  );
});

test('a csökkentett gyakorlatot az új fájdalom továbbra is kihagyatja', () => {
  const template = log([set('90')]);
  const { items } = sessionAdvice(template, report({ pain: { chest: 8 } }), [], ['Fekvenyomás']);
  assert.equal(items[0]?.action, 'skip');
});
