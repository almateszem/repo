/**
 * Podium — az edzés-összegző adatai
 * ------------------------------------------------------------------------
 * Az edzés-óra (az első pipa indítja), az edzésnapló pillanatnyi összegzése
 * és az utoljára lezárt edzés pillanatképe. A kirajzolás a
 * summary.js-é: az paraméterként kapja az összegzést.
 */
import { $, $$ } from '../shared/dom.js';
import { prefs } from '../shared/prefs.js';

/** Egy edzés reális felső határa — ennél régebbi kezdés elfelejtett
    (nem lezárt) edzésre utal, nem a mostanira. */
const MAX_WORKOUT_HOURS = 8;

/** Az edzés kezdetének rögzítése (prefs): az első szett-pipa indítja.
    Terv-betöltéskor nullázódik — onnan új edzés számít. Nem a naptári nap
    dönt: az éjfél utáni pipa ugyanannak az edzésnek a része. */
export const WORKOUT_START_KEY = 'workoutStart';

export const markWorkoutStarted = () => {
  const start = prefs.get(WORKOUT_START_KEY, null);
  if (!start || Date.now() - start.ts > MAX_WORKOUT_HOURS * 3_600_000)
    prefs.set(WORKOUT_START_KEY, { ts: Date.now() });
};

/** Az edzés kezdete óta eltelt percek. A kezdés időbélyegéből számol, nem a
    naptári napból: így az éjfélen átnyúló edzés is a valós hosszát mutatja
    (korábban ilyenkor 0 percet írt ki). */
const workoutMinutes = () => {
  const start = prefs.get(WORKOUT_START_KEY, null);
  if (!start) return 0;
  const elapsedMinutes = Math.round((Date.now() - start.ts) / 60000);
  if (elapsedMinutes > MAX_WORKOUT_HOURS * 60) return 0;
  return Math.max(1, elapsedMinutes);
};

/** Az utoljára lezárt edzés összegzése. Az „Edzés befejezése" a naplót
    lezárja és kiüríti, ezért az összegző értékeit a lezárás pillanatában
    rögzítjük — az élő DOM-ból már nem lennének kiolvashatók. */
export let lastSummary = null;

/** Az edzésnapló pillanatnyi állapotának összegzése (a lezáráskor és a
    mély-linkkel megnyitott összegzőnél is ez számol). */
export function summarizeWorkout() {
  const workoutPage = $('.app-page[data-page="workout"]');
  const checks = $$('.wk-set-list .wk-set-check', workoutPage);
  const done = checks.filter((check) => check.getAttribute('aria-pressed') === 'true').length;
  return {
    name: $('#workout-name').value.trim() || 'Edzés',
    done,
    total: checks.length,
    minutes: done === 0 ? 0 : workoutMinutes(),
    hasPr: $$('.wk-exercise-head .wk-pr', workoutPage).some(
      (el) => el.getAttribute('aria-pressed') === 'true',
    ),
  };
}

export const setLastSummary = (summary) => {
  lastSummary = summary;
};
