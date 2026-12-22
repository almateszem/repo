/**
 * Podium — a mai edzés biztonsági átnézése és a készenlét-alapú javaslat
 * ------------------------------------------------------------------------
 * Tiszta számítás: a mai készenléti riportot, a gyakorlat-katalógust és a mai
 * naplót a hívó (server.js) olvassa ki és adja át. A piszkozat mentése is a
 * hívóé.
 */
import { createHash } from 'node:crypto';
import { PAIN_BLOCK, RELEVANT_LOAD, normalizeName, resolveExerciseLoad } from './muscles.js';
import { formatDecimal } from './numbers.js';
import { layoffOf, reduceWeight } from './exercise-advice.js';

/* ======================================================================
   Biztonsági átnézés — a készenlét felülírja a tervet
   ----------------------------------------------------------------------
   A kiosztott tervhez a kliens nem nyúlhat. Egyetlen dolog szólhat bele:
   a mai készenléte. A rendszer NEM írja át a tervet (az elrejtené az edző
   elől, mi történt) — hanem MEGJELÖLI, mi kockázatos ma, és miért.

   A jelzés minden gyakorlatra működik, nem csak arra, amire van előzmény:
   a gyakorlat → izomcsoport leképezésből dolgozik, nem a naplóból.
   ====================================================================== */

/** E alatti izom-készenlétnél óvatosságra intünk (de nem tiltunk).

    A motor a modell és a bejelentett érzet közül a rosszabbat adja
    (recovery.js → muscleReadiness), tehát a 4-es izomláz (60) már ide esik, a
    3-as (70) még nem. A 70 egyben az exercise-advice.js recommend() létrájának
    ugyanazon foka, ahol az „normál súly, −1 szett"-re vált. */
const LOW_MUSCLE_READINESS = 70;

/** A gyakorlat fájdalom miatt tiltott izmai. BÁRMEKKORA részesedés számít: a
    váll a fekvenyomás 15%-a, de fájó vállal attól még nem fekvenyomunk.
    Ugyanez a szabály él a gyakorlat-kártyán és az ajánlott gyakorlatoknál. */
const painfulMuscles = (load, byKey) =>
  Object.keys(load)
    .map((key) => byKey[key])
    .filter((m) => (m?.pain ?? 0) >= PAIN_BLOCK);

/** A gyakorlat figyelendő izmai: amelyik érdemben dolgozik benne (a fáradtság
    ezeken számít), és amelyik fáj — az bármekkora részesedéssel. */
const workingMuscles = (load, byKey) =>
  Object.entries(load)
    .filter(([key, share]) => share >= RELEVANT_LOAD || byKey[key]?.painLimited)
    .map(([key]) => byKey[key])
    .filter(Boolean);

/** Egy fiókhoz egyszer elkészített átnéző a mai készenléti riportból
    (recovery.js → computeReadiness) és a gyakorlat-katalógusból. Visszaad egy
    függvényt, ami egy gyakorlat-listára megmondja, mi tiltott és mi
    kockázatos MA. */
export function planSafetyChecker(report, catalog) {
  const byKey = Object.fromEntries(report.muscles.map((m) => [m.key, m]));

  return (exercises) => {
    const blocked = [];
    const caution = [];

    for (const exercise of exercises) {
      const load = resolveExerciseLoad(exercise.name, catalog);
      const painful = painfulMuscles(load, byKey);
      if (painful.length > 0) {
        blocked.push({
          name: exercise.name,
          reason: `fájdalmat jeleztél ide: ${painful.map((m) => m.label).join(', ')}`,
        });
        continue;
      }

      const tired = workingMuscles(load, byKey).filter((m) => m.readiness < LOW_MUSCLE_READINESS);
      if (tired.length > 0) {
        caution.push({
          name: exercise.name,
          reason: tired.some((m) => m.painLimited)
            ? `fájdalmat jeleztél ide: ${tired.map((m) => m.label).join(', ')}`
            : `még nem állt helyre: ${tired.map((m) => m.label).join(', ')}`,
        });
      }
    }

    if (blocked.length === 0 && caution.length === 0) return null;
    return { blocked, caution };
  };
}

/* ======================================================================
   Készenlét-alapú javaslat a MAI edzésre
   ----------------------------------------------------------------------
   A terv-kártya jelzése („ma kerüld ezt") passzív: látni kell, de nem
   csinál semmit. Ez a réteg konkrét, ELFOGADHATÓ javaslatot ad a mai
   naplóra — a check-in után felugró ablakban, Elfogadom / Most nem
   gombbal.

   Amit a javaslat MÓDOSÍT, az a mai edzésnapló (a piszkozat), SOHA nem a
   terv. A terv az edzőé; ha a rendszer belenyúlna, az edző azt hinné, a
   kliens az ő tervét csinálta végig.

   Két dolgot sosem bánt:
     · a MÁR TELJESÍTETT szetteket — azok megtörténtek,
     · a nem szám súlyokat (saját testsúlyos gyakorlat) — ott nincs mit levenni.
   ====================================================================== */

/** E alatti izom-készenlétnél nagyobb levételt javaslunk (pl. 5-ös izomláz
    vagy fájdalom, bukásig vitt munka másnapja). */
const VERY_LOW_MUSCLE = 55;
const REDUCE_HARD = 0.15;
const REDUCE_SOFT = 0.1;

/** Szám → a naplóban TÁROLT szöveges alak (fölösleges tizedes nélkül, ponttal —
    a szett-mező számként olvasandó). A felületi mondatba a formatDecimal kerül. */
const weightText = (value) => String(Math.round(value * 10) / 10);

/** A mai edzésre vonatkozó javaslatok. A MAI NAPLÓ tartalmából dolgozik
    (piszkozat vagy a napra ütemezett terv) — tehát abból, amit a felhasználó
    ténylegesen csinálni fog, nem egy elvont terv-listából.

    A visszatérés { name, items }; üres items = nincs mit javasolni, és
    ilyenkor a felület fel sem dobja az ablakot. Üres naplónál a `report`
    null is lehet: a hívó ilyenkor nem számol készenlétet.

    A `reducedToday` a ma már csökkentett gyakorlatok neve: ezekre nincs újabb
    levétel, különben minden újramentett check-in tovább vinné lefelé a súlyt.
    A fájdalom miatti kihagyás rájuk is érvényes. */
export function sessionAdvice(template, report, catalog, reducedToday = []) {
  if (!template || !Array.isArray(template.exercises) || template.exercises.length === 0) {
    return { name: null, items: [] };
  }

  const byKey = Object.fromEntries(report.muscles.map((m) => [m.key, m]));
  const alreadyReduced = new Set(reducedToday.map(normalizeName));
  const items = [];

  template.exercises.forEach((exercise, index) => {
    const pending = (exercise.sets ?? []).filter((set) => !set.done);
    if (pending.length === 0) return; // már kész — nincs mit javasolni

    const load = resolveExerciseLoad(exercise.name, catalog);
    const painful = painfulMuscles(load, byKey);
    if (painful.length > 0) {
      /* Ha már van teljesített szett, a gyakorlatot nem lehet meg nem
         történtté tenni — ilyenkor a maradék marad el ('stop'). */
      const started = pending.length < exercise.sets.length;
      items.push({
        index,
        name: exercise.name,
        action: started ? 'stop' : 'skip',
        reason: `fájdalmat jeleztél ide: ${painful.map((g) => g.label).join(', ')}`,
        detail: started
          ? `a hátralévő ${pending.length} szett kimarad`
          : 'a gyakorlat kimarad a mai naplóból',
      });
      return;
    }

    if (alreadyReduced.has(normalizeName(exercise.name))) return;

    const worst = workingMuscles(load, byKey).sort((a, b) => a.readiness - b.readiness)[0];
    const tired = Boolean(worst) && worst.readiness < LOW_MUSCLE_READINESS;
    /* Napi korlát (rossz közérzet, kimerültség + stressz, erős fájdalom): a
       pihent izom gyakorlatát is visszavesszük, hogy a napló ugyanazt mondja,
       mint a készenlét. Az okok (fáradt izom, kihagyás, napi korlát) nem
       adódnak össze: a legnagyobb levétel érvényes, egyenlőnél az előbbi. */
    const layoff = layoffOf(load, byKey);
    const reasons = [];
    if (tired) {
      reasons.push({
        ratio: worst.readiness < VERY_LOW_MUSCLE ? REDUCE_HARD : REDUCE_SOFT,
        text: worst.painLimited
          ? `fájdalmat jeleztél ide: ${worst.label} (${worst.pain}/10)`
          : `${worst.label} még nem állt helyre (${worst.readiness}%)`,
      });
    }
    if (layoff) reasons.push({ ratio: layoff.ratio, text: `${layoff.days} nap kihagyás után` });
    if (report.dayLimits.length > 0) {
      reasons.push({
        ratio: REDUCE_SOFT,
        text: `visszafogott nap: ${report.dayLimits.join(', ')}`,
      });
    }
    if (reasons.length === 0) return;
    const { ratio, text: reason } = reasons.sort((a, b) => b.ratio - a.ratio)[0];
    // Csak akkor van értelme javasolni, ha tényleg lejjebb tudunk menni.
    const weights = pending
      .map((set) => Number(set.weight))
      .filter((kg) => Number.isFinite(kg) && kg > 0);
    const heaviest = Math.max(0, ...weights);
    if (heaviest === 0 || reduceWeight(heaviest, ratio) === null) return;

    items.push({
      index,
      name: exercise.name,
      action: 'reduce',
      percent: Math.round(ratio * 100),
      reason,
      detail: `a legnehezebb szett ${formatDecimal(heaviest)} kg → ${formatDecimal(reduceWeight(heaviest, ratio))} kg`,
    });
  });

  return { name: template.name, items, token: adviceToken(template, items) };
}

/** A javaslat ujjlenyomata: a napló tartalma és a belőle számolt tételek.
    Az elfogadás ezt kéri vissza — ha a napló közben változott (vagy a
    javaslatot már elfogadták, és a súlyok egyszer már lejjebb mentek), a
    régi ujjlenyomat nem egyezik, és a második kattintás nem csökkent újra. */
function adviceToken(template, items) {
  return createHash('sha256')
    .update(JSON.stringify([template.name, template.exercises, items]))
    .digest('base64url')
    .slice(0, 22);
}

/** A javaslat tételei (sessionAdvice) a napló gyakorlat-listáján: a
    kihagyott gyakorlat kimarad, a leállított a teljesített szettjeire rövidül,
    a csökkentettnél a még el nem végzett szettek súlya megy lejjebb. A
    teljesített szettekhez és a nem szám súlyokhoz nem nyúl. */
export function applyAdvice(exercises, items) {
  const byIndex = new Map(items.map((item) => [item.index, item]));
  const advised = [];

  exercises.forEach((exercise, index) => {
    const advice = byIndex.get(index);
    if (!advice) {
      advised.push(exercise);
      return;
    }
    if (advice.action === 'skip') return; // kimarad a naplóból
    if (advice.action === 'stop') {
      advised.push({ ...exercise, sets: exercise.sets.filter((set) => set.done) });
      return;
    }
    const ratio = advice.percent / 100;
    advised.push({
      ...exercise,
      sets: exercise.sets.map((set) => {
        const kg = Number(set.weight);
        if (set.done || !Number.isFinite(kg) || kg <= 0) return set;
        // A könnyebb szettnél nem biztos, hogy van értelmes lépcső — az marad
        const reduced = reduceWeight(kg, ratio);
        return reduced === null ? set : { ...set, weight: weightText(reduced) };
      }),
    });
  });

  return advised;
}
