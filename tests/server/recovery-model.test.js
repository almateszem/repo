/**
 * Podium — a készenlét-modell magja
 * ------------------------------------------------------------------------
 * Tartós túlterhelés, a kihagyott check-in, az energia–stressz korlát, és az,
 * hogy a gyakorlat-kártya és a mai edzés ugyanazt a súlyt mondja.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { computeReadiness } from '../../server/recovery.js';
import { LOW_READINESS } from '../../server/coaching.js';
import { sessionAdvice } from '../../server/session-advice.js';
import { shiftDate } from '../../server/dates.js';

const TODAY = '2026.03.15';
const checkin = (changes = {}, ago = 0) => ({
  date: shiftDate(TODAY, -ago),
  sleepHours: 8,
  sleepQuality: 4,
  energy: 4,
  stress: 2,
  mood: 4,
  ...changes,
});
const fortnight = (changes = {}) => Array.from({ length: 14 }, (_, ago) => checkin(changes, ago));
const sets = (count, weight, rpe) =>
  Array.from({ length: count }, () => ({ reps: 8, weight, rpe, type: 'work', done: true }));
const run = (checkins, workouts = []) => computeReadiness({ checkins, workouts, today: TODAY });

/** Négy hét, minden második nap teljes test, a megadott szettszámmal. */
const fourWeeks = (count, rpe) =>
  Array.from({ length: 14 }, (_, i) => ({
    date: shiftDate(TODAY, -(i * 2 + 1)),
    exercises: [
      { name: 'Guggolás', sets: sets(count, 100, rpe) },
      { name: 'Fekvenyomás', sets: sets(count, 80, rpe) },
      { name: 'Hajolt evezés', sets: sets(count, 70, rpe) },
    ],
  }));

test('a tartós túlterhelés látszik, nem olvad bele a saját átlagba', () => {
  const overall = [3, 6, 12, 20].map((count) => run(fortnight(), fourWeeks(count, 10)).overall);
  for (let i = 1; i < overall.length; i += 1) {
    assert.ok(overall[i] < overall[i - 1], `több munka, alacsonyabb készenlét: ${overall}`);
  }
  assert.ok(overall[0] - overall[3] >= 12, `érdemi különbség: ${overall}`);
  assert.ok(overall[0] >= 75, `a mértékletes terv nem büntet: ${overall}`);
});

test('check-in nélkül nem lehet jobb a nap, mint átlagos válaszokkal', () => {
  const log = fourWeeks(3, 8);
  const average = run(
    [checkin({ sleepHours: 7, sleepQuality: 3, energy: 3, stress: 3, mood: 3 })],
    log,
  );
  const skipped = run([], log);
  assert.ok(skipped.overall <= 65, `check-in nélkül: ${skipped.overall}`);
  assert.ok(skipped.overall <= average.overall, `átlagos: ${average.overall}`);
  assert.ok(
    run([], [{ ...log[13], date: shiftDate(TODAY, -8) }]).overall >= LOW_READINESS,
    'a hiányzó check-in nem edzői riasztás',
  );
  assert.match(skipped.caps.join(), /check-in/);
  assert.deepEqual(skipped.dayLimits, [], 'ez nem rossz nap, csak hiányzó adat');
  const rested = run([], [{ ...log[13], date: shiftDate(TODAY, -8) }]);
  for (const { verdict } of rested.exercises) assert.ok(!['pr', 'strong'].includes(verdict));
});

test('a részben kitöltött check-in felső korlátja a válaszok számával nő', () => {
  const log = [{ ...fourWeeks(3, 8)[0], date: shiftDate(TODAY, -8) }];
  const best = { sleepHours: 8, sleepQuality: 5, energy: 5, stress: 1, mood: 5 };
  const withMissing = (...fields) =>
    run([checkin({ ...best, ...Object.fromEntries(fields.map((f) => [f, null])) })], log).overall;
  const scores = [
    withMissing(),
    withMissing('stress'),
    withMissing('stress', 'energy'),
    withMissing('stress', 'energy', 'sleepQuality'),
  ];
  assert.deepEqual(
    [...scores].sort((a, b) => b - a),
    scores,
  );
  assert.ok(scores[3] < scores[0] - 15, String(scores));
});

test('az energia–stressz korlát fokozatos: egy lépés legfeljebb 20 pont', () => {
  const log = [{ ...fourWeeks(3, 8)[0], date: shiftDate(TODAY, -8) }];
  const score = (energy, stress) => run([checkin({ energy, stress })], log).overall;
  for (let energy = 1; energy <= 5; energy += 1) {
    for (let stress = 1; stress <= 5; stress += 1) {
      const here = score(energy, stress);
      const neighbours = [
        energy > 1 ? score(energy - 1, stress) : null,
        stress < 5 ? score(energy, stress + 1) : null,
      ].filter((value) => value !== null);
      for (const worse of neighbours) {
        assert.ok(worse <= here, `rosszabb válasz, jobb pont (${energy}/${stress})`);
        assert.ok(
          here - worse <= 20,
          `ugrás ${here} → ${worse} (energia ${energy}, stressz ${stress})`,
        );
      }
    }
  }
  assert.equal(score(1, 5), 40);
});

test('kimerült idegrendszernél a nehéz alapgyakorlat könnyebb, az izolációs nem', () => {
  const heavy = [1, 2].map((ago) => ({
    date: shiftDate(TODAY, -ago),
    exercises: [{ name: 'Felhúzás', sets: sets(8, 200, 10).map((s) => ({ ...s, reps: 3 })) }],
  }));
  const report = run([checkin()], heavy);
  assert.ok(report.cns.readiness < 30, `CNS: ${report.cns.readiness}`);
  const day = (name) => ({
    name: 'Mai',
    exercises: [{ name, sets: [{ reps: 5, weight: 100, done: false }] }],
  });
  const [item] = sessionAdvice(day('Fekvenyomás'), report, []).items;
  assert.equal(item.percent, 10);
  assert.match(item.reason, /idegrendszer/);
  assert.deepEqual(sessionAdvice(day('Oldalemelés'), report, []).items, []);
});
