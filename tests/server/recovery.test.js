/**
 * Podium — a Recovery Engine unit-tesztjei
 * ----------------------------------------------
 * A beépített `node:test` futtatóval (`npm test`), nulla új függőséggel.
 * A motor tiszta függvényekből áll, ezért itt kitalált bemenetekkel a teljes
 * matematika ellenőrizhető — adatbázis és szerver nélkül.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  computeReadiness,
  sleepDurationScore,
  sleepScore,
  nutritionScore,
  epley1RM,
  estimate1RM,
  reduceWeight,
  formatDecimal,
  BASE_WEIGHTS,
} from '../../server/recovery.js';
import {
  resolveExerciseLoad,
  isAxialLift,
  MUSCLE_KEYS,
  normalizeName,
} from '../../server/muscles.js';

/* ---- Segédek a teszt-adatokhoz ---- */

const TODAY = '2026.03.15';

/** `n` nappal ezelőtti dátum a TODAY-hez képest, "ÉÉÉÉ.HH.NN" alakban. */
function dateAgo(n) {
  const d = new Date(2026, 2, 15);
  d.setDate(d.getDate() - n);
  const pad = (v) => String(v).padStart(2, '0');
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`;
}

const set = (reps, weight, rpe = 8, done = true) => ({
  reps: String(reps),
  weight: String(weight),
  rpe: String(rpe),
  done,
});

const workout = (ago, name, exercises) => ({
  id: ago,
  date: dateAgo(ago),
  name,
  exercises,
  planId: null,
});

const exercise = (name, sets, pr = false) => ({ name, pr, sets });

const fullCheckin = (overrides = {}) => ({
  date: TODAY,
  sleepHours: 8,
  sleepQuality: 4,
  energy: 4,
  stress: 2,
  mood: 4,
  hydration: 3,
  soreness: {},
  pain: {},
  ...overrides,
});

const NUTRITION_GOAL = { calories: 2900, protein: 170 };
const NUTRITION = {
  today: { intake: 0, protein: 0, goal: NUTRITION_GOAL },
  yesterday: { intake: 2900, protein: 170, goal: NUTRITION_GOAL },
};

const run = (overrides = {}) =>
  computeReadiness({
    checkins: [],
    workouts: [],
    nutrition: NUTRITION,
    weightLog: [{ kg: 80, date: TODAY }],
    catalog: [],
    today: TODAY,
    ...overrides,
  });

/* Naplózó felhasználó, aki MA nem végzett munkát: van edzés-előzménye (üres
   edzés), tehát a terhelés- és az izom-komponens JELEN VAN, de nulla
   terheléssel.

   Ez a helyes alapállapot minden olyan összehasonlításhoz, ami a terhelés
   HATÁSÁT méri. A motor ugyanis megkülönbözteti a „nem terhelted" (érvényes
   következtetés → 100) és a „nem tudunk róla semmit" (nincs adat → a
   komponens kimarad) esetet. Ha az alapállapotban nincs edzés-előzmény,
   akkor nem a terhelést mérnénk, hanem azt, hogy jelen van-e a komponens.

   Korábban a motor a hiányzó adatból is 100-at gyártott, ezért ez a
   különbség nem látszott — és egy vadonatúj fiók 100%-os készenlétet kapott. */
const restedLogger = (overrides = {}) =>
  run({
    checkins: [fullCheckin()],
    workouts: [workout(0, 'Pihenőnap', [])],
    ...overrides,
  });

/* ======================================================================
   Alvás
   ====================================================================== */

test('sleepDurationScore — trapéz alak a határpontokon', () => {
  assert.equal(sleepDurationScore(4), 0, '4 óra alatt nulla');
  assert.equal(sleepDurationScore(3), 0);
  assert.equal(sleepDurationScore(7.5), 1, '7.5 óránál éri el a maximumot');
  assert.equal(sleepDurationScore(9), 1, '9 óráig plató');
  assert.equal(sleepDurationScore(11), 0.85, 'túl sok alvás enyhén büntetve');
  assert.equal(sleepDurationScore(null), null, 'hiányzó adat nem nulla, hanem null');

  const mid = sleepDurationScore(5.75);
  assert.ok(mid > 0.49 && mid < 0.51, `4 és 7.5 között lineáris (kapott: ${mid})`);
});

test('sleepScore — 60/40 arány az időtartam és a minőség között', () => {
  const checkin = { sleepHours: 7.5, sleepQuality: 1 }; // idő 1.0, minőség 0.0
  assert.equal(sleepScore(checkin, []), 0.6);
});

test('sleepScore — alvásadósság legfeljebb 0.15-öt von le', () => {
  const debtDays = [
    { sleepHours: 5, daysAgo: 0 },
    { sleepHours: 5, daysAgo: 1 },
    { sleepHours: 5, daysAgo: 2 },
  ];
  const withDebt = sleepScore({ sleepHours: 5, sleepQuality: 3 }, debtDays);
  const withoutDebt = sleepScore({ sleepHours: 5, sleepQuality: 3 }, []);
  assert.ok(withDebt < withoutDebt, 'a felhalmozott adósság lehúzza a pontszámot');
  assert.ok(withoutDebt - withDebt <= 0.1500001, 'a levonás legfeljebb 0.15');
});

test('sleepScore — csak az egyik mező megadva is számol', () => {
  assert.equal(sleepScore({ sleepHours: 8, sleepQuality: null }, []), 1);
  assert.equal(sleepScore({ sleepHours: null, sleepQuality: 5 }, []), 1);
  assert.equal(sleepScore({ sleepHours: null, sleepQuality: null }, []), null);
});

/* ======================================================================
   Súly-újraosztás — a rendszer legfontosabb tulajdonsága
   ====================================================================== */

/* ======================================================================
   „Nincs adat" ≠ „tökéletes állapot"
   ----------------------------------------------------------------------
   A motor sokáig a SEMMIBŐL is 100-at gyártott: az izom- és a terhelés-
   komponens sosem volt null, adat hiányában „nincs károsodás" → 100. Egy
   vadonatúj fiók így 100%-os készenlétet kapott — a lehető legrosszabb
   irányba tévedve: pont az ismeretlen állapotú embernek mondta, hogy
   nyomhatja.
   ====================================================================== */

test('vadonatúj fiók: nincs pontszám, nem pedig tökéletes pontszám', () => {
  const empty = computeReadiness({
    checkins: [],
    workouts: [],
    nutrition: null,
    weightLog: [],
    catalog: [],
    today: TODAY,
  });
  assert.equal(empty.overall, null, 'semmiből nem gyártunk 100-at');
  assert.ok(
    empty.components.every((c) => !c.present),
    'egyetlen komponens sincs jelen — nincs mire alapozni',
  );
  assert.ok(
    empty.muscles.every((m) => m.known === false),
    'egyetlen izomcsoportról sem tudunk semmit',
  );
  assert.equal(empty.cns.readiness, null, 'a CNS sem „friss", hanem ismeretlen');
});

test('aki naplóz, annál a „régen edzettél" MÁR érvényes következtetés', () => {
  /* A különbség finom, de fontos: üres napló = nincs információ; naplózó
     felhasználó edzés nélküli napja = tényleg pihent. Az utóbbinál a 100
     helyes válasz. */
  const logger = run({ workouts: [workout(20, 'Régi', HARD_LEG_DAY)] });
  assert.ok(logger.overall !== null, 'van pontszám');
  const load = logger.components.find((c) => c.key === 'load');
  assert.ok(load.present, 'a terhelés-komponens jelen van');
  assert.equal(load.score, 100, 'három hét után a terhelés lecsengett');
});

test('csak check-in, edzés nélkül: a szubjektív komponensek adják a pontszámot', () => {
  const report = run({ checkins: [fullCheckin()] });
  const present = report.components
    .filter((c) => c.present)
    .map((c) => c.key)
    .sort();
  assert.deepEqual(
    present,
    ['nutrition', 'sleep', 'stress', 'energy', 'mood'].sort(),
    'a terhelés- és az izom-komponens hiányzik, mert nincs mire alapozni',
  );
  assert.ok(report.overall !== null);
});

test('a hiányzó komponensek súlya arányosan újraoszlik', () => {
  // Edzés-előzménnyel, hogy a terhelés- és az izom-komponens is jelen legyen.
  const report = restedLogger();
  const present = report.components.filter((c) => c.present);
  assert.equal(present.length, 7, 'teljes check-innel mind a hét komponens jelen van');
  const sum = present.reduce((acc, c) => acc + c.weight, 0);
  assert.ok(Math.abs(sum - 100) <= 1, `az effektív súlyok 100%-ra jönnek ki (kapott: ${sum})`);

  // HRV nélkül az alvás 0.25/0.95 ≈ 26.3%-ot kap
  const sleep = present.find((c) => c.key === 'sleep');
  assert.equal(sleep.weight, 26, 'az alvás a HRV súlyából is részesül');
});

test('részleges check-in — a pontszám kiszámolódik, a hiányzók jelölve', () => {
  const partial = fullCheckin({ stress: null, energy: null, hydration: null });
  const report = restedLogger({ checkins: [partial] });

  assert.ok(report.overall !== null, 'részleges adatból is van pontszám');
  assert.deepEqual(
    report.components.filter((c) => !c.present).map((c) => c.key),
    ['energy', 'stress'],
    'pontosan a meg nem adott komponensek hiányoznak',
  );
  assert.ok(report.checkin.missing.includes('stresszszint'));

  const weights = Object.fromEntries(report.components.map((c) => [c.key, c.weight]));
  assert.equal(weights.energy, 0);
  assert.equal(weights.stress, 0);
  const sum = Object.values(weights).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum - 100) <= 1, 'a maradék négy komponens újraosztva 100%');
});

test('check-in nélkül is ad pontszámot, de jelzi a hiányt', () => {
  assert.equal(run().overall, null, 'a táplálkozás egymagában kevés a pontszámhoz');
  const report = run({ workouts: [workout(2, 'Láb', HARD_LEG_DAY)] });
  assert.equal(report.checkin.present, false);
  assert.ok(report.overall !== null, 'az edzésnaplóból és a táplálkozásból számol');
  assert.equal(report.confidence, 'low');
  assert.match(report.confidenceNote, /check-in/i);
});

test('a bázissúlyok között nincs HRV — nem teszünk kitalált értéket a képletbe', () => {
  assert.equal(BASE_WEIGHTS.hrv, undefined);
  const sum = Object.values(BASE_WEIGHTS).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum - 0.95) < 1e-9, 'a hét implementált komponens 0.95-öt tesz ki');
});

/* ======================================================================
   Terhelés és csillapítás
   ====================================================================== */

const HARD_LEG_DAY = [
  exercise('Guggolás', [set(5, 140, 9), set(5, 140, 9), set(5, 140, 9), set(5, 140, 9)]),
];

test('a friss edzésterhelés csökkenti a készenlétet', () => {
  const rested = restedLogger();
  const trained = run({ checkins: [fullCheckin()], workouts: [workout(0, 'Láb', HARD_LEG_DAY)] });
  assert.ok(trained.overall < rested.overall, 'egy kemény mai edzés után alacsonyabb a pontszám');
});

test('a terhelés hatása exponenciálisan csillapodik — a régebbi edzés kevesebbet számít', () => {
  const today = run({ checkins: [fullCheckin()], workouts: [workout(0, 'Láb', HARD_LEG_DAY)] });
  const threeDaysAgo = run({
    checkins: [fullCheckin()],
    workouts: [workout(3, 'Láb', HARD_LEG_DAY)],
  });
  assert.ok(threeDaysAgo.overall > today.overall, '3 nappal későbbre már visszaépült');

  const quadsToday = today.muscles.find((m) => m.key === 'quads').readiness;
  const quadsLater = threeDaysAgo.muscles.find((m) => m.key === 'quads').readiness;
  assert.ok(
    quadsLater > quadsToday + 15,
    `a quadriceps érdemben regenerálódott (${quadsToday}% → ${quadsLater}%)`,
  );
});

test('a be nem pipált szettek nem terhelnek', () => {
  const planned = [exercise('Guggolás', [set(5, 140, 9, false), set(5, 140, 9, false)])];
  const report = run({ checkins: [fullCheckin()], workouts: [workout(0, 'Láb', planned)] });
  const rested = restedLogger();
  assert.equal(report.overall, rested.overall, 'csak a teljesített szett számít terhelésnek');
});

/* ---- Szett-típusok (bemelegítő / munkasorozat / drop set) ----
   A típus a naplóban választható mező; a motor korábban NEM ismerte, ezért
   minden bepipált sort teljes munkasorozatnak vett. A felület viszont MINDEN
   gyakorlat első sorát bemelegítőnek állítja, tehát ez gyakorlatonként egy
   fantom munkasorozatot jelentett az izomkárosodásban. */

const typedSet = (type, reps, weight, rpe = 8) => ({ ...set(reps, weight, rpe), type });

const quadsOf = (report) => report.muscles.find((m) => m.key === 'quads').readiness;

test('a bemelegítő szett nem okoz izomkárosodást', () => {
  const rested = restedLogger();
  const warmupOnly = run({
    checkins: [fullCheckin()],
    workouts: [workout(0, 'Láb', [exercise('Guggolás', [typedSet('warmup', 8, 60, 5)])])],
  });
  assert.equal(quadsOf(warmupOnly), quadsOf(rested), 'a bemelegítés nem terheli az izmot');
});

test('a bemelegítő tonnatömege ettől még beleszámít a szisztémás terhelésbe', () => {
  const rested = restedLogger();
  const warmupOnly = run({
    checkins: [fullCheckin()],
    workouts: [workout(0, 'Láb', [exercise('Guggolás', [typedSet('warmup', 8, 60, 5)])])],
  });
  const loadOf = (report) => report.components.find((c) => c.key === 'load').score;
  assert.ok(
    loadOf(warmupOnly) < loadOf(rested),
    'elvégzett munka, tehát a terhelés-komponens látja',
  );
});

test('a drop set fél munkasorozatnyi izomkárosodást ad', () => {
  const base = [typedSet('work', 5, 140, 9)];
  const oneWork = run({
    checkins: [fullCheckin()],
    workouts: [workout(0, 'Láb', [exercise('Guggolás', base)])],
  });
  const withDrop = run({
    checkins: [fullCheckin()],
    workouts: [workout(0, 'Láb', [exercise('Guggolás', [...base, typedSet('drop', 5, 140, 9)])])],
  });
  const withSecondWork = run({
    checkins: [fullCheckin()],
    workouts: [workout(0, 'Láb', [exercise('Guggolás', [...base, typedSet('work', 5, 140, 9)])])],
  });
  assert.ok(quadsOf(withDrop) < quadsOf(oneWork), 'a drop set valódi többletkárosodás');
  assert.ok(
    quadsOf(withDrop) > quadsOf(withSecondWork),
    'de kevesebb, mint egy friss munkasorozat',
  );
});

test('a típus nélküli (régi) szettek továbbra is teljes munkasorozatnak számítanak', () => {
  const legacy = run({
    checkins: [fullCheckin()],
    workouts: [workout(0, 'Láb', [exercise('Guggolás', [set(5, 140, 9)])])],
  });
  const typed = run({
    checkins: [fullCheckin()],
    workouts: [workout(0, 'Láb', [exercise('Guggolás', [typedSet('work', 5, 140, 9)])])],
  });
  assert.equal(quadsOf(legacy), quadsOf(typed), 'a szett-típusok előtti napló nem értékelődik le');
});

/* ======================================================================
   Izomcsoport-readiness
   ====================================================================== */

test('a lábnap a lábat terheli, a mellet nem', () => {
  const report = run({ checkins: [fullCheckin()], workouts: [workout(0, 'Láb', HARD_LEG_DAY)] });
  const byKey = Object.fromEntries(report.muscles.map((m) => [m.key, m.readiness]));

  assert.ok(byKey.quads < 70, `a quadriceps lemegy (kapott: ${byKey.quads}%)`);
  assert.ok(byKey.glutes < 90, 'a farizom is kap terhelést');
  assert.equal(byKey.chest, 100, 'a mell érintetlen marad');
  assert.equal(byKey.biceps, 100, 'a bicepsz érintetlen marad');
  assert.equal(byKey.triceps, 100, 'a tricepsz érintetlen marad');
});

test('a teljes lábnap sokkal jobban leviszi a csoportot, mint négy guggolás-szett', () => {
  const fullLegDay = [
    exercise('Guggolás', [set(5, 140, 9), set(5, 140, 9), set(5, 140, 9), set(5, 140, 9)]),
    exercise('Lábtolás', [set(10, 200, 8), set(10, 200, 8), set(10, 200, 8)]),
    exercise('Kitörés', [set(10, 40, 8), set(10, 40, 8), set(10, 40, 8)]),
  ];
  const heavy = run({ checkins: [fullCheckin()], workouts: [workout(0, 'Láb', fullLegDay)] });
  const light = run({ checkins: [fullCheckin()], workouts: [workout(0, 'Láb', HARD_LEG_DAY)] });

  const quadsOf = (report) => report.muscles.find((m) => m.key === 'quads').readiness;
  assert.ok(quadsOf(heavy) < 35, `tíz szett után a quadriceps padlón (kapott: ${quadsOf(heavy)}%)`);
  assert.ok(quadsOf(heavy) < quadsOf(light) - 20, 'a volumen érdemben számít');
});

test('a saját testsúlyos munka is terhel izmot, súly beírása nélkül is', () => {
  const bodyweight = [exercise('Húzódzkodás', [set(10, 0), set(10, 0), set(10, 0), set(8, 0)])];
  const report = run({ checkins: [fullCheckin()], workouts: [workout(0, 'Hát', bodyweight)] });
  const back = report.muscles.find((m) => m.key === 'back');
  assert.ok(back.readiness < 80, `a húzódzkodás leviszi a hátat (kapott: ${back.readiness}%)`);
});

test('mind a tizenkét izomcsoportra ad értéket', () => {
  const report = run({ checkins: [fullCheckin()] });
  assert.deepEqual(
    report.muscles.map((m) => m.key),
    MUSCLE_KEYS,
  );
  assert.ok(report.muscles.every((m) => Number.isInteger(m.readiness)));
});

test('a szubjektív izomláz lehúzza a csoport pontszámát', () => {
  const sore = fullCheckin({ soreness: { chest: 10 } });

  // Naplózott terhelés mellett a modell és az érzet közül a ROSSZABB dönt.
  const withLoad = run({
    checkins: [sore],
    workouts: [workout(1, 'Mell', [exercise('Fekvenyomás', [set(8, 80), set(8, 80), set(8, 80)])])],
  });
  const chestBlend = withLoad.muscles.find((m) => m.key === 'chest');
  assert.equal(chestBlend.readiness, 0, 'a naplózott terhelés nem tompítja a maximális izomlázat');
  assert.equal(chestBlend.source, 'blend', 'a modell és az érzet együtt adta');

  /* Ha NINCS naplózott terhelés a csoporton, a modell „100% friss" válasza
     nem tudás, hanem az információ HIÁNYA — ilyenkor nem nyomhatja el a
     felhasználó saját jelzését. A régi motorban ez valódi hiba volt: a fix
     0.6-os modell-súly miatt az 5/5-ös izomláz is csak 60%-ig vitt le. */
  const reportedOnly = run({ checkins: [sore] });
  const chestReported = reportedOnly.muscles.find((m) => m.key === 'chest');
  assert.equal(chestReported.source, 'reported', 'a modellnek nincs mire alapoznia');
  assert.equal(chestReported.readiness, 0, 'a maximális izomláz nem tompul 60%-ra');

  assert.equal(reportedOnly.muscles.find((m) => m.key === 'back').source, 'model');
});

test('az enyhe izomláz nem emeli a fáradt izom pontszámát', () => {
  const workouts = [workout(0, 'Láb', HARD_LEG_DAY)];
  const quadsOf = (soreness) =>
    run({ checkins: [fullCheckin({ soreness })], workouts }).muscles.find((m) => m.key === 'quads')
      .readiness;
  const modelled = quadsOf({});
  assert.ok(modelled < 90, `a lábnap fáraszt (kapott: ${modelled}%)`);
  assert.equal(quadsOf({ quads: 1 }), modelled);
});

test('a soft-min átlag miatt egyetlen tönkrement csoport is látszik az összesítőn', () => {
  const clean = restedLogger();
  const oneSore = restedLogger({ checkins: [fullCheckin({ soreness: { quads: 10 } })] });
  const muscleOf = (report) => report.components.find((c) => c.key === 'muscle').score;
  assert.ok(muscleOf(oneSore) < muscleOf(clean) - 5, 'nem mosódik el tizenkét csoport átlagában');
});

/* ======================================================================
   Fájdalom-sapka
   ====================================================================== */

test('fájdalom-sapka: a csoport 30%-ra korlátozva, a teljes pontszám 45-re', () => {
  const report = run({ checkins: [fullCheckin({ pain: { hamstrings: 8 } })] });

  const hamstrings = report.muscles.find((m) => m.key === 'hamstrings');
  assert.ok(
    hamstrings.readiness <= 30,
    `a fájó csoport sapkázva (kapott: ${hamstrings.readiness}%)`,
  );
  assert.ok(report.overall <= 45, `a teljes készenlét sapkázva (kapott: ${report.overall})`);
  assert.ok(
    report.caps.some((text) => /fájdalm/i.test(text)),
    'a sapka indoklása szerepel a riportban',
  );
});

test('a fájó izmot terhelő gyakorlat „kerüld ma" ajánlást kap', () => {
  const workouts = [
    workout(2, 'Láb', HARD_LEG_DAY),
    workout(6, 'Láb', HARD_LEG_DAY),
    workout(10, 'Láb', HARD_LEG_DAY),
  ];
  const report = run({ checkins: [fullCheckin({ pain: { quads: 9 } })], workouts });
  const squat = report.exercises.find((e) => e.name === 'Guggolás');
  assert.ok(squat, 'a guggolás szerepel az ajánlások között');
  assert.equal(squat.verdict, 'avoid');
  assert.equal(squat.painBlocked, true);
});

test('rossz közérzet-sapka', () => {
  const report = run({ checkins: [fullCheckin({ mood: 1 })] });
  assert.ok(report.overall <= 40, `beteg napon a készenlét 40 alatt (kapott: ${report.overall})`);
});

/* ======================================================================
   Szubjektív jelzések — közérzet, padló-sapka, a „mi húz vissza"
   ====================================================================== */

test('a közérzet a teljes skálán számít, nem csak az 1-es értéknél', () => {
  // Korábban a mood nem volt a súlyok között: 2 és 5 között pontosan
  // ugyanazt a pontszámot adta, 1-ről 2-re viszont 40-ről 89-re ugrott.
  const scoreAt = (mood) => restedLogger({ checkins: [fullCheckin({ mood })] }).overall;
  assert.ok(scoreAt(2) < scoreAt(3), `2 → 3 javít (${scoreAt(2)} vs ${scoreAt(3)})`);
  assert.ok(scoreAt(3) < scoreAt(5), `3 → 5 javít (${scoreAt(3)} vs ${scoreAt(5)})`);

  const mood = restedLogger({ checkins: [fullCheckin({ mood: 5 })] }).components.find(
    (c) => c.key === 'mood',
  );
  assert.ok(mood, 'a közérzet komponensként is látszik');
  assert.equal(mood.present, true);
  assert.equal(mood.score, 100);
});

test('hiányzó közérzet nem torzít — a súlya szétoszlik, mint minden hiányzó adaté', () => {
  const report = restedLogger({ checkins: [fullCheckin({ mood: null })] });
  const mood = report.components.find((c) => c.key === 'mood');
  assert.equal(mood.present, false);
  assert.equal(mood.weight, 0);
});

test('szubjektív padló: alacsony energia ÉS magas stressz mellett max 40, pihent izommal is', () => {
  const report = restedLogger({ checkins: [fullCheckin({ energy: 1, stress: 5, mood: 3 })] });
  assert.ok(report.overall <= 40, `a pihent izom nem húzhatja fel (kapott: ${report.overall})`);
  assert.ok(
    report.caps.some((text) => /energia.*stressz/i.test(text)),
    'az indoklás a sapkák között van',
  );
});

test('szubjektív padló: a határ alatt nem lép életbe', () => {
  for (const [energy, stress] of [
    [3, 5],
    [1, 3],
  ]) {
    const report = restedLogger({ checkins: [fullCheckin({ energy, stress })] });
    assert.ok(
      !report.caps.some((text) => /energia.*stressz/i.test(text)),
      `energia ${energy}, stressz ${stress}: nincs padló-sapka`,
    );
  }
});

test('a riport megnevezi a leggyengébb jelen lévő komponenst', () => {
  const report = restedLogger({ checkins: [fullCheckin({ energy: 1, stress: 3 })] });
  assert.equal(report.limiting.key, 'energy');
  assert.equal(report.limiting.label, 'Energiaszint');
  assert.equal(report.limiting.score, 0);
});

test('sapkás napon a gyakorlat-ajánlás sem lehet jobb az összesítettnél', () => {
  // Egy hét pihenő után a guggolás magában friss (≥ 80, lásd a küszöb-tesztet)
  // — de 1-es közérzet mellett a nap maga korlátozott.
  const report = run({
    checkins: [fullCheckin({ mood: 1 })],
    workouts: [workout(7, 'Láb', HARD_LEG_DAY)],
  });
  const squat = report.exercises.find((e) => e.name === 'Guggolás');
  assert.ok(squat, 'a guggolás szerepel az ajánlások között');
  assert.ok(
    squat.readiness <= report.overall,
    `a gyakorlat (${squat.readiness}) nem lehet az összesített (${report.overall}) fölött`,
  );
  assert.ok(
    !['pr', 'strong', 'normal'].includes(squat.verdict),
    `nincs teljes intenzitás (kapott: ${squat.verdict})`,
  );
});

test('a korlát a gyakorlatokra akkor is áll, ha a nap eleve alatta van', () => {
  // Az összesített itt már levágás nélkül is 40 alatt van, tehát a `caps` üres.
  const report = run({
    checkins: [fullCheckin({ sleepHours: 4, sleepQuality: 1, energy: 1, stress: 5, mood: 1 })],
    workouts: [workout(7, 'Láb', HARD_LEG_DAY)],
    nutrition: null,
  });
  assert.deepEqual(report.caps, [], 'nem volt mit levágni');
  assert.ok(report.dayLimits.length > 0, 'a korlát mégis fennáll');
  const squat = report.exercises.find((e) => e.name === 'Guggolás');
  assert.ok(
    squat.readiness <= report.overall,
    `a gyakorlat (${squat.readiness}) nem lehet az összesített (${report.overall}) fölött`,
  );
  assert.equal(squat.verdict, 'skip');
});

/* ======================================================================
   Gyakorlat-ajánlások
   ====================================================================== */

test('a fő emelés egyetlen alkalom után is kap ajánlást, az egyéb gyakorlat nem', () => {
  const workouts = [
    workout(4, 'Vegyes', [
      exercise('Guggolás', [set(5, 100)]),
      exercise('Oldalemelés', [set(12, 12)]),
    ]),
  ];
  const report = run({ checkins: [fullCheckin()], workouts });
  const names = report.exercises.map((e) => e.name);
  assert.ok(names.includes('Guggolás'), 'fő emelés: 1 alkalom is elég');
  assert.ok(!names.includes('Oldalemelés'), 'egyéb gyakorlathoz 3 alkalom kell');
});

test('az ajánlási küszöbök konkrét edzésdöntést adnak', () => {
  const report = run({ checkins: [fullCheckin()], workouts: [workout(7, 'Láb', HARD_LEG_DAY)] });
  const squat = report.exercises.find((e) => e.name === 'Guggolás');
  assert.ok(squat.readiness >= 80, 'egy hét pihenő után friss');
  assert.ok(['normal', 'strong', 'pr'].includes(squat.verdict));
  assert.ok(typeof squat.text === 'string' && squat.text.length > 0, 'van szöveges ajánlás');
  assert.ok(
    'loadDelta' in squat && 'volumeDelta' in squat,
    'a kimenet szerkezetes, nem csak szöveg',
  );
});

test('a friss kemény edzés után a gyakorlat volumen-vágást kap', () => {
  const workouts = [
    workout(0, 'Láb', HARD_LEG_DAY),
    workout(1, 'Láb', HARD_LEG_DAY),
    workout(2, 'Láb', HARD_LEG_DAY),
  ];
  const report = run({ checkins: [fullCheckin()], workouts });
  const squat = report.exercises.find((e) => e.name === 'Guggolás');
  assert.ok(
    ['trim', 'reduce', 'skip'].includes(squat.verdict),
    `három egymást követő lábnap után könnyítés kell (kapott: ${squat.verdict})`,
  );
});

/* ======================================================================
   CNS
   ====================================================================== */

test('a nehéz, magas RPE-s axiális emelés jobban terheli az idegrendszert, mint az izolációs munka', () => {
  const heavy = run({
    checkins: [fullCheckin()],
    workouts: [
      workout(0, 'Erő', [
        exercise('Felhúzás', [set(3, 180, 10), set(3, 180, 10), set(3, 180, 10)], true),
      ]),
    ],
  });
  const light = run({
    checkins: [fullCheckin()],
    workouts: [
      workout(0, 'Izoláció', [
        exercise('Bicepsz hajlítás', [set(12, 20, 7), set(12, 20, 7), set(12, 20, 7)]),
      ]),
    ],
  });
  assert.ok(
    heavy.cns.readiness < light.cns.readiness - 10,
    `a nehéz felhúzás jobban viszi a CNS-t (${heavy.cns.readiness}% vs ${light.cns.readiness}%)`,
  );
});

test('a rossz alvás lehúzza a CNS-t azonos edzésterhelés mellett', () => {
  const workouts = [workout(1, 'Erő', HARD_LEG_DAY)];
  const slept = run({ checkins: [fullCheckin({ sleepHours: 8.5, sleepQuality: 5 })], workouts });
  const tired = run({ checkins: [fullCheckin({ sleepHours: 4.5, sleepQuality: 1 })], workouts });
  assert.ok(
    tired.cns.readiness < slept.cns.readiness,
    'az alvás közvetlenül hat az idegrendszerre',
  );
});

/* ======================================================================
   Táplálkozás
   ====================================================================== */

test('nutritionScore — az alultápláltság büntetve, a többlet nem', () => {
  const goal = { calories: 3000, protein: 150 };
  const full = nutritionScore({ intake: 3000, protein: 150, goal }, null, 80);
  const over = nutritionScore({ intake: 4000, protein: 200, goal }, null, 80);
  const under = nutritionScore({ intake: 1500, protein: 75, goal }, null, 80);

  assert.equal(full, 1);
  assert.equal(over, 1, 'a többlet nem ad extra pontot, de nem is büntet');
  assert.ok(under < 0.6, 'a fél adag érdemben lehúz');
});

test('a naplózatlan táplálkozás nem számít alultápláltságnak', () => {
  const unlogged = {
    today: { intake: 0, protein: 0, goal: NUTRITION_GOAL },
    yesterday: { intake: 0, protein: 0, goal: NUTRITION_GOAL },
  };
  const report = run({ checkins: [fullCheckin({ hydration: null })], nutrition: unlogged });
  const nutrition = report.components.find((c) => c.key === 'nutrition');
  assert.equal(nutrition.present, false, 'üres napló → a komponens kimarad, nem 0 pontot ér');
  assert.equal(nutrition.weight, 0, 'a súlya újraoszlik a többi komponensen');
});

test('a MAI hiányos folyadék nem húzza le a pontszámot — a tegnapi a mérvadó', () => {
  /* A Táplálkozás oldal vízmérője napközben, kortyonként írja a folyadék-mezőt.
     Délelőtt ez szükségszerűen töredék — ha a motor ezt olvasná, egyetlen
     rögzített pohár víz kimerültségnek látszana. Ugyanaz a csapda, mint a
     „nincs adat ≠ tökéletes állapot", csak a másik irányba. */
  const unlogged = {
    today: { intake: 0, protein: 0, goal: NUTRITION_GOAL },
    yesterday: { intake: 0, protein: 0, goal: NUTRITION_GOAL },
  };

  // Friss fiók: csak a mai, töredék folyadék van meg, tegnapról semmi.
  const csakMaiViz = run({
    checkins: [
      {
        date: TODAY,
        sleepHours: null,
        sleepQuality: null,
        energy: null,
        stress: null,
        mood: null,
        hydration: 0.25,
        soreness: {},
        pain: {},
      },
    ],
    nutrition: unlogged,
  });
  const komponens = csakMaiViz.components.find((c) => c.key === 'nutrition');
  assert.equal(komponens.present, false, 'a mai töredék folyadék nem alap — a komponens kimarad');

  // Tegnapi TELJES folyadék viszont beszámít: az a nap már lezárult.
  const tegnapiViz = run({
    checkins: [
      fullCheckin({ hydration: 0.25 }),
      fullCheckin({ date: dateAgo(1), hydration: 2.64 }),
    ],
    nutrition: unlogged,
  });
  const tegnapi = tegnapiViz.components.find((c) => c.key === 'nutrition');
  assert.equal(tegnapi.present, true, 'a tegnapi teljes nap már mérhető');
  assert.equal(tegnapi.score, 100, 'a célt elért tegnapi folyadék teljes pontot ér');
});

test('a folyadék a víznaplóból jön: tegnapi check-in nélkül is beszámít', () => {
  /* A víznapló az egyetlen forrás (nutrition.hydration). Egy korty már nem
     hoz létre check-in sort, tehát a motornak check-in nélküli napon is
     látnia kell a tegnap megivott vizet. */
  const unlogged = {
    today: { intake: 0, protein: 0, goal: NUTRITION_GOAL },
    yesterday: { intake: 0, protein: 0, goal: NUTRITION_GOAL },
    hydration: { today: 0.25, yesterday: 2.64 },
  };
  const report = run({ checkins: [fullCheckin({ hydration: null })], nutrition: unlogged });
  const nutrition = report.components.find((c) => c.key === 'nutrition');
  assert.equal(nutrition.present, true, 'a tegnapi víz check-in sor nélkül is mérhető');
  assert.equal(nutrition.score, 100);
});

test('a tegnapi bevitel a mérvadó — reggel a mai étkezések még előtted vannak', () => {
  const goodYesterday = run({ checkins: [fullCheckin({ hydration: null })], nutrition: NUTRITION });
  const badYesterday = run({
    checkins: [fullCheckin({ hydration: null })],
    nutrition: {
      today: { intake: 2900, protein: 170, goal: NUTRITION_GOAL },
      yesterday: { intake: 900, protein: 40, goal: NUTRITION_GOAL },
    },
  });
  const scoreOf = (report) => report.components.find((c) => c.key === 'nutrition').score;
  assert.equal(scoreOf(goodYesterday), 100);
  assert.ok(
    scoreOf(badYesterday) < 50,
    'a tegnapi hiány akkor is látszik, ha ma már rendben eszik',
  );
});

test('nutritionScore — hidratáció testsúlyra skálázva, hiányában újraosztva', () => {
  const goal = { calories: 3000, protein: 150 };
  assert.equal(
    nutritionScore({ intake: 3000, protein: 150, goal }, 2.64, 80),
    1,
    '80 kg-hoz 2.64 l a cél',
  );
  const dry = nutritionScore({ intake: 3000, protein: 150, goal }, 0, 80);
  assert.ok(dry < 1 && dry >= 0.79, 'a hiányzó folyadék a 20%-nyi súlyát viszi');
  assert.equal(nutritionScore(null, null, 80), null, 'adat híján null, nem 0');
});

test('nutritionScore — az edző által kitűzött víz-cél felülírja a testsúlyos képletet', () => {
  const goal = { calories: 3000, protein: 150 };
  // 2,64 l a képlet szerint teli lenne, de az edző 4 litert kért
  const partial = nutritionScore({ intake: 3000, protein: 150, goal }, 2.64, 80, 4);
  assert.ok(partial < 1, 'a 4 literes célhoz képest a 2,64 l kevés');
  assert.equal(nutritionScore({ intake: 3000, protein: 150, goal }, 4, 80, 4), 1);
});

/* ======================================================================
   e1RM és izom-leképezés
   ====================================================================== */

test('epley1RM — RIR-korrekcióval', () => {
  assert.equal(epley1RM(1, 100, 10), 100, 'RPE 10-es szingli maga az 1RM');
  assert.ok(
    epley1RM(5, 100, 8) > epley1RM(5, 100, 10),
    'a tartalékkal végzett szett magasabb 1RM-et jelez',
  );
  assert.equal(epley1RM(0, 100, 8), null);
  assert.equal(epley1RM(5, 0, 8), null);
});

test('a katalógus load-súlyai és a kulcsszavas fallback is 1-re normalizálódnak', () => {
  const catalog = [{ name: 'Guggolás', load: { quads: 5, glutes: 3, core: 2 } }]; // szándékosan nem 1 az összeg
  const fromCatalog = resolveExerciseLoad('Guggolás', catalog);
  assert.ok(Math.abs(Object.values(fromCatalog).reduce((a, b) => a + b, 0) - 1) < 1e-9);
  assert.equal(fromCatalog.quads, 0.5);

  const fromKeyword = resolveExerciseLoad('sumo felhúzás', []);
  assert.ok(Math.abs(Object.values(fromKeyword).reduce((a, b) => a + b, 0) - 1) < 1e-9);
  assert.ok(fromKeyword.hamstrings > 0 && fromKeyword.back > 0);

  assert.deepEqual(
    resolveExerciseLoad('Trambulin ugrálás', []),
    {},
    'ismeretlen név nem terhel hamisan izmot',
  );
});

/* A katalógus-keresés név-index mögé került (muscles.js → catalogLoadIndex),
   mert a korábbi lineáris catalog.find() adta a /api/dashboard idejének 90%-át.
   Az index néhány finom viselkedést örökölt a find()-tól — ezek itt vannak
   rögzítve, hogy egy későbbi átírás ne csendben változtassa meg őket. */
test('a katalógus név-indexe a lineáris keresés viselkedését őrzi', () => {
  const catalog = [
    { name: 'Guggolás', load: { quads: 1 } },
    { name: 'guggolas', load: { chest: 1 } }, // ugyanaz normalizálva
    { name: 'Rossz sor', load: { nincsilyen: 1 } }, // érvénytelen izomkulcs
    { name: '', load: { back: 1 } }, // névtelen sor
  ];

  assert.deepEqual(
    resolveExerciseLoad('Guggolás', catalog),
    { quads: 1 },
    'névütközésnél az ELSŐ sor nyer (a kurált sorok állnak elöl)',
  );
  assert.deepEqual(
    resolveExerciseLoad('  GUGGOLÁS  ', catalog),
    { quads: 1 },
    'a keresés ékezet-, kisbetű- és szóköz-független',
  );

  // Érvénytelen load esetén a kulcsszavas rétegre esünk vissza — NEM a
  // következő azonos nevű sorra, és nem is üres eredményre.
  assert.deepEqual(
    resolveExerciseLoad('Rossz sor', catalog),
    {},
    'érvénytelen load + nem illeszkedő kulcsszó → üres',
  );
  assert.ok(
    resolveExerciseLoad('Fekvenyomás', catalog).chest > 0,
    'a katalógusban nem szereplő név a kulcsszavas réteget kapja',
  );

  // Ugyanaz a katalógus-tömb kétszer: az index gyorsítótárazva van, de az
  // eredmény nem változhat a második hívásra.
  assert.deepEqual(
    resolveExerciseLoad('Guggolás', catalog),
    resolveExerciseLoad('Guggolás', catalog),
    'a cache-elt index ugyanazt adja',
  );

  // Két KÜLÖNBÖZŐ katalógus nem keveredhet össze egymás indexével.
  const other = [{ name: 'Guggolás', load: { core: 1 } }];
  assert.deepEqual(
    resolveExerciseLoad('Guggolás', other),
    { core: 1 },
    'katalógusonként külön index',
  );
  assert.deepEqual(
    resolveExerciseLoad('Guggolás', catalog),
    { quads: 1 },
    'az első katalógus indexe érintetlen marad',
  );
});

test('az ismeretlen nevű gyakorlat is számít az általános terhelésbe', () => {
  const rested = restedLogger();
  const unknown = run({
    checkins: [fullCheckin()],
    workouts: [
      workout(0, 'Vegyes', [
        exercise('Trambulin ugrálás', [set(10, 100), set(10, 100), set(10, 100)]),
      ]),
    ],
  });
  assert.ok(
    unknown.overall < rested.overall,
    'a terhelés-komponens akkor is látja, ha az izom ismeretlen',
  );
  assert.ok(
    unknown.muscles.every((m) => m.readiness === 100),
    'de egyetlen izomcsoportot sem terhel',
  );
});

test('isAxialLift', () => {
  assert.equal(isAxialLift('Guggolás'), true);
  assert.equal(isAxialLift('felhuzas'), true);
  assert.equal(isAxialLift('Oldalemelés'), false);
});

/* ======================================================================
   Megbízhatóság — „nincs elég adat" őszintén
   ====================================================================== */

test('kevés előzménnyel alacsony a megbízhatóság', () => {
  const report = run({ checkins: [fullCheckin()] });
  assert.equal(report.confidence, 'low');
  assert.equal(report.meta.historyDays, 0);
});

test('elég előzménnyel és check-innel magas a megbízhatóság', () => {
  const workouts = Array.from({ length: 8 }, (_, i) =>
    workout(i * 2 + 1, 'Edzés', [exercise('Fekvenyomás', [set(8, 80), set(8, 80), set(8, 80)])]),
  );
  const checkins = Array.from({ length: 10 }, (_, i) => fullCheckin({ date: dateAgo(i) }));
  const report = run({ checkins, workouts });
  assert.equal(report.confidence, 'high');
  assert.match(report.confidenceNote, /saját előzményedhez/i);
});

test('a jövőbeli dátumú edzés nem torzítja a számítást', () => {
  /* Itt SZÁNDÉKOSAN a „nincs edzés-előzmény" alapállapot: azt állítjuk, hogy
     egy jövőbeli dátumú sor teljesen inert — még „naplózó felhasználóvá" sem
     tesz, tehát a komponensek meglétét sem billenti át. */
  const rested = run({ checkins: [fullCheckin()] });
  const withFuture = run({
    checkins: [fullCheckin()],
    workouts: [workout(-3, 'Jövőbeli', HARD_LEG_DAY)],
  });
  assert.equal(withFuture.overall, rested.overall);
});

/* ======================================================================
   A riport alakja
   ====================================================================== */

test('a riport minden felület által várt mezőt tartalmaz', () => {
  const report = run({ checkins: [fullCheckin()], workouts: [workout(1, 'Láb', HARD_LEG_DAY)] });

  assert.ok(report.overall >= 0 && report.overall <= 100);
  assert.ok(['low', 'medium', 'high'].includes(report.confidence));
  assert.equal(report.components.length, 7);
  assert.ok(
    report.limiting && report.components.some((c) => c.key === report.limiting.key),
    'a „mi húz vissza" egy létező komponensre mutat',
  );
  assert.equal(report.muscles.length, 12);
  assert.ok(typeof report.cns.readiness === 'number');
  assert.ok(Array.isArray(report.exercises));
  assert.deepEqual(Object.keys(report.recovery), ['sleep', 'fatigue', 'soreness']);
  assert.equal(report.recovery.sleep, '8 óra');
});

test('check-in nélkül a regenerációs sorok nem találnak ki alvásadatot', () => {
  const report = run();
  assert.equal(report.recovery.sleep, '—');
});

test('check-in van, edzés és jelzett izomláz nincs: az izomláz sora „Nincs", nem „—"', () => {
  assert.equal(run({ checkins: [fullCheckin()] }).recovery.soreness, 'Nincs');
  assert.equal(run().recovery.soreness, '—', 'check-in nélkül továbbra sem találunk ki semmit');
});

test('M3: check-in nélkül az izomláz „—" edzés-előzménnyel is (a modell becslése nem bemondott adat)', () => {
  const workouts = [
    workout(5, 'Láb', [exercise('Guggolás', [set(5, 100), set(5, 100), set(5, 100)])]),
  ];
  assert.equal(run({ workouts }).recovery.soreness, '—');
  // A fáradtság marad: az tényleg a naplóból számolt érték
  assert.notEqual(run({ workouts }).recovery.fatigue, '—');
  // Check-innel a modell-alapú szöveg megmarad
  assert.notEqual(run({ workouts, checkins: [fullCheckin()] }).recovery.soreness, '—');
});

/* ======================================================================
   Izomláz skála (0–10)
   ====================================================================== */

test('a 10-es izomláz nullázza a szubjektív komponenst (1–10-es skála)', () => {
  const report = restedLogger({
    checkins: [fullCheckin({ soreness: { chest: 10 } })],
  });
  const chest = report.muscles.find((m) => m.key === 'chest');
  assert.equal(chest.readiness, 0);
});

test('a régi skála maximuma (5) már csak félúton van', () => {
  const report = restedLogger({
    checkins: [fullCheckin({ soreness: { chest: 5 } })],
  });
  const chest = report.muscles.find((m) => m.key === 'chest');
  assert.equal(chest.readiness, 50);
});

/* ======================================================================
   Kardió: szesszió-RPE terhelés (kalibrálva 2026-09-17)
   A kalibráció horgonya: 1 AU = 0,02 t, vagyis 90 perc „Magas" (5) futás =
   450 AU = 9 t — ugyanannyi, mint egy 9 tonnás súlyzós nap RPE 8-on.
   ====================================================================== */

const cardio = (minutes, intensity, done = true, name = 'Futópad') => ({
  name,
  pr: false,
  logMode: 'duration',
  sets: [{ duration: String(minutes * 60), intensity, weight: '', done }],
});

const loadScore = (report) => report.components.find((c) => c.key === 'load').score;

test('a kemény futóedzés TERHEL — korábban a motor nullát látott belőle', () => {
  const rested = restedLogger();
  const ran = restedLogger({ workouts: [workout(0, 'Futás', [cardio(60, 'high')])] });
  assert.equal(loadScore(rested), 100);
  assert.ok(loadScore(ran) < 100, `a terhelés-komponens leesett (${loadScore(ran)})`);
  assert.ok(ran.overall < rested.overall, 'és vele az összesített készenlét is');
});

test('kalibráció: 90 perc „Magas" futás = egy 9 tonnás súlyzós nap', () => {
  const lifting = restedLogger({
    workouts: [workout(0, 'Erő', [exercise('Guggolás', Array(9).fill(set(5, 200, 8)))])],
  });
  const running = restedLogger({ workouts: [workout(0, 'Futás', [cardio(90, 'high')])] });
  assert.equal(loadScore(running), loadScore(lifting));
});

test('a terhelés az intenzitással és az idővel is nő', () => {
  const scores = ['veryLow', 'low', 'moderate', 'high', 'max'].map((level) =>
    loadScore(restedLogger({ workouts: [workout(0, 'K', [cardio(60, level)])] })),
  );
  for (let i = 1; i < scores.length; i++) {
    assert.ok(scores[i] < scores[i - 1], `a fokozatok szigorúan rontanak: ${scores.join(' > ')}`);
  }
  const short = loadScore(restedLogger({ workouts: [workout(0, 'K', [cardio(20, 'high')])] }));
  assert.ok(short > scores[3], 'a rövidebb edzés kevesebbet terhel');
});

test('a be nem pipált és az idő nélküli kardió sor nem terhel', () => {
  const notDone = restedLogger({ workouts: [workout(0, 'K', [cardio(60, 'max', false)])] });
  const noTime = restedLogger({ workouts: [workout(0, 'K', [cardio(0, 'max')])] });
  assert.equal(loadScore(notDone), 100);
  assert.equal(loadScore(noTime), 100);
});

test('ismeretlen fokozat a skála közepét kapja, ahogy a mentés is', () => {
  const unknown = restedLogger({ workouts: [workout(0, 'K', [cardio(60, 'kitalalt')])] });
  const moderate = restedLogger({ workouts: [workout(0, 'K', [cardio(60, 'moderate')])] });
  assert.equal(loadScore(unknown), loadScore(moderate));
});

test('idegrendszer: csak a Magas/Maximális fokozat terheli, azonos AU mellett is', () => {
  // 50 perc × 3 = 150 AU és 30 perc × 5 = 150 AU: a szisztémás terhelés azonos.
  const easy = restedLogger({ workouts: [workout(0, 'K', [cardio(50, 'moderate')])] });
  const hard = restedLogger({ workouts: [workout(0, 'K', [cardio(30, 'high')])] });
  const rested = restedLogger();
  assert.equal(loadScore(easy), loadScore(hard));
  assert.equal(easy.cns.readiness, rested.cns.readiness, 'közepes aerob munka nem CNS-teher');
  assert.ok(hard.cns.readiness < easy.cns.readiness, 'a kemény fokozat igen');
});

test('a kardió nem terheli az izomcsoportokat, és nem szül gyakorlat-ajánlást', () => {
  const rested = restedLogger();
  const ran = restedLogger({
    workouts: [
      workout(0, 'Futás', [cardio(90, 'max')]),
      workout(2, 'Futás', [cardio(90, 'max')]),
      workout(4, 'Futás', [cardio(90, 'max')]),
    ],
  });
  assert.deepEqual(
    ran.muscles.map((m) => m.readiness),
    rested.muscles.map((m) => m.readiness),
  );
  assert.deepEqual(ran.exercises, []);
});

test('testsúly-független: ugyanaz a futás ugyanakkora hányada a referenciának', () => {
  const at = (kg) =>
    loadScore(
      restedLogger({
        weightLog: [{ kg, date: TODAY }],
        workouts: [workout(0, 'Futás', [cardio(60, 'high')])],
      }),
    );
  assert.equal(at(60), at(100));
});

/* ======================================================================
   Számítás-átvizsgálás (2026-09-17) — a javított hibák őrzői
   ====================================================================== */

test('1RM: egy ismétlés a súly maga, a RIR a kapacitáshoz adódik', () => {
  assert.equal(estimate1RM(100, 1), 100, 'a szingli nem +3,3%');
  assert.equal(estimate1RM(100, 5), 100 * (1 + 5 / 30), 'kettőtől a tankönyvi Epley');
  assert.equal(estimate1RM(0, 5), null);
  assert.equal(estimate1RM(100, 0), null);
  // A motor RPE 10-en ugyanazt adja, mint a PR-követés
  assert.equal(epley1RM(1, 100, 10), 100);
  assert.equal(epley1RM(5, 100, 10), estimate1RM(100, 5));
  // RPE nélkül 2 ismétlés tartalék: 5 + 2 = 7
  assert.equal(epley1RM(5, 100, null), 100 * (1 + 7 / 30));
});

/** Guggolás három alkalma, legrégebbi elöl; a súlyok adják az 1RM-trendet. */
const squatSessions = (weights) =>
  weights.map((weight, i) =>
    workout(12 - i * 4, `Láb ${i}`, [exercise('Guggolás', [set(5, weight, 7)])]),
  );

test('PR-ablak csak FOLYAMATOSAN emelkedő 1RM-trendnél', () => {
  const rising = run({ checkins: [fullCheckin()], workouts: squatSessions([100, 105, 110]) });
  const risingSquat = rising.exercises.find((e) => e.name === 'Guggolás');
  assert.ok(risingSquat.readiness >= 90, `friss guggolás (${risingSquat.readiness})`);
  assert.equal(risingSquat.verdict, 'pr');

  // 100 → 120 → 105: a legutóbbi több a legrégebbinél, de visszaesés volt
  const dip = run({ checkins: [fullCheckin()], workouts: squatSessions([100, 120, 105]) });
  const dipSquat = dip.exercises.find((e) => e.name === 'Guggolás');
  assert.ok(dipSquat.readiness >= 90, `friss guggolás (${dipSquat.readiness})`);
  assert.notEqual(dipSquat.verdict, 'pr', 'visszaesés után nincs PR-ablak');
});

test('a krónikus ablak pontosan 28 nap (0…27.), nem 29', () => {
  const at = (ago) => run({ workouts: [workout(ago, 'Régi', HARD_LEG_DAY)] }).meta.historyDays;
  assert.equal(at(27), 28, 'a 27. nap még benne van');
  assert.equal(at(28), 0, 'a 28. nap már kívül esik');
});

test('alvás: a 7,5 órás célidő nem termel alvásadósságot', () => {
  const nights = [0, 1, 2].map((daysAgo) => ({ daysAgo, sleepHours: 7.5 }));
  assert.equal(sleepScore({ sleepHours: 7.5, sleepQuality: 5 }, nights), 1);
  // A célidő alatt továbbra is van levonás
  const short = [0, 1, 2].map((daysAgo) => ({ daysAgo, sleepHours: 6 }));
  assert.ok(sleepScore({ sleepHours: 7.5, sleepQuality: 5 }, short) < 1);
});

test('táplálkozás: az ALAPÉRTELMEZETT cél nem mérce, csak a saját vagy az edzői', () => {
  const eaten = { intake: 1800, protein: 90 };
  const defaultGoal = { calories: 2900, protein: 170, source: 'default' };
  assert.equal(
    nutritionScore({ ...eaten, goal: defaultGoal }, null, 55),
    null,
    'nincs mihez mérni',
  );
  assert.equal(
    nutritionScore({ ...eaten, goal: defaultGoal }, 1, 55),
    1 / (0.033 * 55),
    'csak a folyadék számít (1 liter a 55 kg-os cél 1,815 literéből)',
  );
  const ownGoal = { calories: 1800, protein: 90, source: 'own' };
  assert.equal(nutritionScore({ ...eaten, goal: ownGoal }, null, 55), 1);
});

/* ---- PR-felár: gyakorlatonként egyszer, a rekordszett terhelésével ----
   Előzmény nélkül a CNS-referencia 18 t (80 kg-nál), tehát 1 pont ≈ 0,18 t:
   a régi, szettenkénti 0,4 t-s felár szettenként ~2 pontot vitt. */

/** Ennyi CNS-pontot visz el a `pr` jelző ugyanazon az edzésen. */
const prCnsDrop = (sets, { name = 'Fekvenyomás', kg = 80 } = {}) => {
  const cnsOf = (pr) =>
    run({
      workouts: [workout(0, 'Próba', [exercise(name, sets, pr)])],
      weightLog: [{ kg, date: TODAY }],
    }).cns.readiness;
  return cnsOf(false) - cnsOf(true);
};
const HEAVY_RECORD = set(5, 100, 8); // 0,5 t: épp a régi 0,4 t-s plafont éri el

test('PR-felár: könnyű, 4 szettes gyakorlatnál a rekordszett terhelésével arányos', () => {
  // 4 × 12 × 10 kg = 0,48 t valódi munka; a régi felár 4 × 0,4 = 1,6 t (~9 pont) volt
  const drop = prCnsDrop(
    Array.from({ length: 4 }, () => set(12, 10, 8)),
    {
      name: 'Bicepsz hajlítás',
    },
  );
  assert.ok(drop <= 1, `a felár a 0,12 t-s rekordszett 0,8-szorosa: ${drop} pont`);
});

test('PR-felár: nehéz rekordszettnél (0,5 t) a régi 0,4 t marad', () => {
  const drop = prCnsDrop([HEAVY_RECORD]);
  assert.ok(drop >= 2 && drop <= 3, `0,4 t ≈ 2,2 pont: ${drop}`);
});

test('PR-felár: gyakorlatonként egyszer jár, nem szettenként', () => {
  const single = prCnsDrop([HEAVY_RECORD]);
  const triple = prCnsDrop([HEAVY_RECORD, HEAVY_RECORD, HEAVY_RECORD]);
  assert.ok(Math.abs(triple - single) <= 1, `1 szett: ${single}, 3 szett: ${triple}`);
});

test('PR-felár: a bemelegítő szettek nem növelik', () => {
  const warmups = [
    typedSet('warmup', 10, 40),
    typedSet('warmup', 5, 60),
    typedSet('warmup', 3, 80),
  ];
  const plain = prCnsDrop([HEAVY_RECORD]);
  const withWarmups = prCnsDrop([...warmups, HEAVY_RECORD]);
  assert.ok(Math.abs(withWarmups - plain) <= 1, `${plain} vs ${withWarmups}`);
});

test('a PR-próbálkozás CNS-felárának plafonja a testsúllyal skálázódik', () => {
  /* 5 × 150 kg = 0,75 t → 0,8 × 0,75 = 0,6 t, ez mindkét testsúlynál a
     plafon fölött van (60 kg: 0,3 t, 120 kg: 0,6 t). A plafon és a CNS-
     referencia együtt skálázódik, tehát az elvitt pont ugyanannyi. */
  const heavy = [set(5, 150, 8)];
  const at60 = prCnsDrop(heavy, { kg: 60 });
  const at120 = prCnsDrop(heavy, { kg: 120 });
  assert.ok(at60 >= 2, `a felár terhel: ${at60}`);
  assert.ok(Math.abs(at60 - at120) <= 1, `${at60} vs ${at120}`);
});

test('súlycsökkentés: sosem nulla, és nem vesz le aránytalanul sokat', () => {
  assert.equal(reduceWeight(100, 0.1), 90);
  assert.equal(reduceWeight(22.5, 0.1), 20);
  assert.equal(reduceWeight(10, 0.1), 9, '2,5-ös lépcsővel 25% lenne');
  assert.equal(reduceWeight(4, 0.1), 3.5);
  assert.equal(reduceWeight(2, 0.1), null, '2 kg-ról nincs értelmes 10%-os lépcső');
  for (const kg of [1, 2, 3, 4, 6, 8, 10, 12, 15, 17.5, 20, 32.5, 60, 142.5]) {
    for (const ratio of [0.1, 0.15]) {
      const reduced = reduceWeight(kg, ratio);
      if (reduced === null) continue;
      assert.ok(reduced > 0 && reduced < kg, `${kg} kg → ${reduced} kg`);
      assert.ok((kg - reduced) / kg <= ratio * 1.5 + 1e-9, `${kg} kg −${ratio}: ${reduced} kg`);
    }
  }
});

test('a felületi szám tizedesvesszővel íródik', () => {
  assert.equal(formatDecimal(82.4), '82,4');
  assert.equal(formatDecimal(82.44), '82,4');
  assert.equal(formatDecimal('140'), '140');
});

test('kulcsszavas izom-becslés: a specifikus minta nyer az általános előtt', () => {
  const primary = (name) => {
    const load = resolveExerciseLoad(name, []);
    return Object.entries(load).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  };
  assert.deepEqual(resolveExerciseLoad('Bolgár guggolás', []).glutes, 0.4, 'kitörés-eloszlás');
  assert.equal(primary('Rear delt fly'), 'shoulders');
  assert.equal(primary('Hátsó váll tárogatás'), 'shoulders');
  assert.equal(primary('Fordított tárogatás'), 'shoulders');
  assert.equal(primary('Upright row'), 'shoulders');
  assert.equal(primary('Kábeles tárogatás'), 'chest');
  assert.equal(primary('Medicine ball throw'), null, 'a „throw" nem evezés');
  assert.equal(primary('Seated cable row'), 'back');
  assert.equal(primary('Román felhúzás'), 'hamstrings');
});

/* ---- Személyes referencia: folytonos átmenet a valódi edzésnapok szerint ----
   Korábban az ablak LEGRÉGEBBI edzésének kora kapcsolt (14 nap) — egy
   jelentéktelen edzés egy nappal korábbra tolása a CNS-t ugrásszerűen vitte. */

const HEAVY_TODAY = workout(0, 'Lábnap', [
  exercise(
    'Guggolás',
    Array.from({ length: 5 }, () => set(5, 100, 8)),
  ),
]);
/** N apró, de valódi terhelésű nap (1 × 1 kg) az 1…N. napon: csak a
    referencia súlyát mozdítja, a terhelést gyakorlatilag nem. */
const tinyDays = (n) =>
  Array.from({ length: n }, (_, i) =>
    workout(i + 1, 'Apró', [exercise('Bicepsz hajlítás', [set(1, 1, 8)])]),
  );
const withTinyDays = (n) =>
  run({ checkins: [fullCheckin()], workouts: [HEAVY_TODAY, ...tinyDays(n)] });

/** Monoton és sima: egyetlen lépés sem viszi el a teljes átmenet felét. */
const assertSmoothTransition = (values, direction, label) => {
  const range = Math.abs(values[values.length - 1] - values[0]);
  assert.ok(range > 0, `${label}: van átmenet (${values.join(', ')})`);
  for (let i = 1; i < values.length; i += 1) {
    const step = (values[i] - values[i - 1]) * direction;
    assert.ok(step >= 0, `${label}: monoton (${values.join(', ')})`);
    assert.ok(step <= range / 2, `${label}: nincs ugrás (${values.join(', ')})`);
  }
};

test('referencia-átmenet: egy pipa nélküli edzés korábbra tolása nem ugrasztja a CNS-t', () => {
  const recent = [0, 2, 4].map((ago) =>
    workout(ago, 'Lábnap', [
      exercise(
        'Guggolás',
        Array.from({ length: 5 }, () => set(5, 100, 8)),
      ),
    ]),
  );
  const undone = (ago) =>
    workout(ago, 'Elfelejtett', [exercise('Fekvenyomás', [set(5, 60, 8, false)])]);
  const cnsWith = (ago) =>
    run({ checkins: [fullCheckin()], workouts: [...recent, undone(ago)] }).cns.readiness;
  assert.equal(cnsWith(13), cnsWith(12), `${cnsWith(12)} → ${cnsWith(13)}`);
});

test('referencia-átmenet: a CNS 0 edzésnaptól 6-ig simán vált, utána a személyes marad', () => {
  const values = [0, 1, 2, 3, 4, 5, 6].map((n) => withTinyDays(n).cns.readiness);
  assertSmoothTransition(values, -1, 'CNS');
  assert.equal(withTinyDays(8).cns.readiness, values[6], '≥ 6 edzésnapnál a személyes');
  // 0 edzésnapnál az általános referencia: ugyanaz, mint előzmény nélkül
  assert.equal(
    values[0],
    run({ checkins: [fullCheckin()], workouts: [HEAVY_TODAY] }).cns.readiness,
  );
});

test('referencia-átmenet: a fáradtság-referencia is simán vált', () => {
  const values = [0, 1, 2, 3, 4, 5, 6].map((n) => loadScore(withTinyDays(n)));
  assertSmoothTransition(values, -1, 'terhelés');
  assert.equal(loadScore(withTinyDays(8)), values[6]);
});

test('referencia-átmenet: az izom-referencia is simán vált', () => {
  /* Egyforma, 16 szettes lábnapok a 8. naptól visszafelé: izomkárosodást már
     nem okoznak (7 napos ablak), de a személyes referenciába beszámítanak. */
  const legDay = (ago) =>
    workout(ago, 'Lábnap', [
      exercise(
        'Guggolás',
        Array.from({ length: 16 }, () => set(8, 60, 8)),
      ),
    ]);
  const quadsWith = (n) =>
    quadsOf(
      run({
        checkins: [fullCheckin()],
        workouts: [legDay(0), ...Array.from({ length: n }, (_, i) => legDay(8 + i))],
      }),
    );
  const values = [0, 1, 2, 3, 4, 5, 6].map(quadsWith);
  assertSmoothTransition(values, 1, 'quads');
  assert.equal(quadsWith(8), values[6]);
});

/* ---- Saját testsúlyos gyakorlat: a terhelés a testsúllyal számol ----
   A PR-követés a testsúllyal számol (effectiveLoad), a motor eddig csak a
   ráakasztott súllyal — a tisztán testsúlyos edzés terhelése nulla volt. Az
   összevetés egy azonos tonnájú, nem axiális súlyzós gyakorlattal megy. */

const fiveByFive = (name, weight) =>
  exercise(
    name,
    Array.from({ length: 5 }, () => set(5, weight, 8)),
  );
const reportOf = (exercises, kg = 80) =>
  run({
    checkins: [fullCheckin()],
    workouts: [workout(0, 'Edzés', exercises)],
    weightLog: [{ kg, date: TODAY }],
  });

test('testsúlyos: a tisztán testsúlyos edzés terhel, mint a testsúlynyi súlyzó', () => {
  const pullups = reportOf([fiveByFive('Húzódzkodás', '')]);
  const rows = reportOf([fiveByFive('Evezés', 80)]);
  assert.ok(loadScore(pullups) < 100, `van terhelés (${loadScore(pullups)})`);
  assert.ok(pullups.cns.readiness < 100, `a CNS is terhelt (${pullups.cns.readiness})`);
  assert.equal(loadScore(pullups), loadScore(rows));
  assert.equal(pullups.cns.readiness, rows.cns.readiness);
});

test('testsúlyos: a ráakasztott súly a testsúlyra kerül', () => {
  assert.equal(
    loadScore(reportOf([fiveByFive('Húzódzkodás', 10)])),
    loadScore(reportOf([fiveByFive('Evezés', 90)])),
  );
  // A testsúllyal együtt nő
  assert.equal(
    loadScore(reportOf([fiveByFive('Húzódzkodás', '')], 100)),
    loadScore(reportOf([fiveByFive('Evezés', 100)], 100)),
  );
});

test('testsúlyos: a gyakorlat ajánlást kap (van becsült 1RM-es alkalma)', () => {
  const report = run({
    checkins: [fullCheckin()],
    workouts: [2, 4, 6].map((ago) => workout(ago, 'Hát', [fiveByFive('Húzódzkodás', '')])),
  });
  const pullup = report.exercises.find((entry) => entry.name === 'Húzódzkodás');
  assert.ok(pullup, 'bekerül az ajánlások közé');
  assert.equal(pullup.sessions, 3);
  assert.equal(pullup.basis, 'logged');
});

test('testsúlyos: nem saját testsúlyos gyakorlatnál súly nélkül nincs terhelés, mint eddig', () => {
  assert.equal(loadScore(reportOf([fiveByFive('Evezés', '')])), 100);
});

test('testsúlyos: a tisztán testsúlyos nap valódi edzésnapnak számít a referenciához', () => {
  /* A 15. naptól visszafelé: a 14 napos terhelés-ablakon kívül, tehát csak a
     személyes referencia súlyát mozdítják (és a nagyon kicsi krónikus átlagot). */
  const cnsWith = (n) =>
    run({
      checkins: [fullCheckin()],
      workouts: [
        HEAVY_TODAY,
        ...Array.from({ length: n }, (_, i) =>
          workout(15 + i, 'Hát', [fiveByFive('Húzódzkodás', '')]),
        ),
      ],
    }).cns.readiness;
  assert.ok(cnsWith(6) < cnsWith(0), `${cnsWith(0)} → ${cnsWith(6)}`);
});

/* ---- Gyakorlat-kulcs: kis-/nagybetű és ékezet nem bontja szét ---- */

test('„Fekvenyomás" és „fekvenyomas" egy ajánlás, összeadott alkalmakkal', () => {
  const bench = (ago, name) => workout(ago, 'Mell', [exercise(name, [set(5, 80, 8)])]);
  const workouts = [bench(6, 'fekvenyomas'), bench(4, 'Fekvenyomás'), bench(2, 'FEKVENYOMÁS ')];
  const named = (report) => report.exercises.filter((e) => normalizeName(e.name) === 'fekvenyomas');

  // Katalógus nélkül az első látott alak a név
  const plain = named(run({ checkins: [fullCheckin()], workouts }));
  assert.equal(plain.length, 1, plain.map((e) => e.name).join(', '));
  assert.equal(plain[0].sessions, 3);
  assert.equal(plain[0].name, 'fekvenyomas');

  // Katalógussal a katalógusbeli alak
  const catalog = [{ name: 'Fekvenyomás', load: { chest: 0.7, triceps: 0.2, shoulders: 0.1 } }];
  const [fromCatalog] = named(run({ checkins: [fullCheckin()], workouts, catalog }));
  assert.equal(fromCatalog.name, 'Fekvenyomás');
  assert.equal(fromCatalog.sessions, 3);
});

/* ---- Közepes megbízhatóság: okonként külön mondat, „0" sosem ---- */

const benchDays = (n) =>
  Array.from({ length: n }, (_, i) =>
    workout(i * 2 + 1, 'Edzés', [exercise('Fekvenyomás', [set(8, 80), set(8, 80)])]),
  );
const checkinDays = (n) => Array.from({ length: n }, (_, i) => fullCheckin({ date: dateAgo(i) }));

test('megbízhatóság: kevés edzésnap → „még N edzésnap kell", check-in-mondat nélkül', () => {
  const report = run({ checkins: checkinDays(10), workouts: benchDays(3) });
  assert.equal(report.confidence, 'medium');
  assert.match(report.confidenceNote, /még 3 edzésnap kell/);
  assert.doesNotMatch(report.confidenceNote, /check-in kell/);
});

test('megbízhatóság: kevés check-in → „még N napi check-in kell", nem „0 nap"', () => {
  // Régi hiba: 14+ nap előzmény, de kevés check-in → „még 0 nap edzés-előzmény kell"
  const workouts = [...benchDays(8), workout(20, 'Régi', [exercise('Guggolás', [set(5, 100)])])];
  const report = run({ checkins: checkinDays(2), workouts });
  assert.equal(report.confidence, 'medium');
  assert.match(report.confidenceNote, /még 5 napi check-in kell/);
  assert.doesNotMatch(report.confidenceNote, /edzésnap kell|\b0 nap/);
});

test('megbízhatóság: mindkettő kevés → mindkét mondat', () => {
  const report = run({ checkins: checkinDays(2), workouts: benchDays(3) });
  assert.equal(report.confidence, 'medium');
  assert.match(report.confidenceNote, /még 3 edzésnap kell/);
  assert.match(report.confidenceNote, /még 5 napi check-in kell/);
});
