/**
 * Podium — biztonsági szabályok: rossz napon ne küldjön edzeni a motor
 * ------------------------------------------------------------------------
 * Fájdalom (mellékizmon, közepes erősséggel, tegnapról), alváshiány és hosszú
 * kihagyás. Mindegyiknél a riport ÉS a mai edzés javaslata is számít.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { computeReadiness } from '../../server/recovery.js';
import { planSafetyChecker, sessionAdvice } from '../../server/session-advice.js';
import { shiftDate } from '../../server/dates.js';

const TODAY = '2026.03.15';
const checkin = (changes = {}, ago = 0) => ({
  date: shiftDate(TODAY, -ago),
  sleepHours: 8,
  sleepQuality: 5,
  energy: 5,
  stress: 1,
  mood: 5,
  ...changes,
});
const sets = (count, weight, done = true) =>
  Array.from({ length: count }, () => ({ reps: 5, weight, rpe: 8, type: 'work', done }));
const workout = (ago, ...names) => ({
  date: shiftDate(TODAY, -ago),
  exercises: names.map((name) => ({ name, sets: sets(4, 100) })),
});
const run = (checkins, workouts = []) => computeReadiness({ checkins, workouts, today: TODAY });
const adviceFor = (report, ...names) =>
  sessionAdvice(
    { name: 'Mai', exercises: names.map((name) => ({ name, sets: sets(3, 100, false) })) },
    report,
    [],
  ).items;
const muscle = (report, key) => report.muscles.find((m) => m.key === key);

/* ---- 1. Fájdalom a mellékizmon ---- */

test('fájó vállal a fekvenyomás kimarad, bár a váll csak 15%-ban dolgozik', () => {
  const report = run([checkin({ pain: { shoulders: 10 } })], [workout(4, 'Fekvenyomás')]);
  assert.equal(adviceFor(report, 'Fekvenyomás')[0].action, 'skip');
  assert.equal(report.exercises[0].verdict, 'avoid', 'a kártya és a mai edzés ugyanazt mondja');
  const safety = planSafetyChecker(report, [])([{ name: 'Fekvenyomás' }]);
  assert.equal(safety.blocked.length, 1, 'a terv jelzése is tiltás');
});

/* ---- 2. Közepes fájdalom ---- */

test('a 7 alatti fájdalom fokozatosan rontja az izom készenlétét', () => {
  const chest = [0, 1, 2, 3, 4, 5, 6, 7, 10].map(
    (pain) =>
      muscle(
        run([checkin({ pain: pain ? { chest: pain } : {} })], [workout(9, 'Guggolás')]),
        'chest',
      ).readiness,
  );
  assert.deepEqual(chest, [100, 90, 80, 70, 60, 50, 40, 30, 30]);
});

test('a közepes fájdalom könnyebb súlyt javasol, az enyhe nem', () => {
  const percent = (pain) =>
    adviceFor(run([checkin({ pain: { chest: pain } })]), 'Fekvenyomás')[0]?.percent;
  assert.equal(percent(3), undefined);
  assert.equal(percent(4), 10);
  assert.equal(percent(6), 15);
  const [item] = adviceFor(run([checkin({ pain: { chest: 5 } })]), 'Fekvenyomás');
  assert.match(item.reason, /fájdalm/, 'az ok a fájdalom, nem a „nem állt helyre"');
});

test('a közepes fájdalom a mellékizmon is visszavesz, a kártyán is', () => {
  const report = run([checkin({ pain: { shoulders: 6 } })], [workout(4, 'Fekvenyomás')]);
  const [item] = adviceFor(report, 'Fekvenyomás');
  assert.equal(item?.percent, 15);
  assert.match(item.reason, /Váll/);
  assert.ok(report.exercises[0].readiness <= 40);
});

/* ---- 3. A legutóbbi check-in fájdalma ---- */

test('mai check-in nélkül a legutóbbi (max. 3 napos) fájdalom érvényben marad', () => {
  const logs = [workout(4, 'Felhúzás')];
  for (const ago of [1, 3]) {
    const report = run([checkin({ pain: { lowerBack: 9 } }, ago)], logs);
    assert.ok(report.overall <= 45, `${ago} napja: ${report.overall}`);
    assert.equal(adviceFor(report, 'Felhúzás')[0].action, 'skip');
    assert.match(report.caps[0], new RegExp(`${ago} napja`), 'kimondja, hogy korábbi adat');
  }
  const old = run([checkin({ pain: { lowerBack: 9 } }, 4)], logs);
  assert.deepEqual(old.dayLimits, []);
});

test('a mai check-in felülírja a tegnapi fájdalmat', () => {
  const report = run([checkin(), checkin({ pain: { lowerBack: 9 } }, 1)], [workout(4, 'Felhúzás')]);
  assert.deepEqual(report.dayLimits, []);
  assert.equal(muscle(report, 'lowerBack').pain, null);
});

test('csak a legutóbbi check-in számít, a régebbi fájdalom nem éled újra', () => {
  const report = run([checkin({}, 1), checkin({ pain: { lowerBack: 9 } }, 2)]);
  assert.deepEqual(report.dayLimits, []);
});

/* ---- 4. Alváshiány ---- */

test('6 óra alvás alatt a nap korlátozott, minél kevesebb, annál jobban', () => {
  const overall = (sleepHours) => run([checkin({ sleepHours })], [workout(9, 'Guggolás')]).overall;
  assert.equal(overall(0), 40);
  assert.equal(overall(3), 40);
  assert.equal(overall(4), 55);
  assert.ok(overall(5) <= 70);
  assert.ok(overall(6) > overall(5));
  assert.ok(overall(6) > 80, 'a 6 óra önmagában nem korlát');
});

test('4 óra vagy kevesebb alvás után a mai edzés is könnyebb', () => {
  assert.equal(adviceFor(run([checkin({ sleepHours: 4 })]), 'Guggolás')[0].percent, 10);
  assert.match(adviceFor(run([checkin({ sleepHours: 2 })]), 'Guggolás')[0].reason, /alvás/);
  assert.deepEqual(adviceFor(run([checkin({ sleepHours: 5 })]), 'Guggolás'), []);
});

/* ---- 5. Hosszú kihagyás ---- */

const afterBreak = (days) =>
  run([checkin()], [workout(days + 3, 'Guggolás'), workout(days, 'Guggolás')]);

test('3 hétnél hosszabb kihagyás után könnyebb visszatérést javasol', () => {
  const percent = (days) => adviceFor(afterBreak(days), 'Guggolás')[0]?.percent;
  assert.equal(percent(21), undefined, 'három hétig a kihagyás nem számít');
  assert.equal(percent(22), 10);
  assert.equal(percent(55), 10);
  assert.equal(percent(56), 20);
  assert.equal(percent(400), 20);
  assert.match(adviceFor(afterBreak(27), 'Guggolás')[0].reason, /27 nap/);
});

test('a gyakorlat-kártya sem ajánl teljes súlyt kihagyás után', () => {
  const [squat] = afterBreak(27).exercises;
  assert.equal(squat.verdict, 'reduce');
  assert.match(squat.text, /kihagyás/);
});

test('kihagyásnak csak a korábban edzett izom számít', () => {
  assert.deepEqual(adviceFor(run([checkin()]), 'Guggolás'), [], 'új fiók');
  assert.deepEqual(adviceFor(afterBreak(40), 'Fekvenyomás'), [], 'sosem edzett izom');
  // Más gyakorlattal közben dolgozott az izom: nincs kihagyás
  const report = run([checkin()], [workout(40, 'Guggolás'), workout(5, 'Lábtolás')]);
  assert.deepEqual(adviceFor(report, 'Guggolás'), []);
});
