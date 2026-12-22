/**
 * Podium — a visszamérés (server/recovery-backtest.js)
 * ------------------------------------------------------------------------
 * Szimulált naplók, ahol TUDJUK a választ: ha a teljesítmény a napi állapottól
 * függ, a mérésnek ki kell mutatnia; ha nem függ, nem találhat összefüggést.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  backtest,
  collectPairs,
  evaluate,
  rankCorrelation,
} from '../../server/recovery-backtest.js';
import { shiftDate } from '../../server/dates.js';

function seeded(seed) {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
}

/** 60 edzés kétnaponta, lassú fejlődéssel. `effect`: a legrosszabb és a legjobb
    napi állapot közti teljesítmény-különbség (0.1 = 10%). */
function athleteLog({ effect, seed = 1, progress = 0.0008 }) {
  const random = seeded(seed);
  const workouts = [];
  const checkins = [];
  for (let i = 0; i < 60; i += 1) {
    const date = shiftDate('2026.01.05', i * 2);
    const state = random(); // 0: rossz nap, 1: jó nap
    const level = 1 + Math.round(state * 4);
    checkins.push({
      date,
      sleepHours: 5.5 + state * 2.5,
      sleepQuality: level,
      energy: level,
      stress: 6 - level,
      mood: Math.max(2, level),
    });
    const factor =
      (1 + progress * i) * (1 + effect * (state - 0.5)) * (1 + (random() - 0.5) * 0.03);
    workouts.push({
      date,
      exercises: ['Fekvenyomás', 'Hajolt evezés'].map((name) => ({
        name,
        sets: [{ reps: 5, weight: 100 * factor, rpe: 8, type: 'work', done: true }],
      })),
    });
  }
  return { athlete: seed, workouts, checkins };
}
const overallOf = (athletes) => backtest(athletes).find((r) => r.score === 'overall');

test('a valódi összefüggést kimutatja', () => {
  const result = overallOf([athleteLog({ effect: 0.1 })]);
  assert.equal(result.verdict, 'predicts', JSON.stringify(result));
  assert.ok(result.correlation > 0.5 && result.gap > 2, JSON.stringify(result));
});

test('összefüggés nélkül nem talál jelzést — a fejlődés sem téveszti meg', () => {
  const verdicts = Array.from(
    { length: 20 },
    (_, i) => overallOf([athleteLog({ effect: 0, seed: i + 1, progress: 0.003 })]).verdict,
  );
  const falseAlarms = verdicts.filter((verdict) => verdict !== 'unclear').length;
  assert.ok(falseAlarms <= 3, `20-ból ${falseAlarms} téves jelzés`);
});

test('a fordított jelzést is kimondja', () => {
  assert.equal(overallOf([athleteLog({ effect: -0.1 })]).verdict, 'inverse');
});

test('kevés adatból nincs ítélet', () => {
  const log = athleteLog({ effect: 0.1 });
  const result = overallOf([{ ...log, workouts: log.workouts.slice(0, 15) }]);
  assert.equal(result.verdict, 'few-data');
  assert.equal(result.correlation, null);
  assert.equal(overallOf([]).verdict, 'few-data');
});

test('a jóslat nem lát a jövőbe, és az aznapi edzést sem ismeri', () => {
  const log = athleteLog({ effect: 0.1 });
  const full = collectPairs(log);
  const cut = collectPairs({ ...log, workouts: log.workouts.slice(0, 30) });
  assert.ok(cut.length > 20);
  assert.deepEqual(full.slice(0, cut.length), cut);
  const last = { ...log.workouts[29] };
  last.exercises = last.exercises.map((e) => ({
    ...e,
    sets: Array.from({ length: 20 }, () => e.sets[0]),
  }));
  const heavier = collectPairs({ ...log, workouts: [...log.workouts.slice(0, 29), last] });
  assert.deepEqual(heavier.at(-1).scores, cut.at(-1).scores);
});

test('RPE nélküli, bemelegítő és nem pipált szett nem mérés', () => {
  const log = athleteLog({ effect: 0.1 });
  for (const change of [{ rpe: '' }, { type: 'warmup' }, { done: false }, { reps: 20 }]) {
    const workouts = log.workouts.map((w) => ({
      ...w,
      exercises: w.exercises.map((e) => ({ ...e, sets: e.sets.map((s) => ({ ...s, ...change })) })),
    }));
    assert.equal(collectPairs({ ...log, workouts }).length, 0, JSON.stringify(change));
  }
});

test('rangkorreláció: ismert értékek, holtverseny, állandó oldal', () => {
  const points = (...ys) => ys.map((y, x) => ({ x, y }));
  assert.equal(rankCorrelation(points(1, 2, 3, 40)), 1);
  assert.equal(rankCorrelation(points(9, 5, 2, 1)), -1);
  assert.ok(Math.abs(rankCorrelation(points(1, 1, 2, 2)) - 0.894) < 0.001);
  assert.equal(rankCorrelation(points(3, 3, 3)), null);
});

test('ugyanarra a naplóra ugyanaz az eredmény', () => {
  const pairs = collectPairs(athleteLog({ effect: 0.05 }));
  assert.deepEqual(evaluate(pairs, 'overall'), evaluate(pairs, 'overall'));
});
