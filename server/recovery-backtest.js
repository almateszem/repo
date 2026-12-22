/**
 * Podium — a készenlét-motor visszamérése a naplón
 * ------------------------------------------------------------------------
 * A kérdés: amikor a motor alacsonyabb készenlétet mondott, tényleg gyengébb
 * volt a sportoló? Minden edzésnapra újraszámoljuk a riportot KIZÁRÓLAG az
 * addig ismert adatokból (korábbi edzések, aznapi és korábbi check-in), majd
 * összevetjük az aznapi teljesítménnyel.
 *
 * Teljesítmény: a gyakorlat legjobb munkaszettjének RPE-vel korrigált 1RM-
 * becslése, a megelőző alkalmak mediánjához mérve. RPE nélküli szett nem
 * számít: abból nem derül ki, könnyen vagy nehezen ment-e.
 *
 * Mindkét oldalt a sportoló + gyakorlat saját átlagához mérjük, így a folyamatos
 * fejlődés és a sportolók közti különbség nem látszik összefüggésnek.
 *
 * Amit NEM tud: ha a sportoló a motor tanácsára vett le a súlyból, azt csak az
 * RPE ellensúlyozza; a táplálkozás kimarad (a súlya 0,05). Az eredmény
 * együttjárás, nem ok-okozat.
 */
import { median, mean, num } from './numbers.js';
import { daysAgo, dayKey } from './dates.js';
import { normalizeName, resolveExerciseLoad } from './muscles.js';
import { engineBaseLoad } from './data/bodyweight-load.js';
import { workingMuscles } from './exercise-advice.js';
import { epley1RM } from './one-rm.js';
import { computeReadiness } from './recovery.js';
import { TYPO_FACTOR } from './training-load.js';

const BASELINE_DAYS = 42; // a szokásos szint ennyi napból
const BASELINE_SESSIONS = 5; // …legfeljebb az utolsó ennyi alkalomból
const MIN_BASELINE = 3;
const MAX_REPS = 12; // e fölött az 1RM-becslés már nem megbízható
const MIN_GROUP = 5; // ennyi alkalom alatt egy gyakorlat saját átlaga zaj
/** Ennyi mérés és edzésnap alatt nem mondunk ítéletet. */
export const MIN_PAIRS = 60;
export const MIN_DAYS = 30;
const RESAMPLES = 1000;

/** Egy gyakorlat aznapi teljesítménye (becsült 1RM, kg), vagy null. */
function performanceOf(exercise, bodyWeight) {
  if (exercise.logMode === 'duration') return null;
  // Ismeretlen testsúlynál a testsúlyos gyakorlat terhelése sem ismert.
  if (!(bodyWeight > 0) && engineBaseLoad(exercise.name, 1) > 0) return null;
  const base = engineBaseLoad(exercise.name, bodyWeight);
  const estimates = (exercise.sets ?? [])
    .filter((set) => set?.done && (set.type ?? 'work') === 'work')
    .map((set) => ({ reps: num(set.reps), rpe: num(set.rpe), weight: num(set.weight) ?? 0 }))
    .filter(({ reps, rpe }) => rpe !== null && reps >= 1 && reps <= MAX_REPS)
    .map(({ reps, rpe, weight }) => epley1RM(reps, weight + base, rpe))
    .filter((value) => value !== null);
  return estimates.length > 0 ? Math.max(...estimates) : null;
}

/**
 * Egy sportoló naplója → mérések: `{ day, group, change, scores }`. A `change` a
 * szokásos szinttől való eltérés (%), a `scores` a motor aznapi jóslatai.
 */
export function collectPairs({ athlete, workouts, checkins, weightLog = [], catalog = [] }) {
  const byDate = Map.groupBy(
    workouts.filter((w) => Number.isFinite(dayKey(w.date))),
    (w) => w.date,
  );
  const history = new Map(); // gyakorlat → [{ date, value }]
  const pairs = [];
  for (const date of [...byDate.keys()].sort()) {
    const today = dayKey(date);
    const known = (list) => list.filter((entry) => daysAgo(entry.date, today) >= 0);
    const weights = known(weightLog);
    const bodyWeight = num([...weights].sort((a, b) => dayKey(b.date) - dayKey(a.date))[0]?.kg);
    let report = null; // csak akkor számoljuk, ha van mihez mérni
    for (const exercise of byDate.get(date).flatMap((w) => w.exercises ?? [])) {
      const value = performanceOf(exercise, bodyWeight);
      if (value === null) continue;
      const key = normalizeName(exercise.name);
      const past = history.get(key) ?? [];
      const recent = past
        .filter((p) => p.date !== date && daysAgo(p.date, today) <= BASELINE_DAYS)
        .slice(-BASELINE_SESSIONS);
      const usual = recent.length < MIN_BASELINE ? null : median(recent.map((p) => p.value));
      // Elgépelt súly: a motor is a szokásossal számol helyette, itt nem mérés.
      if (usual !== null && value > usual * TYPO_FACTOR) continue;
      history.set(key, [...past, { date, value }]);
      if (usual === null) continue;

      report ??= computeReadiness({
        checkins: known(checkins),
        workouts: workouts.filter((w) => daysAgo(w.date, today) > 0),
        weightLog: weights,
        catalog,
        today: date,
      });
      const muscleByKey = Object.fromEntries(report.muscles.map((m) => [m.key, m]));
      const muscles = workingMuscles(resolveExerciseLoad(exercise.name, catalog), muscleByKey);
      const component = (name) => {
        const found = report.components.find((c) => c.key === name);
        return found?.present ? found.score : null;
      };
      pairs.push({
        day: `${athlete}|${date}`,
        group: `${athlete}|${key}`,
        change: 100 * (value / usual - 1),
        scores: {
          overall: report.overall,
          muscle: muscles.length > 0 ? Math.min(...muscles.map((m) => m.readiness)) : null,
          cns: report.cns.readiness,
          sleep: component('sleep'),
          energy: component('energy'),
          stress: component('stress'),
          mood: component('mood'),
          load: component('load'),
        },
      });
    }
  }
  return pairs;
}

/** Rangok, holtversenynél az átlagos ranggal. */
function ranks(values) {
  const order = values.map((value, index) => ({ value, index })).sort((a, b) => a.value - b.value);
  const result = new Array(values.length);
  for (let i = 0; i < order.length;) {
    let j = i;
    while (j < order.length && order[j].value === order[i].value) j += 1;
    for (let k = i; k < j; k += 1) result[order[k].index] = (i + j - 1) / 2;
    i = j;
  }
  return result;
}

/** Spearman-féle rangkorreláció; null, ha valamelyik oldal nem változik. */
export function rankCorrelation(points) {
  const x = ranks(points.map((p) => p.x));
  const y = ranks(points.map((p) => p.y));
  const mx = mean(x);
  const my = mean(y);
  let xy = 0;
  let xx = 0;
  let yy = 0;
  for (let i = 0; i < x.length; i += 1) {
    xy += (x[i] - mx) * (y[i] - my);
    xx += (x[i] - mx) ** 2;
    yy += (y[i] - my) ** 2;
  }
  return xx > 0 && yy > 0 ? xy / Math.sqrt(xx * yy) : null;
}

/** Rögzített magú véletlen (mulberry32): ugyanarra a naplóra ugyanaz az eredmény. */
function seeded(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Mindkét oldal a saját csoportja (sportoló + gyakorlat) átlagához mérve. */
function centered(pairs, score) {
  const usable = pairs.filter((pair) => pair.scores[score] !== null);
  return [...Map.groupBy(usable, (pair) => pair.group).values()]
    .filter((group) => group.length >= MIN_GROUP)
    .flatMap((group) => {
      const x = mean(group.map((pair) => pair.scores[score]));
      const y = mean(group.map((pair) => pair.change));
      return group.map((pair) => ({
        day: pair.day,
        x: pair.scores[score] - x,
        y: pair.change - y,
      }));
    });
}

/**
 * Egy jóslat értékelése: `{ pairs, days, correlation, low, high, gap, verdict }`.
 *
 * A 95%-os sáv (`low`–`high`) EDZÉSNAPOK újramintavételezéséből jön: egy nap
 * gyakorlatai ugyanabból a jóslatból származnak, külön mérésnek véve őket a sáv
 * hamisan szűk lenne. A `gap`: a legjobb és a legrosszabb harmad közti
 * teljesítmény-különbség százalékpontban.
 */
export function evaluate(pairs, score) {
  const points = centered(pairs, score);
  const days = [...Map.groupBy(points, (point) => point.day).values()];
  const summary = { score, pairs: points.length, days: days.length };
  const correlation = points.length > 1 ? rankCorrelation(points) : null;
  if (points.length < MIN_PAIRS || days.length < MIN_DAYS || correlation === null) {
    return { ...summary, correlation: null, low: null, high: null, gap: null, verdict: 'few-data' };
  }
  const random = seeded(1);
  const samples = Array.from({ length: RESAMPLES }, () =>
    rankCorrelation(days.flatMap(() => days[Math.floor(random() * days.length)])),
  )
    .filter((value) => value !== null)
    .sort((a, b) => a - b);
  const low = samples[Math.floor(samples.length * 0.025)];
  const high = samples[Math.ceil(samples.length * 0.975) - 1];
  const sorted = [...points].sort((a, b) => a.x - b.x);
  const third = Math.floor(sorted.length / 3);
  const gap =
    mean(sorted.slice(-third).map((p) => p.y)) - mean(sorted.slice(0, third).map((p) => p.y));
  const verdict = low > 0 ? 'predicts' : high < 0 ? 'inverse' : 'unclear';
  return { ...summary, correlation, low, high, gap, verdict };
}

const SCORES = ['overall', 'muscle', 'cns', 'sleep', 'energy', 'stress', 'mood', 'load'];

/** Sportolók naplói → minden jóslat értékelése. */
export function backtest(athletes) {
  const pairs = athletes.flatMap(collectPairs);
  return SCORES.map((score) => evaluate(pairs, score));
}
