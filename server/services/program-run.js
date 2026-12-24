/**
 * Podium — a blokkos program futtatása
 * ------------------------------------------------------------------------
 * Aktiválás (a hiányzó TM-ek és 1RM-ek bekérése), a mai programnap
 * kiszámolt súlyokkal, a léptetés az elvégzett edzések szerint, az ugratás,
 * és a szabályok TM-javaslatainak jóváhagyása.
 *
 * A haladás NEM a naptárhoz kötött: a program a következő elvégzetlen napot
 * adja. A TM-et csak ember írja át (aktiválás, jóváhagyás) — a szabály csak
 * javasol. A számítás a server/program/ tiszta moduljaiban van.
 */
import {
  addTrainingMax,
  clearWorkoutDraft,
  getAllExerciseMaxes,
  getCheckin,
  getCollection,
  getCycleWorkouts,
  getLatestWeight,
  getPlan,
  getProgramState,
  getTrainingMaxes,
  getTrueMaxes,
  getWorkoutDraft,
  getWorkouts,
  immediateTransaction,
  initProgramState,
  setActivePlan,
  setDeclaredMax,
  setProgramMid,
  setProgramPending,
  setProgramPos,
  startNextCycle,
  tagProgramWorkout,
  untagProgramWorkouts,
  getActivePlan,
  releasePlanDraft,
} from '../db.js';
import { roundToPlate } from '../program/formula.js';
import {
  buildDayWorkout,
  dayTitle,
  flattenDays,
  nextWeekStart,
  oneRmRefs,
  tmExercises,
} from '../program/program.js';
import { defaultStep, runStages } from '../program/rules.js';
import { readinessReport } from './session-plan.js';

const catalog = () => getCollection('exerciseCatalog') || [];
const isKg = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= 1000;

/** A gyakorlatok aktuális 1RM-je (exercise_maxes.max_1rm) a képletekhez. */
const oneRmMap = (userId) =>
  Object.fromEntries(getAllExerciseMaxes(userId).map((r) => [r.exercise_name, r.max_1rm]));

/** A képletek kiértékelési környezete (a sor gyakorlatát a hívó tölti ki). */
const evalContext = (userId) => ({
  trainingMaxes: getTrainingMaxes(userId),
  oneRms: oneRmMap(userId),
  bodyweight: getLatestWeight(userId),
});

/** A programozó képlet-környezete: ugyanaz, amivel a szerver számol (TM,
    1RM, legutóbbi testsúly), plusz a megadott gyakorlatok alap lépésköze.
    A felület előnézete és szabály-szerkesztője ebből dolgozik — korábban a
    testsúlyt nem ismerte („nincs testsúly"), a lépésközre pedig mindig
    2,5 kg-ot írt, miközben a szerver alsótestre 5 kg-ot ad. */
export function formulaContext(userId, names) {
  return {
    ...evalContext(userId),
    defaultSteps: Object.fromEntries(
      names.map((name) => [name, defaultStep(name, { steps: {} }, catalog())]),
    ),
  };
}

/** Mi hiányzik az aktiváláshoz: TM minden TM-es gyakorlatra (javaslat: az
    1RM 90%-a, 2,5 kg-ra kerekítve), és 1RM a képletekben hivatkozottakra. */
export function activationNeeds(userId, plan) {
  const tms = getTrainingMaxes(userId);
  const orm = oneRmMap(userId);
  return {
    trainingMaxes: tmExercises(plan.program)
      .filter((ex) => tms[ex] == null)
      .map((ex) => ({
        exercise: ex,
        suggested: orm[ex] != null ? roundToPlate(orm[ex] * 0.9) : null,
      })),
    oneRms: oneRmRefs(plan.program).filter((ex) => orm[ex] == null),
  };
}

/**
 * Aktiválás: a hiányzó értékek mentése, az állapot indítása (ha még nincs —
 * az újraaktiválás folytatás), és a terv aktívvá tétele.
 */
export function activateProgram(userId, plan, values, today) {
  return immediateTransaction(() => activate(userId, plan, values, today));
}

function activate(userId, plan, { trainingMaxes = {}, oneRms = {} }, today) {
  const needs = activationNeeds(userId, plan);
  const missing =
    needs.trainingMaxes.some((n) => !isKg(trainingMaxes[n.exercise])) ||
    needs.oneRms.some((ex) => !isKg(oneRms[ex]));
  if (missing) return { error: 'Hiányzó értékek', needs };

  for (const ex of needs.oneRms) setDeclaredMax(userId, ex, oneRms[ex], today);
  const current = getTrainingMaxes(userId);
  for (const [ex, tm] of Object.entries(trainingMaxes)) {
    if (!isKg(tm) || current[ex] === tm || !tmExercises(plan.program).includes(ex)) continue;
    const suggested = needs.trainingMaxes.find((n) => n.exercise === ex)?.suggested;
    addTrainingMax(userId, ex, tm, today, suggested === tm ? 'from1rm' : 'manual');
  }
  initProgramState(userId, plan.id, today, getTrueMaxes(userId));
  switchActivePlan(userId, plan.id, today);
  return { plan: getPlan(userId, plan.id) };
}

/** Másik terv aktiválása: a leváltott terv napja nem maradhat az Edzés
    oldalon az új helyett (releasePlanDraft). */
export function switchActivePlan(userId, planId, today) {
  return immediateTransaction(() => {
    const previous = getActivePlan(userId);
    const plan = setActivePlan(userId, planId, true, today);
    if (plan && previous && previous.id !== plan.id) {
      releasePlanDraft(userId, previous.id, { detach: previous.kind === 'program' });
    }
    return plan;
  });
}

const total = (plan) => flattenDays(plan.program).length;
const weekOf = (plan, pos) => flattenDays(plan.program)[pos]?.week ?? null;
const position = (plan, state) => ({
  cycle: state.cycle,
  pos: state.pos,
  total: total(plan),
  title: dayTitle(plan.program, state.pos),
});

/** A mai programnap (vagy a jóváhagyásra váró javaslat) az Edzés oldalnak. */
export function programTemplate(userId, plan, today) {
  let state = getProgramState(userId, plan.id);
  if (!state) {
    initProgramState(userId, plan.id, today, getTrueMaxes(userId));
    state = getProgramState(userId, plan.id);
  }
  if (state.pending) {
    return {
      source: 'program-review',
      planId: plan.id,
      program: { cycle: state.cycle },
      suggestions: state.pending,
    };
  }
  const pos = Math.min(state.pos, total(plan) - 1);
  const where = position(plan, { ...state, pos });
  if (state.mid) {
    return { source: 'program-mid', planId: plan.id, program: where, suggestions: state.mid };
  }
  const day = buildDayWorkout(plan.program, pos, evalContext(userId));
  return {
    source: 'program',
    name: day.name,
    exercises: day.exercises,
    planId: plan.id,
    workoutId: null,
    program: where,
    missing: day.missing,
  };
}

/** A programnap aznapi piszkozatához a program helyzete — vagy null, ha a
    piszkozat nem az aktív programé. Enélkül a piszkozat újratöltés után sima
    piszkozatként jött vissza: eltűnt a PROGRAM sáv és a hiányzó-érték
    figyelmeztetés, a befejezés után pedig nem töltődött be a következő nap.
    A nyitott javaslat (`mid`) is jön: a felület a piszkozat FÖLÉ teszi. */
export function programDraftInfo(userId, plan, draft) {
  if (draft?.planId !== plan.id) return null;
  const state = getProgramState(userId, plan.id);
  if (!state || state.pending) return null;
  const pos = Math.min(state.pos, total(plan) - 1);
  const day = buildDayWorkout(plan.program, pos, evalContext(userId));
  return {
    program: position(plan, { ...state, pos }),
    missing: day.missing,
    mid: state.mid ?? null,
  };
}

/** Miért nem menthető most programnapként ez az edzés — vagy null. Nyitott
    javaslatnál a mentés a pozíciót léptette volna, de a határ-szabályok
    végleg kimaradtak (a ciklus-értékelés sosem jött meg). Ugyanaz a szabály,
    mint az ugratásnál: előbb a döntés. A programon kívüli edzés mehet. */
export function programSaveBlock(userId, planId) {
  const plan = getActivePlan(userId);
  if (!plan || plan.kind !== 'program' || planId !== plan.id) return null;
  const state = getProgramState(userId, plan.id);
  if (state?.mid) return 'Előbb dönts a szabály javaslatáról — utána mentheted a programnapot.';
  if (state?.pending) {
    return 'A ciklus lezárult — előbb hagyd jóvá az új TM-eket, utána mentheted a programnapot.';
  }
  return null;
}

/** A felületen álló programnap már nem a program mostani napja: egy másik
    lapon vagy eszközön közben lezárták (vagy ugrottak). Enélkül a régi nap a
    KÖVETKEZŐ nap helyére mentődne, és az kimaradna. A `step` a sablonnal
    kapott { cycle, pos }; nélküle (régi kliens) nincs mihez mérni. */
export function programStepBlock(userId, planId, step) {
  const plan = getActivePlan(userId);
  if (!step || plan?.kind !== 'program' || planId !== plan.id) return null;
  const state = getProgramState(userId, plan.id);
  if (!state) return null;
  const pos = state.pending ? state.pos : Math.min(state.pos, total(plan) - 1);
  if (step.cycle === state.cycle && step.pos === pos) return null;
  return 'Ezt a programnapot egy másik lapon vagy eszközön már lezártad — töltsd újra az oldalt a következő naphoz.';
}

/** A programnapként küldött edzés terve: ha a program közben már nem aktív,
    az edzés szabad edzés (ugyanaz, mint a releasePlanDraft-nál). */
export function programPlanId(userId, planId, step) {
  return step && getActivePlan(userId)?.id !== planId ? null : planId;
}

/** A program piszkozatának törlése (ugratás, kikapcsolás). A piszkozat a
    RÉGI napé: ha megmaradna, a szerver azt adná vissza a program új helyzete
    helyett, és a régi nap befejezhető maradna a program azonosítójával. */
export function dropProgramDraft(userId, planId) {
  if (getWorkoutDraft(userId)?.planId === planId) clearWorkoutDraft(userId);
}

/** A szabályokhoz egy edzés napjának check-inje: a legnagyobb fájdalom, az
    alvásórák, és a mentéskor rögzített készenlét. */
function withCheckin(userId, workout) {
  const ci = getCheckin(userId, workout.date);
  /* A testtérkép nullát nem tárol: a kitöltött check-in jelölés nélkül azt
     jelenti, hogy semmi nem fáj. „Nincs adat" csak check-in nélkül van. */
  const pains = Object.values(ci?.pain ?? {}).filter((v) => Number.isFinite(v));
  if (ci) pains.push(0);
  return {
    ...workout,
    checkin: {
      pain: pains.length ? Math.max(...pains) : null,
      sleep: Number.isFinite(ci?.sleepHours) ? ci.sleepHours : null,
      readiness: workout.programReadiness ?? null,
    },
  };
}

/**
 * Egy határ átlépése (edzés, hét, ciklus vége) után a hozzá tartozó szabályok
 * láncban. A ciklus végén a javaslat a `pending`-be, közben a `mid`-be kerül.
 */
function afterBoundary(userId, plan, state, { workoutId = null, leftWeek = null }) {
  const cycle = getCycleWorkouts(userId, plan.id, state.cycle).map((w) => withCheckin(userId, w));
  const days = flattenDays(plan.program);
  const stages = [];
  if (workoutId != null) {
    const w = cycle.find((x) => x.id === workoutId);
    if (w) stages.push({ on: 'workout', workouts: [w] });
  }
  if (leftWeek != null) {
    stages.push({
      on: 'week',
      workouts: cycle.filter((w) => days[w.programPos]?.week === leftWeek),
    });
  }
  const end = state.pos >= days.length;
  if (end) stages.push({ on: 'cycle', workouts: cycle });
  const items = runStages({
    program: plan.program,
    stages,
    trainingMaxes: getTrainingMaxes(userId),
    baselineMaxes: state.baseline,
    catalog: catalog(),
    ctx: { oneRms: oneRmMap(userId), bodyweight: getLatestWeight(userId) },
    isCycleEnd: end,
  });
  if (end) setProgramPending(userId, plan.id, items);
  else if (items.length) setProgramMid(userId, plan.id, items);
}

/** Mentett edzés után: ha az aktív program napja volt, lép egyet (egyszer). */
export function onWorkoutSaved(userId, workout, today) {
  const plan = getActivePlan(userId);
  if (!plan || plan.kind !== 'program' || !workout || workout.planId !== plan.id) return;
  const state = getProgramState(userId, plan.id);
  /* Nyitott javaslatnál vagy lezárt ciklusnál nem léptet: a mentést a
     programSaveBlock már a route-on megfogja, ez csak a védőháló. */
  if (!state || state.pending || state.mid) return;
  const pos = Math.min(state.pos, total(plan) - 1);
  const report = readinessReport(
    userId,
    today,
    getWorkouts(userId).filter((w) => w.id !== workout.id),
  );
  /* A szabályok az időszak legalacsonyabb készenlétét nézik. Hiányzó
     válaszoknál a motor korlátozza a pontszámot (recovery.js → NO_CHECKIN_CAP): az hiányzó
     adat, nem alacsony készenlét, és nem indíthat el egy szabályt. */
  const measured = report.checkin.present && !report.cappedByMissing;
  const readiness = measured ? report.overall : null;
  if (!tagProgramWorkout(userId, workout.id, state.cycle, pos, readiness)) return;
  const next = pos + 1;
  setProgramPos(userId, plan.id, next);
  const leftWeek = weekOf(plan, next) !== weekOf(plan, pos) ? weekOf(plan, pos) : null;
  afterBoundary(userId, plan, { ...state, pos: next }, { workoutId: workout.id, leftWeek });
}

/** Ugratás: a következő nap, a következő hét, vagy a ciklus vége. */
export function skipProgram(userId, plan, to) {
  return immediateTransaction(() => skip(userId, plan, to));
}

function skip(userId, plan, to) {
  const state = getProgramState(userId, plan.id);
  if (!state) return { error: 'A program még nincs aktiválva.' };
  if (state.pending) return { error: 'A ciklus lezárult — előbb hagyd jóvá a TM-eket.' };
  if (state.mid) return { error: 'Előbb dönts a szabály javaslatáról.' };
  const n = total(plan);
  const pos = Math.min(state.pos, n - 1);
  let next;
  if (to === 'day') next = pos + 1;
  else if (to === 'week') next = nextWeekStart(plan.program, pos);
  else if (to === 'cycle-end') next = n;
  else return { error: 'Ismeretlen ugratás.' };
  setProgramPos(userId, plan.id, next);
  dropProgramDraft(userId, plan.id);
  const leftWeek = weekOf(plan, next) !== weekOf(plan, pos) ? weekOf(plan, pos) : null;
  afterBoundary(userId, plan, { ...state, pos: next }, { leftWeek });
  return getProgramState(userId, plan.id);
}

/** „Előző nap": egy nap vissza a ciklusban (véletlen befejezés vagy ugratás
    után). A visszalépett naptól kezdve a ciklus edzéseiről lekerül a
    programjelölés — az edzések a naplóban maradnak, de az újra elvégzett nap
    nem duplázódik a ciklus statisztikáiban. A közben elfogadott TM-változás
    marad. Ugyanazok a tiltások, mint az ugratásnál; ciklushatáron át nincs. */
export function stepBackProgram(userId, plan) {
  return immediateTransaction(() => stepBack(userId, plan));
}

function stepBack(userId, plan) {
  const state = getProgramState(userId, plan.id);
  if (!state) return { error: 'A program még nincs aktiválva.' };
  if (state.pending) return { error: 'A ciklus lezárult — előbb hagyd jóvá a TM-eket.' };
  if (state.mid) return { error: 'Előbb dönts a szabály javaslatáról.' };
  const pos = Math.min(state.pos, total(plan) - 1);
  if (pos <= 0) return { error: 'A ciklus első napjáról nem lehet visszalépni.' };
  const back = pos - 1;
  untagProgramWorkouts(userId, plan.id, state.cycle, back);
  setProgramPos(userId, plan.id, back);
  dropProgramDraft(userId, plan.id);
  return getProgramState(userId, plan.id);
}

/** A javaslat értékei a döntésekkel: az átírt érték, különben a javasolt. */
const decided = (items, decisions) =>
  items.map((s) => ({
    exercise: s.exercise,
    tm: isKg(decisions?.[s.exercise]) ? decisions[s.exercise] : s.suggested,
  }));

/** A ciklus végi TM-ek jóváhagyása, és a következő ciklus indítása. */
export function approveReview(userId, plan, decisions, today) {
  const state = getProgramState(userId, plan.id);
  if (!state?.pending) return { error: 'Nincs jóváhagyásra váró áttekintés.' };
  immediateTransaction(() => {
    for (const { exercise, tm } of decided(state.pending, decisions))
      addTrainingMax(userId, exercise, tm, today, 'review');
    startNextCycle(userId, plan.id, today, getTrueMaxes(userId));
  });
  return getProgramState(userId, plan.id);
}

/** Döntés a ciklus közbeni javaslatról: `decisions` objektum = elfogadás
    (onnan építkeznek tovább a szabályok), `null` = elvetés. */
export function decideMid(userId, plan, decisions, today) {
  const state = getProgramState(userId, plan.id);
  if (!state?.mid) return { error: 'Nincs függő javaslat.' };
  immediateTransaction(() => {
    if (decisions) {
      for (const { exercise, tm } of decided(state.mid, decisions))
        addTrainingMax(userId, exercise, tm, today, 'rule');
    }
    setProgramMid(userId, plan.id, null);
  });
  return getProgramState(userId, plan.id);
}

/** Az aktív program szerkesztése után: ha a pozíció megszűnt, a program
    utolsó napjára áll (áttekintés alatt nem nyúl hozzá). */
export function clampAfterEdit(userId, plan) {
  const state = getProgramState(userId, plan.id);
  if (!state || state.pending) return;
  const last = total(plan) - 1;
  if (state.pos > last) setProgramPos(userId, plan.id, last);
}
