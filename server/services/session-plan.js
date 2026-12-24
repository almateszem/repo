/**
 * Podium — a mai edzés és a készenlét
 * ------------------------------------------------------------------------
 * A mai napló sablonja (workoutTemplate), a készenléti riport, és a
 * készenlét-alapú javaslat alkalmazása (session-advice.js) — több route-fájl
 * közös szolgáltatásai.
 */
import { streakFromDates } from '../coaching.js';
import { shiftDate } from '../dates.js';
import {
  getActivePlan,
  getAdviceReduced,
  getLayoffWeights,
  getCheckins,
  getCollection,
  getDeclaredMaxes,
  getNutritionTotals,
  getPlanForDay,
  getWaterDay,
  getWeightLog,
  getWorkoutDraft,
  getWorkouts,
  getWorkoutsSince,
  hasDoneSet,
  markAdviceReduced,
  saveWorkoutDraft,
} from '../db.js';
import { cycleDay } from '../plan-week.js';
import { normalizeName } from '../muscles.js';
import { computeReadiness } from '../recovery.js';
import { applyAdvice, sessionAdvice } from '../session-advice.js';
import { programDraftInfo, programTemplate } from './program-run.js';

/** Egy mentett edzés vagy piszkozat ehhez a tervhez tartozik-e. Azonosító
    szerint párosítunk, névre csak a plan_id oszlop előtt mentett (régi)
    bejegyzéseknél esünk vissza — két azonos nevű terv így nem osztozik
    egymás haladásán. */
export function belongsToPlan(entry, plan) {
  return entry.planId != null ? entry.planId === plan.id : entry.name === plan.name;
}

/** A TEGNAP megkezdett (kipipált), be nem fejezett új edzés piszkozata, ha
    heti terv aktív — különben null. Ez a mai terv elé kerül, és a saját napján
    marad: a mai terv csak a befejezése után jön, és addig nem számít késznek.
    A blokkos program napja nem naptári nap, arra a workoutTemplate külön
    szabálya áll. */
function carriedDraft(userId, today) {
  const draft = getWorkoutDraft(userId);
  if (!draft || draft.workoutId !== null || draft.date !== shiftDate(today, -1)) return null;
  const plan = getActivePlan(userId);
  return plan && plan.kind !== 'program' && hasDoneSet(draft.exercises) ? draft : null;
}

/** Melyik naphoz tartozik a mentett napló: a tegnapról áthozott edzés
    folytatása tegnapi, minden más mai. */
export function workoutDate(userId, today, { planId, workoutId = null, exercises }) {
  const carried = carriedDraft(userId, today);
  const continues =
    carried && workoutId === null && carried.planId === planId && hasDoneSet(exercises);
  return continues ? carried.date : today;
}

/** Az Edzés oldal induló tartalma, prioritás szerint: aznapi piszkozat →
    a mai hétnapra ütemezett terv → korábbi (nem mai) piszkozat → null
    (ilyenkor a kliens üres edzésnaplót mutat). Így éjfél után a napra
    beállított terv automatikusan az edzésnaplóba töltődik, de egy megkezdett
    mai edzést sosem ír felül. A dashboard edzésneve is ebből jön.

    Három kivétel: a tegnap megkezdett edzés heti tervnél is megmarad, amíg
    be nem fejezik (carriedDraft); a gyakorlat nélküli piszkozat (kiürített napló) nem előzi meg
    a mai tervet, és az aktív program TEGNAP félbehagyott, kipipált napja
    megmarad — a program napja nem naptári nap, éjfélkor nem jár le. */
export function workoutTemplate(userId, today) {
  /* A workoutId is átmegy: ha a piszkozat egy VISSZANYITOTT edzésé, akkor a
     felület újratöltés után is tudja, hogy javítás van folyamatban — különben
     a befejezés új, MAI edzést hozna létre a javítás helyett. */
  const fromDraft = (draft) => ({
    source: 'draft',
    name: draft.name,
    exercises: draft.exercises,
    planId: draft.planId,
    workoutId: draft.workoutId,
  });

  const carried = carriedDraft(userId, today);
  if (carried) return { ...fromDraft(carried), carried: true };

  const draft = getWorkoutDraft(userId);
  const activePlan = getActivePlan(userId);
  const emptied = draft && draft.exercises.length === 0 && draft.workoutId === null;
  const unfinished =
    draft &&
    activePlan?.kind === 'program' &&
    draft.planId === activePlan.id &&
    draft.workoutId === null &&
    draft.date === shiftDate(today, -1) &&
    hasDoneSet(draft.exercises);
  if (draft && !emptied && (draft.date === today || unfinished)) {
    /* A programnap piszkozata a program helyzetével együtt: a felület ebből
       tudja, hogy programnap (sáv, befejezés utáni következő nap). */
    const info = activePlan?.kind === 'program' && programDraftInfo(userId, activePlan, draft);
    return info ? { ...fromDraft(draft), ...info } : fromDraft(draft);
  }

  /* Blokkos program: nem a naptár, hanem a haladás dönt — a következő
     elvégzetlen nap (vagy a jóváhagyásra váró TM-javaslat). Az egyszerű
     terv ága ilyenkor nem fut. */
  if (activePlan?.kind === 'program') return programTemplate(userId, activePlan, today);
  const plan = activePlan && getPlanForDay(userId, cycleDay(activePlan, today));
  if (plan) {
    /* A ma már befejezett nap jelölve megy ki: az Edzés oldal nem tölti be
       újra (másodszor is menthető lenne), az Áttekintő késznek mutatja. */
    const done = getWorkoutsSince(userId, today).some(
      (workout) => workout.date === today && belongsToPlan(workout, plan),
    );
    return {
      source: 'plan',
      done,
      name: plan.name,
      exercises: plan.exercises,
      planId: plan.id,
      workoutId: null,
    };
  }
  if (draft && !(emptied && !draft.name)) return fromDraft(draft);
  return null;
}

/** A mai edzésre vonatkozó javaslat (session-advice.js). A készenlétet csak
    akkor számolja, ha a mai naplóban van mit átnézni. */
export function adviceFor(
  userId,
  todayDate,
  template = workoutTemplate(userId, todayDate),
  loadWorkouts = undefined,
) {
  // A ma már befejezett nap szettjein nincs mit könnyíteni
  const pending = template?.done ? null : template;
  const empty = !Array.isArray(pending?.exercises) || pending.exercises.length === 0;
  return sessionAdvice(
    pending,
    empty ? null : readinessReport(userId, todayDate, loadWorkouts?.()),
    getCollection('exerciseCatalog') || [],
    getAdviceReduced(userId, todayDate),
    getLayoffWeights(userId),
  );
}

/** A javaslat alkalmazása a mai naplóra.

    A javaslatokat ÚJRASZÁMOLJUK — a kliens listáját nem fogadjuk el
    bemenetként. Enélkül egy hamisított kérés tetszőleges gyakorlatot
    törölhetne a naplóból. */
export function applySessionAdvice(userId, todayDate, token, loadWorkouts = undefined) {
  const template = workoutTemplate(userId, todayDate);
  const { items, token: current } = adviceFor(userId, todayDate, template, loadWorkouts);
  // Előbb az elavultság: a már elfogadott javaslatra üres lista jön, de a
  // második kattintásnak ott is a friss naplót kell kapnia.
  if (token !== current) return { applied: 0, stale: true };
  if (items.length === 0) return { applied: 0 };

  const exercises = applyAdvice(template.exercises, items);

  /* A piszkozat DÁTUMA marad, ami volt, ha a javaslat a piszkozatból
     dolgozott — így az elfogadás nem datálja át némán egy korábbi,
     félbehagyott edzést. Ha a mai TERVBŐL (a tegnapi piszkozat helyett), akkor
     mai: a felület is a mai tervet mutatja. A workoutId is marad: egy
     javításra visszanyitott edzés különben a befejezéskor új edzés lenne. */
  const draft = getWorkoutDraft(userId);
  saveWorkoutDraft(
    userId,
    template.name,
    exercises,
    template.source === 'draft' ? draft.date : todayDate,
    template.planId ?? null,
    template.workoutId ?? null,
  );
  const reduced = items.filter((item) => item.action === 'reduce').map((item) => item.name);
  const layoffWeights = Object.fromEntries(
    items
      .filter((item) => item.layoffWeight !== undefined)
      .map((item) => [normalizeName(item.name), item.layoffWeight]),
  );
  if (reduced.length > 0) markAdviceReduced(userId, todayDate, reduced, layoffWeights);
  return { applied: items.length };
}

/** Hány napja edzel megszakítás nélkül. A mai naptól számol visszafelé; ha ma
    még nem volt edzés, tegnaptól — így a sorozat nem törik meg attól, hogy a
    mai edzés még előtted áll.
    A mentett edzéseket és a mai napot is a hívó adja át: a getWorkouts() a
    fiókok bevezetése óta kötelező `userId`-t vár, a nap pedig a KLIENS
    naptárából jön (req.today), nem a szerver helyi idejéből. */
export function trainingStreak(workouts, today) {
  return streakFromDates(
    workouts.map((workout) => workout.date),
    today,
  );
}

/** A teljes készenléti riport összeállítása. Az adatgyűjtés itt van, a
    SZÁMÍTÁS a recovery.js-ben — az a modul nem ismeri az adatbázist, ezért
    külön tesztelhető (server/recovery.test.js). */
/** A motor táplálkozási bemenete: a mai és a tegnapi összesítő, a hozzájuk
    tartozó folyadékkal (literben, a víznaplóból; kortyok nélkül null). A motor
    a tegnapi bevitelt preferálja (reggel a mai még előtted van), és a maira
    esik vissza, ha tegnapról nincs naplózás. */
export function nutritionInput(userId, todayDate) {
  const yesterday = shiftDate(todayDate, -1);
  const liters = (date) => {
    const day = getWaterDay(userId, date);
    return day.entries.length > 0 ? day.totalMl / 1000 : null;
  };
  return {
    today: getNutritionTotals(userId, todayDate),
    yesterday: getNutritionTotals(userId, yesterday),
    hydration: { today: liters(todayDate), yesterday: liters(yesterday) },
  };
}

export function readinessReport(userId, todayDate, workouts = getWorkouts(userId)) {
  return computeReadiness({
    checkins: getCheckins(userId, 60),
    workouts,
    nutrition: nutritionInput(userId, todayDate),
    weightLog: getWeightLog(userId),
    catalog: getCollection('exerciseCatalog') || [],
    // Az erőfelmérésen bemondott csúcsok: ezekből is lesz gyakorlat-ajánlás,
    // akkor is, ha a fiók még egyetlen edzést sem naplózott.
    declaredMaxes: getDeclaredMaxes(userId),
    today: todayDate,
  });
}
