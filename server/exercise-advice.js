/**
 * Podium — gyakorlat-specifikus készenlét és ajánlás
 * ------------------------------------------------------------------------
 * A Recovery Engine (recovery.js) kimenetének utolsó lépése: a naplózott és a
 * bemondott gyakorlatokra konkrét edzésdöntés (verdict, súly-javaslat). Tiszta
 * számítás, adatbázis nélkül.
 */
import {
  PAIN_BLOCK,
  RELEVANT_LOAD,
  isAxialLift,
  normalizeName,
  painCeiling,
  primaryGroup,
  resolveExerciseLoad,
} from './muscles.js';
import { clamp, clamp01, mean, median } from './numbers.js';

/** A fő emelések: ezekre akkor is adunk becslést, ha csak egyszer szerepeltek.
    Ékezet nélküli, kisbetűs alakban tároljuk, mert így párosítunk. */
const MAIN_LIFTS = ['fekvenyomas', 'guggolas', 'felhuzas'];

/** Egy általános gyakorlathoz ennyi naplózott alkalom kell a becsléshez. */
const MIN_SESSIONS = 3;

/** Legfeljebb ennyi gyakorlatra adunk ajánlást (a leggyakoribbak nyernek). */
const MAX_EXERCISE_RECS = 6;

/* ======================================================================
   Gyakorlat-specifikus readiness + ajánlás
   ====================================================================== */

/** A pontszámból konkrét edzésdöntés. Ez a rendszer valódi kimenete —
    a szám csak az indoklás. */
function recommend(readiness, { prWindow }) {
  if (readiness >= 90 && prWindow) {
    return {
      verdict: 'pr',
      loadDelta: '+2.5–5 kg',
      volumeDelta: 'normál',
      text: '+2.5–5 kg is várhatóan teljesíthető',
    };
  }
  if (readiness >= 90)
    return {
      verdict: 'strong',
      loadDelta: 'normál',
      volumeDelta: 'normál',
      text: 'nyugodtan mehet a nehezebb sorozat',
    };
  if (readiness >= 80)
    return {
      verdict: 'normal',
      loadDelta: 'normál',
      volumeDelta: 'normál',
      text: 'normál intenzitás',
    };
  if (readiness >= 70)
    return {
      verdict: 'trim',
      loadDelta: 'normál',
      volumeDelta: '−1 szett',
      text: 'normál súly, −1 szett',
    };
  /* Itt a gyakorlat maga fáradt (tegnap volt, feszes idegrendszer), de a
     súlylevételnek nincs oka (weightReduction): a sorozatszám csökken. */
  return {
    verdict: 'volume',
    loadDelta: 'normál',
    volumeDelta: readiness >= 60 ? '−25%' : '−50%',
    text:
      readiness >= 60 ? 'normál súly, negyedével kevesebb szett' : 'normál súly, feleannyi szett',
  };
}

/** Kihagyás utáni visszatérés: 3 hétig nem számít (ugyanaz a határ, mint a
    terhelés-modell újdonság-szorzójánál), utána könnyebb súly, két hónaptól
    még könnyebb. */
const LAYOFF_STEPS = [
  { minDays: 56, ratio: 0.2 },
  { minDays: 22, ratio: 0.1 },
];

/** A gyakorlat elsődleges izmának kihagyása: `{ days, ratio }`, vagy null, ha
    nem volt érdemi kihagyás, vagy sosem edzették. Az IZOM számít, nem a
    gyakorlat: aki közben lábtolt, annak a guggolás nem visszatérés. */
function layoffOf(load, muscleByKey) {
  const days = muscleByKey[primaryGroup(load)]?.layoffDays ?? null;
  const step = days === null ? undefined : LAYOFF_STEPS.find(({ minDays }) => days >= minDays);
  return step ? { days, ratio: step.ratio } : null;
}

/** E alatti izom-készenlétnél könnyebb súlyt javaslunk. A motor a modell és a
    bejelentett érzet közül a rosszabbat adja (recovery.js → muscleReadiness),
    tehát a 4-es izomláz (60) már ide esik, a 3-as (70) még nem. */
export const LOW_MUSCLE_READINESS = 70;
/** E alatt nagyobb levételt (pl. 5-ös izomláz, bukásig vitt munka másnapja). */
const VERY_LOW_MUSCLE = 55;
/** Ez alatti idegrendszeri készenlétnél a nehéz alapgyakorlat könnyebb. */
export const LOW_CNS = 30; // a felület ugyanitt mondja: „ma nem javasolt nehéz emelés"
/** Ez alatti összpontszámnál („a tested pihenést kér") a súly is könnyebb. */
const LOW_OVERALL = 55;
const REDUCE_HARD = 0.15;
const REDUCE_SOFT = 0.1;

/** A gyakorlat figyelendő izmai: amelyik érdemben dolgozik benne (a fáradtság
    ezeken számít), és amelyik fáj — az bármekkora részesedéssel. */
export const workingMuscles = (load, muscleByKey) =>
  Object.entries(load)
    .filter(
      ([key, share]) =>
        share >= RELEVANT_LOAD || painCeiling(muscleByKey[key]?.pain ?? 0) < LOW_MUSCLE_READINESS,
    )
    .map(([key]) => muscleByKey[key])
    .filter(Boolean);

/**
 * Mennyivel legyen könnyebb ma egy gyakorlat, és miért: `{ ratio, text }`, vagy
 * null, ha mehet a tervezett súly.
 *
 * Ez az EGYETLEN hely, ahol a súlyról döntünk: a gyakorlat-kártya és a mai
 * edzés javaslata is ezt hívja. Korábban külön szabályokból dolgoztak, és
 * ugyanarra a gyakorlatra mást mondhattak. Az okok nem adódnak össze: a
 * legnagyobb levétel érvényes, egyenlőnél a felsorolásban előbbi.
 */
export function weightReduction({
  name,
  load,
  muscleByKey,
  cns,
  dayLimits,
  overall = null,
  ignoreLayoff = false,
}) {
  const reasons = [];
  const worst = workingMuscles(load, muscleByKey).sort((a, b) => a.readiness - b.readiness)[0];
  if (worst && worst.readiness < LOW_MUSCLE_READINESS) {
    reasons.push({
      ratio: worst.readiness < VERY_LOW_MUSCLE ? REDUCE_HARD : REDUCE_SOFT,
      text: worst.painLimited
        ? `fájdalmat jeleztél ide: ${worst.label} (${worst.pain}/10)`
        : `${worst.label} még nem állt helyre (${worst.readiness}%)`,
    });
  }
  const layoff = ignoreLayoff ? null : layoffOf(load, muscleByKey);
  if (layoff) {
    reasons.push({ ratio: layoff.ratio, text: `${layoff.days} nap kihagyás után`, layoff: true });
  }
  if (dayLimits.length > 0) {
    reasons.push({ ratio: REDUCE_SOFT, text: `visszafogott nap: ${dayLimits.join(', ')}` });
  }
  if (cns !== null && cns < LOW_CNS && isAxialLift(name)) {
    reasons.push({ ratio: REDUCE_SOFT, text: `az idegrendszer még fáradt (${cns}%)` });
  }
  if (overall !== null && overall < LOW_OVERALL) {
    reasons.push({ ratio: REDUCE_SOFT, text: `alacsony a mai készenléted (${overall}%)` });
  }
  return reasons.sort((a, b) => b.ratio - a.ratio)[0] ?? null;
}

/** A súlycsökkentés a konditerem valóságához igazodik: tárcsa-lépcsőre,
    lefelé kerekítve. Egy „87,3 kg" javaslat használhatatlan volna. Elsőként a
    2,5 kg-os lépcső; ha az a kis súlyon aránytalanul sokat venne le (10 kg-ról
    7,5-re = 25% a kért 10% helyett), a finomabb lépcsők jönnek (kézisúlyzó,
    mikrotárcsa). */
const PLATE_STEPS_KG = [2.5, 1, 0.5];
/** A tényleges levétel legfeljebb ennyiszerese lehet a javasoltnak. */
const MAX_REDUCTION_OVERSHOOT = 1.5;
/** A csökkentett súly, vagy null, ha nincs értelmes lépcső: a súly nem mehet
    nullára (2 kg → 0 kg nem visszavétel, hanem a gyakorlat elhagyása), és a
    levétel nem lehet a kért arány MAX_REDUCTION_OVERSHOOT-szorosánál több. */
export const reduceWeight = (kg, ratio) => {
  const target = kg * (1 - ratio);
  for (const step of PLATE_STEPS_KG) {
    // A lebegőpontos maradék (pl. 9.000000001 / 1) ne vigyen egy lépcsővel lejjebb
    const reduced = Math.floor(target / step + 1e-9) * step;
    if (reduced > 0 && reduced < kg && (kg - reduced) / kg <= ratio * MAX_REDUCTION_OVERSHOOT) {
      return reduced;
    }
  }
  return null;
};

/**
 * Gyakorlat-ajánlások.
 *
 * A jelöltek KÉT forrásból jönnek:
 *   · naplózott edzésekből (`exercises`) — itt van frissesség-adat is,
 *   · az erőfelmérésen BEMONDOTT gyakorlatokból (`declared`) — ezekről csak
 *     annyit tudunk, hogy a felhasználó ismeri őket. Enélkül a friss fiók
 *     hetekig egyetlen ajánlást sem kapna: a naplózott út három alkalmat kér
 *     (MIN_SESSIONS), a három fő emelés kivételével.
 *
 * A BEMONDOTT gyakorlatról viszont CSAK annyit tudunk, hogy a felhasználó
 * ismeri. Se frissesség, se izomcsoport-szintű regeneráció nincs mögötte —
 * ezért az ilyen ajánlás az ÖSSZESÍTETT készenlétre épül, ami a mai check-int
 * tükrözi. Ha az sincs (`overall === null`), a gyakorlat KIMARAD: semmit nem
 * tudunk, és a „nincs adat" nem lehet „tökéletes állapot". A `basis` mező
 * mindkét esetben kimondja, min alapul a szám.
 */
export function exerciseReadiness({
  exercises,
  muscles,
  cns,
  catalog,
  declared = [],
  overall = null,
  ceiling = null,
  dayLimits = [],
}) {
  const byKey = Object.fromEntries(muscles.map((m) => [m.key, m.readiness]));
  const muscleByKey = Object.fromEntries(muscles.map((m) => [m.key, m]));
  const painfulGroups = new Set(
    muscles.filter((m) => m.pain !== null && m.pain >= PAIN_BLOCK).map((m) => m.key),
  );

  const logged = [...exercises.values()]
    .map((entry) => ({ ...entry, isMain: MAIN_LIFTS.includes(normalizeName(entry.name)) }))
    .filter((entry) => entry.isMain || entry.sessions.length >= MIN_SESSIONS);

  /* A bemondott gyakorlatok csak akkor kerülnek be, ha naplózott adat NINCS
     róluk — ahol van, ott a mérés a jobb forrás. */
  const loggedNames = new Set(logged.map((entry) => normalizeName(entry.name)));
  /* Összesített készenlét nélkül a bemondott gyakorlatról semmit nem tudnánk
     mondani — ilyenkor inkább nem mondunk semmit. */
  const declaredOnly =
    overall === null
      ? []
      : declared
          .filter((entry) => !loggedNames.has(normalizeName(entry.name)))
          .map((entry) => ({
            name: entry.name,
            sessions: [],
            isMain: MAIN_LIFTS.includes(normalizeName(entry.name)),
          }));

  const candidates = [...logged, ...declaredOnly]
    .sort((a, b) => Number(b.isMain) - Number(a.isMain) || b.sessions.length - a.sessions.length)
    .slice(0, MAX_EXERCISE_RECS);

  return candidates.map((entry) => {
    const load = resolveExerciseLoad(entry.name, catalog);
    const groups = Object.entries(load);

    // A gyakorlat izom-readinesse: a terhelt csoportok súlyozott átlaga.
    // Ha egyik izomcsoportot sem ismerjük fel, a teljes izom-átlagra esünk
    // vissza — így ismeretlen gyakorlatnév sem ad hamis biztonságérzetet.
    const muscleScore = groups.length
      ? groups.reduce((sum, [group, share]) => sum + byKey[group] * share, 0)
      : mean(muscles.map((m) => m.readiness));

    /* Frissesség: eltelt-e annyi idő, amennyi ehhez a gyakorlathoz szokott.
       BEMONDOTT gyakorlatnál nincs ilyen adat — a súlya ilyenkor a másik két
       tényező között oszlik szét, nem tippelünk helyette értéket. */
    const sorted = [...entry.sessions].sort((a, b) => a.daysAgo - b.daysAgo);
    const hasSessions = sorted.length > 0;
    const sinceLast = hasSessions ? sorted[0].daysAgo : null;

    let readiness;
    if (hasSessions) {
      const gaps = sorted.slice(1).map((session, i) => session.daysAgo - sorted[i].daysAgo);
      const typicalGap = gaps.length ? clamp(median(gaps), 2, 7) : 3.5;
      const freshness = clamp01(sinceLast / typicalGap) * 100;
      readiness = 0.45 * muscleScore + 0.3 * cns + 0.25 * freshness;
    } else {
      /* Bemondott gyakorlat: az izomcsoport-szintű regeneráció és a frissesség
         is hiányzik, ezért az ÖSSZESÍTETT készenlétet vesszük — az legalább a
         mai check-inre épül. A muscleScore itt 100 volna (a „nem terhelted"
         alapértelmezés), ami ismeretlen izomra hamis biztonságérzet. */
      readiness = overall;
    }

    /* Sapkás napon (fájdalom, nagyon rossz közérzet, kimerültség + stressz) a
       gyakorlat sem lehet jobb a napnál. A naplózott gyakorlat pontszáma
       ugyanis az izomból, az idegrendszerből és a frissességből jön — a mai
       szubjektív állapotot nem látja, és egy hete pihent guggolásra 1-es
       közérzet mellett is PR-t ajánlott volna. */
    if (ceiling !== null) readiness = Math.min(readiness, ceiling);

    // Ha a gyakorlat fájdalmas izomcsoportot terhel, 7/10-től letiltjuk, alatta
    // arányosan korlátozzuk — a fájdalom felülír minden terhelés-alapú becslést.
    const hitsPainful = groups.some(([group]) => painfulGroups.has(group));
    const worstPain = Math.max(0, ...groups.map(([group]) => muscleByKey[group].pain ?? 0));
    readiness = Math.min(readiness, painCeiling(worstPain));

    // PR-ablak csak akkor, ha a becsült 1RM az utolsó három alkalommal
    // FOLYAMATOSAN emelkedett — a jó közérzet önmagában nem elég indok.
    // (Korábban csak a legutolsót vetette össze a harmadikkal, így egy
    // 100 → 120 → 101 visszaesés is PR-ablakot adott.) Legfrissebb elöl.
    const estimates = sorted
      .slice(0, 3)
      .map((session) => session.best1RM)
      .filter((v) => v !== null);
    const prWindow =
      estimates.length >= 3 && estimates[0] > estimates[1] && estimates[1] > estimates[2];

    const rounded = Math.round(clamp(readiness, 0, 100));
    const advice = recommend(rounded, { prWindow });
    const reduction = weightReduction({
      name: entry.name,
      load,
      muscleByKey,
      cns,
      dayLimits,
      overall,
    });
    const eased = reduction
      ? {
          verdict: rounded < 60 ? 'skip' : 'reduce',
          loadDelta: `−${Math.round(reduction.ratio * 100)}%`,
          volumeDelta: rounded < 60 ? '−50%' : '−25%',
          text:
            rounded < 60
              ? `technikai nap vagy hagyd ki — ${reduction.text}`
              : `könnyebb súllyal — ${reduction.text}`,
        }
      : advice;
    return {
      name: entry.name,
      readiness: rounded,
      sessions: entry.sessions.length,
      daysSinceLast: sinceLast,
      /* Mire épül a szám: naplózott alkalmakra, vagy csak a bemondott
         erőfelmérésre. A felületnek ezt ki kell mondania — a bemondás nem
         mérés. */
      basis: hasSessions ? 'logged' : 'declared',
      painBlocked: hitsPainful,
      ...(hitsPainful
        ? {
            verdict: 'avoid',
            loadDelta: '—',
            volumeDelta: '—',
            text: 'kerüld ma — fájdalmat jeleztél',
          }
        : eased),
    };
  });
}
