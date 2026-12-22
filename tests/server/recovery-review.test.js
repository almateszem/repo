/**
 * Podium — a motor átnézésén talált hibák őrzői
 * ------------------------------------------------------------------------
 * Olyan esetek, ahol két jelzés EGYÜTT adott rossz tanácsot, vagy ahol a
 * hiányzó adat valódi állapotnak látszott.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { computeReadiness } from '../../server/recovery.js';
import { collectPairs } from '../../server/recovery-backtest.js';
import { planSafetyChecker, sessionAdvice } from '../../server/session-advice.js';
import { engineBaseLoad } from '../../server/data/bodyweight-load.js';
import { resolveExerciseLoad } from '../../server/muscles.js';
import { shiftDate } from '../../server/dates.js';

const TODAY = '2026.03.15';
const day = (ago) => shiftDate(TODAY, -ago);
const checkin = (changes = {}) => ({
  date: TODAY,
  sleepHours: 8,
  sleepQuality: 4,
  energy: 4,
  stress: 2,
  mood: 4,
  ...changes,
});
const NOTHING = { sleepHours: null, sleepQuality: null, energy: null, stress: null, mood: null };
const workout = (ago, name, count, reps, weight, rpe = 8) => ({
  date: day(ago),
  exercises: [
    {
      name,
      sets: Array.from({ length: count }, () => ({ reps, weight, rpe, type: 'work', done: true })),
    },
  ],
});
const run = (today, workouts = [], extra = {}) =>
  computeReadiness({
    checkins: today ? [today] : [],
    workouts,
    weightLog: [{ kg: 80, date: day(30) }],
    today: TODAY,
    ...extra,
  });
const planned = (name, weight = 100) => ({
  name: 'Mai',
  exercises: [{ name, sets: [{ reps: 5, weight, done: false }] }],
});
const adviceOn = (report, name) => sessionAdvice(planned(name), report, []).items;
const card = (report, name) => report.exercises.find((entry) => entry.name === name);
const bench = Array.from({ length: 8 }, (_, i) => workout(i * 3 + 4, 'Fekvenyomás', 3, 8, 80));

test('a fájdalom mellé jelzett izomláz nem kapcsolja ki a könnyítést', () => {
  const pain = adviceOn(run(checkin({ pain: { shoulders: 6 } }), bench), 'Fekvenyomás');
  const both = adviceOn(
    run(checkin({ pain: { shoulders: 6 }, soreness: { shoulders: 7 } }), bench),
    'Fekvenyomás',
  );
  assert.equal(pain[0]?.percent, 15);
  assert.equal(both[0]?.percent, 15);
});

test('nagyon alacsony összpontszámnál a súly is könnyebb, a kártyán és az edzésen is', () => {
  const bad = { sleepHours: 5, sleepQuality: 1, energy: 3, stress: 5, mood: 2 };
  const report = run(checkin(bad), bench);
  assert.ok(report.overall < 55 && report.dayLimits.length === 0, String(report.overall));
  assert.equal(card(report, 'Fekvenyomás').loadDelta, '−10%');
  assert.equal(adviceOn(report, 'Fekvenyomás')[0].percent, 10);
});

test('a testsúlyos gyakorlat kis ráadása nem elgépelés, a tízszeres igen', () => {
  const log = [3, 6, 9].map((ago) => workout(ago, 'Húzódzkodás', 3, 8, 5));
  const note = (kg) => run(checkin(), [...log, workout(1, 'Húzódzkodás', 3, 8, kg)]).confidenceNote;
  assert.doesNotMatch(note(20), /Elgépel/);
  assert.match(note(500), /Elgépel/);
});

test('a lábtológépen végzett vádliemelés vádli', () => {
  assert.deepEqual(resolveExerciseLoad('Vádliemelés lábtológépen'), { calves: 1 });
  assert.ok(resolveExerciseLoad('Lábtoló').quads > 0.5);
});

test('a válaszok hiánya miatti korlátot a riport külön jelzi', () => {
  const old = [workout(9, 'Guggolás', 3, 5, 100, 7)];
  assert.equal(run(checkin({ ...NOTHING, mood: 4 }), old).cappedByMissing, true);
  assert.equal(run(null, old).cappedByMissing, true);
  assert.equal(run(checkin(), old).cappedByMissing, false);
  const tired = [0, 1, 2, 3].map((ago) => workout(ago, 'Guggolás', 12, 8, 140, 10));
  assert.equal(run(null, tired).cappedByMissing, false, 'a napló szerinti fáradtság valódi');
});

test('üres check-in mellett sincs rekordra biztatás', () => {
  const rising = [
    [20, 90],
    [15, 95],
    [10, 100],
  ].map(([ago, kg]) => workout(ago, 'Guggolás', 3, 5, kg));
  assert.equal(card(run(checkin(), rising), 'Guggolás').verdict, 'pr');
  const empty = run(checkin({ ...NOTHING, soreness: { biceps: 1 } }), rising);
  assert.equal(card(empty, 'Guggolás').verdict, 'normal');
});

test('a terv figyelmeztetése csak a fájónak jelzett izmot nevezi fájónak', () => {
  const report = run(checkin({ pain: { shoulders: 5 } }), [
    workout(0, 'Fekvenyomás', 10, 8, 80, 10),
  ]);
  const { caution } = planSafetyChecker(report, [])([{ name: 'Fekvenyomás' }]);
  assert.match(caution[0].reason, /fájdalmat jeleztél ide: Váll(?!,)/);
  assert.match(caution[0].reason, /még nem állt helyre: .*Mell/);
});

test('a fájdalom nem látszik izomláznak az Áttekintőn', () => {
  assert.equal(run(checkin({ pain: { chest: 5 } })).recovery.soreness, 'Nincs');
  assert.notEqual(run(checkin({ soreness: { chest: 8 } })).recovery.soreness, 'Nincs');
});

test('kihagyás után a már elfogadott könnyítés másnap nem ismétlődik', () => {
  const report = run(checkin(), [workout(60, 'Guggolás', 4, 5, 100)]);
  const [item] = sessionAdvice(planned('Guggolás'), report, []).items;
  assert.equal(item.percent, 20);
  assert.equal(item.layoffWeight, 80);
  const again = (kg) =>
    sessionAdvice(planned('Guggolás', kg), report, [], [], { guggolas: item.layoffWeight }).items;
  assert.deepEqual(again(80), [], 'ugyanaz a piszkozat');
  assert.equal(again(100).length, 1, 'az új terv teljes súlya megint könnyítést kap');
});

test('testsúlyt csak a testsúlyos mozgás kap, a szer neve nem', () => {
  for (const name of [
    'Lábemelés húzódzkodó rúdon',
    'Bench dips',
    'Tolódzkodógép',
    'Dip machine',
    'Knee push-up',
    'Incline push-up',
  ]) {
    assert.equal(engineBaseLoad(name, 80), 0, name);
  }
  assert.equal(engineBaseLoad('Gyűrűs tolódzkodás', 80), 80);
  assert.equal(engineBaseLoad('Dips', 80), 80);
});

test('visszamérés: az elgépelt súly és az ismeretlen testsúly nem mérés', () => {
  const log = (name, weightAt) =>
    Array.from({ length: 12 }, (_, i) => workout(60 - i * 3, name, 1, 5, weightAt(i)));
  const changes = (input) =>
    collectPairs({ athlete: 1, checkins: [], ...input }).map((pair) => Math.round(pair.change));
  const typo = changes({ workouts: log('Fekvenyomás', (i) => (i === 6 ? 800 : 80)) });
  assert.equal(typo.length, 8);
  assert.ok(
    typo.every((value) => value === 0),
    String(typo),
  );
  const pullUps = changes({
    workouts: log('Húzódzkodás', () => 10),
    weightLog: [{ kg: 80, date: day(40) }],
  });
  assert.ok(pullUps.length > 0 && pullUps.every((value) => value === 0), String(pullUps));
});
