/**
 * Podium — a Recovery Engine szabálytesztjei
 * ----------------------------------------------
 * A recovery.test.js konkrét példákat néz; ez a fájl sok véletlen napon
 * olyan szabályokat, amiknek MINDIG igaznak kell lenniük (pl. a jobb alvás
 * nem ronthat a pontszámon). A véletlen rögzített magból jön, tehát minden
 * futás ugyanazokat az eseteket adja.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { computeReadiness } from '../../server/recovery.js';
import { sessionAdvice } from '../../server/session-advice.js';
import { shiftDate } from '../../server/dates.js';

const TODAY = '2026.03.15';
const CASES = 3000;
const LIFTS = [
  'Fekvenyomás',
  'Guggolás',
  'Felhúzás',
  'Bicepsz karhajlítás',
  'Húzódzkodás',
  'Vállnyomás',
];
const GROUPS = ['chest', 'back', 'quads', 'shoulders', 'hamstrings', 'biceps'];

/** Rögzített magú véletlen (mulberry32) és a belőle képzett segédek. */
function createRandom(seed) {
  let state = seed;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (min, max) => min + Math.floor(next() * (max - min + 1));
  return {
    int,
    chance: (p) => next() < p,
    pick: (list) => list[int(0, list.length - 1)],
  };
}

function randomWorkout(random, ago) {
  const exercises = Array.from({ length: random.int(1, 4) }, () => ({
    name: random.pick(LIFTS),
    sets: Array.from({ length: random.int(1, 5) }, () => ({
      reps: random.int(3, 12),
      weight: random.int(4, 24) * 5,
      rpe: random.chance(0.7) ? random.int(6, 10) : null,
      type: 'work',
      done: true,
    })),
  }));
  return { name: 'Edzés', date: shiftDate(TODAY, -ago), exercises };
}

/** Egy véletlen nap: részben kitöltött check-in és (többnyire) edzésnapló. */
function randomDay(random) {
  const workouts = [];
  if (random.chance(0.75)) {
    const oldest = random.int(5, 60);
    for (let ago = 0; ago < oldest; ago += random.int(1, 5)) {
      workouts.push(randomWorkout(random, ago));
    }
  }
  const scale = () => (random.chance(0.9) ? random.int(1, 5) : null);
  const checkin = {
    date: TODAY,
    sleepHours: random.chance(0.9) ? random.int(8, 20) / 2 : null,
    sleepQuality: scale(),
    energy: scale(),
    stress: scale(),
    mood: scale(),
    soreness: random.chance(0.4) ? { [random.pick(GROUPS)]: random.int(1, 10) } : {},
    pain: random.chance(0.2) ? { [random.pick(GROUPS)]: random.int(1, 10) } : {},
  };
  return { checkin, workouts };
}

const run = ({ checkin, workouts }) =>
  computeReadiness({ checkins: [checkin], workouts, today: TODAY });

/* A napok és az alapriportjaik egyszer készülnek el, minden szabály ezeket
   használja (a riport számolása a drága rész). */
const dayRandom = createRandom(20260315);
const DAYS = Array.from({ length: CASES }, () => {
  const day = randomDay(dayRandom);
  return { ...day, report: run(day) };
});
const withCheckin = (day, changes) => ({ ...day, checkin: { ...day.checkin, ...changes } });

/** A szabályt minden véletlen napra lefuttatja. Az `applies` szűri a napokat;
    a nulla vizsgált eset is hiba, különben egy elrontott szűrő zöld volna. */
function checkRule({ applies = () => true, check }) {
  const random = createRandom(1);
  let checked = 0;
  for (const day of DAYS) {
    if (!applies(day)) continue;
    if (check(day, random) !== false) checked += 1;
  }
  assert.ok(checked > 100, `túl kevés vizsgált eset: ${checked}`);
}

/** A két riport összesített pontszáma: az első nem lehet magasabb. */
function assertNotHigher(lower, higher, day, rule) {
  const [low, high] = [lower.overall, higher.overall];
  // A null: nincs pontszám, nincs mit összevetni.
  if (low === null || high === null) return false;
  assert.ok(low <= high, `${rule}: ${low} > ${high}, nap: ${JSON.stringify(day.checkin)}`);
  return true;
}

test('szabály: minden pontszám 0 és 100 közötti szám, vagy null', () => {
  checkRule({
    check({ report }) {
      const scores = [
        report.overall,
        report.cns.readiness,
        ...report.muscles.map((m) => m.readiness),
        ...report.exercises.map((e) => e.readiness),
      ];
      for (const score of scores) {
        assert.ok(
          score === null || (Number.isFinite(score) && score >= 0 && score <= 100),
          `érvénytelen pontszám: ${score}`,
        );
      }
    },
  });
});

for (const [field, step, best] of [
  ['sleepHours', 0.5, 9],
  ['sleepQuality', 1, 5],
  ['energy', 1, 5],
  ['mood', 1, 5],
  ['stress', -1, 1],
]) {
  test(`szabály: a jobb érték nem ront a pontszámon (${field})`, () => {
    checkRule({
      applies: ({ checkin }) =>
        checkin[field] !== null && (step > 0 ? checkin[field] < best : checkin[field] > best),
      check: (day) =>
        assertNotHigher(
          day.report,
          run(withCheckin(day, { [field]: day.checkin[field] + step })),
          day,
          field,
        ),
    });
  });
}

test('szabály: korlátos napon egy gyakorlat sem lehet jobb a napnál', () => {
  checkRule({
    check({ report }) {
      if (report.dayLimits.length === 0 || report.exercises.length === 0) return false;
      for (const { name, readiness } of report.exercises) {
        assert.ok(
          readiness <= report.overall,
          `${name}: ${readiness}, a nap: ${report.overall} (${report.dayLimits.join(', ')})`,
        );
      }
      return true;
    },
  });
});

test('szabály: a kártya és a mai edzés ugyanazt a súlyt mondja', () => {
  checkRule({
    check({ report }) {
      if (report.exercises.length === 0) return false;
      const sets = [{ reps: 5, weight: 100, done: false }];
      const exercises = report.exercises.map(({ name }) => ({ name, sets }));
      const { items } = sessionAdvice({ name: 'Mai', exercises }, report, []);
      report.exercises.forEach((card, index) => {
        const item = items.find((entry) => entry.index === index);
        const planned = !item ? 'normál' : item.action === 'reduce' ? `−${item.percent}%` : '—';
        const shown = card.verdict === 'pr' ? 'normál' : card.loadDelta;
        assert.equal(shown, planned, `${card.name}: ${JSON.stringify([card, item])}`);
      });
      return true;
    },
  });
});

const reportRule = (field, logged) => () =>
  checkRule({
    applies: ({ checkin, workouts }) =>
      Object.keys(checkin[field]).length === 0 && workouts.length > 0 === logged,
    check: (day, random) =>
      assertNotHigher(
        run(withCheckin(day, { [field]: { [random.pick(GROUPS)]: random.int(1, 10) } })),
        day.report,
        day,
        `${field} jelzése javított`,
      ),
  });

test('szabály: a fájdalom jelzése nem javít (van napló)', reportRule('pain', true));

test('szabály: az izomláz jelzése nem javít (van napló)', reportRule('soreness', true));

test('szabály: egy plusz mai edzés nem javít', () => {
  checkRule({
    applies: ({ workouts }) => workouts.length > 0,
    check: (day, random) =>
      assertNotHigher(
        run({ ...day, workouts: [...day.workouts, randomWorkout(random, 0)] }),
        day.report,
        day,
        'plusz edzés',
      ),
  });
});

/* Egy jelentéktelen terhelés nem gyengítheti a bemondott izomlázat. Korábban
   bármilyen kicsi terheléstől a modell 60%-os súlyt kapott: 0-ról 60-ra ugrott. */
const chestAfterOneSet = (ago) => {
  const checkin = { date: TODAY, energy: 4, stress: 2, soreness: { chest: 10 } };
  const sets = [{ reps: 5, weight: 20, rpe: 6, type: 'work', done: true }];
  const workouts = [{ date: shiftDate(TODAY, -ago), exercises: [{ name: 'Fekvenyomás', sets }] }];
  return run({ checkin, workouts }).muscles.find((m) => m.key === 'chest').readiness;
};
test('szabály: egy mai szett nem frissíti fel az izomlázas izmot', () => {
  const [today, old] = [chestAfterOneSet(0), chestAfterOneSet(20)];
  assert.ok(today <= old, `mai szettel: ${today}, régi szettel: ${old}`);
});
test('szabály: az izomláz súlya nem ugrik a 7. és a 8. nap között', () => {
  const [week, older] = [chestAfterOneSet(7), chestAfterOneSet(8)];
  assert.ok(Math.abs(week - older) <= 10, `7 napja: ${week}, 8 napja: ${older}`);
});

test('szabály: a fájdalom jelzése nem javít (nincs napló)', reportRule('pain', false));
test('szabály: az izomláz jelzése nem javít (nincs napló)', reportRule('soreness', false));
