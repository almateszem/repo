/**
 * Podium — a napló frissítése, amikor a lap újra előtérbe kerül
 * ------------------------------------------------------------------------
 * Ugyanaz a fiók két lapon vagy eszközön: a háttérben maradt lap a régi
 * naplót mutatja, és az első érintése azzal írná felül a máshol kipipált
 * szetteket — vagy másodszor is befejezné a máshol lezárt edzést.
 */

const text = (value) => String(value ?? '');

/** A napló tartalma összehasonlítható alakban (a szerveré és a felületé). */
function signature(body) {
  const empty = !body || body.done || !Array.isArray(body.exercises);
  const { name, exercises, planId, workoutId, programStep } = empty ? { exercises: [] } : body;
  const step = workoutId == null ? (programStep ?? body?.program) : null;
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

/** El nem mentett munkát sosem cserél le: a lekérés előtt és után is nézi. */
export function createReturnRefresh({ isSynced, readCurrent, fetchTemplate, replace }) {
  return async () => {
    if (!isSynced()) return;
    const template = await fetchTemplate();
    if (!isSynced() || signature(template) === signature(readCurrent())) return;
    replace(template);
  };
}
