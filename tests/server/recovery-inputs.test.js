/**
 * Podium — a motor bemenetei: hiányos, elgépelt és fel nem ismert adat
 * ------------------------------------------------------------------------
 * A hiányos adat nem lehet jó hír, az elgépelés nem torzíthat hetekig, és a
 * gyakorlat neve nem múlhat az íráson.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { computeReadiness } from '../../server/recovery.js';
import { isAxialLift, resolveExerciseLoad } from '../../server/muscles.js';
import { buildExerciseCatalog } from '../../server/data/catalog.js';
import { engineBaseLoad } from '../../server/data/bodyweight-load.js';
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
const NOTHING = { sleepHours: null, sleepQuality: null, energy: null, stress: null, mood: null };
const sets = (count, weight, reps = 8) =>
  Array.from({ length: count }, () => ({ reps, weight, rpe: 8, type: 'work', done: true }));
const workout = (ago, name, weight = 80) => ({
  date: shiftDate(TODAY, -ago),
  exercises: [{ name, sets: sets(4, weight) }],
});
const run = (checkins, workouts = []) => computeReadiness({ checkins, workouts, today: TODAY });
const fortnight = (changes = {}) => Array.from({ length: 14 }, (_, ago) => checkin(changes, ago));
const benchLog = Array.from({ length: 8 }, (_, i) => workout(i * 3 + 1, 'Fekvenyomás'));
const component = (report, key) => report.components.find((c) => c.key === key).score;

/* ---- Kevés adat ---- */

test('egy-két válaszból nincs pontszám', () => {
  assert.equal(run([checkin({ ...NOTHING, energy: 5 })]).overall, null);
  assert.equal(run([checkin({ ...NOTHING, energy: 5, stress: 1 })]).overall, null);
  assert.ok(run([checkin({ ...NOTHING, sleepHours: 8, energy: 5 })]).overall !== null);
  assert.ok(run([], benchLog).overall !== null, 'napló alapján check-in nélkül is van');
});

test('pontszám nélkül is érvényes a fájdalom tiltása', () => {
  const report = run([checkin({ ...NOTHING, pain: { chest: 9 } })]);
  assert.equal(report.overall, null);
  assert.ok(report.dayLimits.length > 0);
  const day = {
    name: 'Mai',
    exercises: [{ name: 'Fekvenyomás', sets: [{ reps: 5, weight: 80 }] }],
  };
  assert.equal(sessionAdvice(day, report, []).items[0].action, 'skip');
});

test('napló nélkül az izom-komponens csak lefelé húzhat', () => {
  const bad = { energy: 2, stress: 3, mood: 2, sleepHours: 6 };
  const base = run([checkin(bad)]).overall;
  assert.equal(run([checkin({ ...bad, soreness: { chest: 1 } })]).overall, base);
  assert.ok(run([checkin({ ...bad, soreness: { chest: 10 } })]).overall < base);
});

/* ---- Megbízhatóság ---- */

test('hiányos mai check-innel nincs „megbízható" jelzés', () => {
  assert.equal(run(fortnight(), benchLog).confidence, 'high');
  const partial = run([checkin({ energy: null }), ...fortnight().slice(1)], benchLog);
  assert.equal(partial.confidence, 'medium');
  assert.match(partial.confidenceNote, /energiaszint/);
  const sparse = run([checkin({ ...NOTHING, stress: 2 }), ...fortnight().slice(1)], benchLog);
  assert.equal(sparse.confidence, 'low');
});

/* ---- Elgépelt súly ---- */

test('a kiugró, elgépelt súly nem torzítja a referenciát', () => {
  const typo = run(fortnight(), [...benchLog, workout(20, 'Fekvenyomás', 800)]);
  const correct = run(fortnight(), [...benchLog, workout(20, 'Fekvenyomás', 80)]);
  assert.equal(typo.overall, correct.overall);
  assert.equal(typo.cns.readiness, correct.cns.readiness);
  assert.equal(component(typo, 'load'), component(correct, 'load'));
  assert.match(typo.confidenceNote, /Fekvenyomás.*800 kg/);
  assert.doesNotMatch(correct.confidenceNote, /elgépel/i);
});

test('a valódi fejlődés nem számít elgépelésnek', () => {
  const log = [40, 50, 60, 70, 80, 100].map((kg, i) => workout(20 - i * 3, 'Guggolás', kg));
  assert.doesNotMatch(run(fortnight(), log).confidenceNote, /elgépel/i);
});

/* ---- Gyakorlatnevek ---- */

test('a gyakori rövid és elgépelt nevek is izmot kapnak', () => {
  const main = {
    Lábtoló: 'quads',
    Combfeszítő: 'quads',
    gugolás: 'quads',
    'pistol squat': 'quads',
    ohp: 'shoulders',
    'military press': 'shoulders',
    'fekve nyomás': 'chest',
    'mell gép': 'chest',
    'chest press': 'chest',
    'lat húzás': 'back',
    'muscle up': 'back',
    'hip trust': 'glutes',
    hyper: 'lowerBack',
  };
  for (const [name, group] of Object.entries(main)) {
    const load = resolveExerciseLoad(name);
    assert.ok(
      load[group] >= Math.max(...Object.values(load), 0.2),
      `${name}: ${JSON.stringify(load)}`,
    );
  }
  for (const name of ['clean', 'snatch']) {
    assert.ok(Object.keys(resolveExerciseLoad(name)).length > 0, name);
  }
});

test('a fel nem ismert gyakorlatot a riport kimondja', () => {
  const report = run(fortnight(), [...benchLog, workout(2, 'Zsófi-féle gépezés')]);
  assert.deepEqual(report.unrecognized, ['Zsófi-féle gépezés']);
  assert.equal(report.confidence, 'medium');
  assert.match(report.confidenceNote, /Zsófi-féle gépezés/);
  const old = run(fortnight(), [...benchLog, workout(20, 'Zsófi-féle gépezés')]);
  assert.deepEqual(old.unrecognized, [], 'a rég elmúlt terhelés már nem hiányzik');
});

test('testsúlyos gyakorlat: az írásmód és a változat nem számít', () => {
  for (const name of [
    'Húzódzkodás',
    'húzódzkodás',
    'huzodzkodas',
    'Íjász húzódzkodás',
    'pull-up',
    'Gyűrűs tolódzkodás',
  ]) {
    assert.equal(engineBaseLoad(name, 80), 80, name);
  }
  assert.equal(engineBaseLoad('Gyémánt fekvőtámasz', 80), 52);
  for (const name of [
    'Segített húzódzkodás',
    'Gépi ülő tolódzkodás',
    'Gumiszalagos segített húzódzkodás',
    'Padon tolódzkodás',
    'Fekvőtámasz (fali)',
    'Térdelő fekvőtámasz',
    'Lapocka húzódzkodás',
    'Fordított combhajlítás (húzódzkodás kábeles gépi)',
    'Fekvenyomás',
  ]) {
    assert.equal(engineBaseLoad(name, 80), 0, name);
  }
});

test('az idegrendszeri felár a valódi nehéz alapgyakorlatoké', () => {
  for (const name of ['Guggolás', 'Felhúzás', 'Rack pull', 'Jó reggelt', 'Push press', 'ohp']) {
    assert.equal(isAxialLift(name), true, name);
  }
  for (const name of [
    'Felhúzás állig',
    'Sissy squat',
    'Négykézláb guggoló nyújtás',
    'Gépi ülő guggolás vádliemelés lábtolás gépi',
  ]) {
    assert.equal(isAxialLift(name), false, name);
  }
});

/* ---- Kardió és izmok ---- */

const cardio = (ago, name, minutes, intensity) => ({
  date: shiftDate(TODAY, -ago),
  exercises: [
    { name, logMode: 'duration', sets: [{ duration: minutes * 60, intensity, done: true }] },
  ],
});
// A kardió izmait a katalógus adja, ahogy az alkalmazásban is.
const catalog = buildExerciseCatalog();
const runCardio = (checkins, workouts) =>
  computeReadiness({ checkins, workouts, catalog, today: TODAY });
const muscle = (report, key) => report.muscles.find((m) => m.key === key);
const quadsAfter =
  (...session) =>
  (ago) =>
    muscle(runCardio([], [cardio(ago, ...session)]), 'quads').readiness;

test('a futás terheli a lábat, a felsőtestet nem', () => {
  const report = runCardio([], [cardio(0, 'Futópad', 45, 'high')]);
  for (const key of ['quads', 'calves', 'hamstrings']) {
    assert.ok(muscle(report, key).readiness < 85, `${key}: ${muscle(report, key).readiness}`);
    assert.equal(muscle(report, key).lastLoadedDaysAgo, 0);
  }
  assert.equal(muscle(report, 'chest').readiness, 100);
});

test('kalibráció: félmaratonnyi futás másnapra nagyrészt, két nap alatt majdnem egészen kipihent', () => {
  const after = quadsAfter('Szabadtéri futás', 120, 'moderate');
  assert.ok(after(1) >= 78 && after(1) <= 90, `d1: ${after(1)}`);
  assert.ok(after(2) >= 88, `d2: ${after(2)}`);
});

test('kalibráció: maratonnyi kemény futás két nap múlva is érezhető', () => {
  const after = quadsAfter('Szabadtéri futás', 240, 'high');
  assert.ok(after(1) < 60, `d1: ${after(1)}`);
  assert.ok(after(2) < 80, `d2: ${after(2)}`);
  assert.ok(after(5) >= 88, `d5: ${after(5)}`);
});

test('a kerékpár aznap fáraszt, másnapra viszont jobban elmúlik, mint a futás', () => {
  const bike = quadsAfter('Szobabicikli', 60, 'high');
  const running = quadsAfter('Futópad', 60, 'high');
  assert.ok(bike(0) < 70, `aznap: ${bike(0)}`);
  assert.ok(bike(1) >= 90 && bike(1) > running(1), `másnap: ${bike(1)} / ${running(1)}`);
});

test('a könnyű séta alig terhel, és nem rontja a lábnap megítélését', () => {
  assert.ok(quadsAfter('Sétáló ferde futópad', 45, 'low')(1) >= 97);
  const legs = Array.from({ length: 8 }, (_, i) => ({
    date: shiftDate(TODAY, -(i * 3 + 1)),
    exercises: [{ name: 'Guggolás', sets: sets(12, 100) }],
  }));
  const walks = Array.from({ length: 8 }, (_, i) =>
    cardio(i * 3 + 9, 'Sétáló ferde futópad', 30, 'low'),
  );
  assert.equal(
    muscle(runCardio([], [...legs, ...walks]), 'quads').readiness,
    muscle(runCardio([], legs), 'quads').readiness,
    'a kis kardió nem viszi le a személyes referenciát',
  );
});

test('a futás nem pótolja a kihagyott lábedzést', () => {
  const log = [
    { ...workout(40, 'Guggolás', 100) },
    ...Array.from({ length: 10 }, (_, i) => cardio(i * 3 + 1, 'Futópad', 40, 'moderate')),
  ];
  assert.equal(muscle(runCardio([], log), 'quads').layoffDays, 40);
});

test('a fel nem ismert kardiót is kiírja', () => {
  const report = runCardio(fortnight(), [...benchLog, cardio(1, 'Zsófi-féle tekerés', 40, 'high')]);
  assert.deepEqual(report.unrecognized, ['Zsófi-féle tekerés']);
});

/* ---- Félbehagyott étkezésnapló ---- */

const GOAL = { calories: 2500, protein: 150, source: 'own' };
const eaten = (yesterday, today = {}) =>
  computeReadiness({
    checkins: [checkin()],
    workouts: benchLog,
    nutrition: {
      today: { intake: 0, protein: 0, ...today, goal: GOAL },
      yesterday: { intake: 0, protein: 0, ...yesterday, goal: GOAL },
    },
    today: TODAY,
  });

test('egyetlen beírt nasi nem alultápláltság', () => {
  const nothing = eaten({});
  const snack = eaten({ intake: 200, protein: 5 });
  assert.equal(snack.overall, nothing.overall);
  assert.equal(snack.components.find((c) => c.key === 'nutrition').present, false);
  assert.match(snack.confidenceNote, /étkezésnapló.*200.*2500/);
  assert.doesNotMatch(nothing.confidenceNote, /étkezésnapló/);
  assert.ok(
    eaten({ intake: 1200, protein: 60 }).overall < nothing.overall,
    'a valódi hiány számít',
  );
});

test('a mai, még tartó étkezés nem húzza le a pontszámot', () => {
  assert.equal(eaten({}, { intake: 1000, protein: 40 }).overall, eaten({}).overall);
});
