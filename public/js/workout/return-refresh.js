/**
 * Podium — a napló frissítése, amikor a lap újra előtérbe kerül
 * ------------------------------------------------------------------------
 * Ugyanaz a fiók két lapon vagy eszközön: a háttérben maradt lap a régi
 * naplót mutatja, és az első érintése azzal írná felül a máshol kipipált
 * szetteket — vagy másodszor is befejezné a máshol lezárt edzést.
 */

const text = (value) => String(value ?? '');

/** A napló tartalma összehasonlítható alakban (a szerveré és a felületé). A
    tárolt piszkozat a program helyzetét nem ismeri — ott `withStep: false`. */
function signature(body, { withStep = true } = {}) {
  const empty = !body || body.done || !Array.isArray(body.exercises);
  const { name, exercises, planId, workoutId, programStep } = empty ? { exercises: [] } : body;
  const step = withStep && workoutId == null ? (programStep ?? body?.program) : null;
  return JSON.stringify([
    text(name).trim(),
    exercises.map((exercise) => [
      exercise.name,
      (exercise.sets ?? []).map((set) =>
        [set.reps, set.weight, set.rpe, set.duration, set.done === true].map(text),
      ),
    ]),
    planId ?? null,
    workoutId ?? null,
    step ? [step.cycle, step.pos ?? null] : null,
  ]);
}

const hasDone = (body) =>
  (body?.exercises ?? []).some((exercise) => (exercise.sets ?? []).some((set) => set.done));

/** El nem mentett munkát sosem cserél le: a lekérés előtt és után is nézi.
    Előbb a TÁROLT piszkozathoz mér: ha az ugyanaz, máshol nem változott semmi.
    A mai sablon önmagában félrevezet — éjfél után a mai tervet adja, és a
    megkezdett edzést (vagy a beírt nevet) váltaná le vele. */
export function createReturnRefresh({ isSynced, readCurrent, fetchDraft, fetchTemplate, replace }) {
  return async () => {
    if (!isSynced()) return;
    const [stored, today] = await Promise.all([fetchDraft(), fetchTemplate()]);
    if (!isSynced()) return;
    const current = readCurrent();
    const stepless = { withStep: false };
    if (signature(stored, stepless) === signature(current, stepless)) return;
    // Tegnapi, máshol továbbvitt edzés: az jön át, nem a mai terv
    const carriedOn = hasDone(stored) && hasDone(current) && today?.source !== 'draft';
    const template = carriedOn ? { source: 'draft', ...stored } : today;
    if (signature(template) === signature(current)) return;
    replace(template);
  };
}
