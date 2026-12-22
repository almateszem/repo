/**
 * A Regeneráció oldal felső részének tiszta logikája — DOM nélkül.
 *
 * A kirajzolás (recovery-view.js) csak fogyasztja: ami itt dől el, az
 * egységtesztből ellenőrizhető (recovery-map.test.js). A szám mindig a
 * szerver riportjából jön (server/recovery.js computeReadiness); itt csak
 * válogatás, sorrend és geometria van.
 */

/** 40% alatt a csoport a „Ma kíméld" listára kerül. Csak megjelenítési
    szűrő: a szerver nem használja, a riport formátuma nem függ tőle. (A
    szerver ajánlójának „regenerált" határa a READY_THRESHOLD = 80 a
    server/suggestions.js-ben — az a gyűrű zöld küszöbének párja.) */
export const RC_SPARE_BELOW = 40;

/** Ettől zöld a gyűrű („80%+ kész"). A szerver párja: READY_THRESHOLD. */
const RC_READY_FROM = 80;

/** Egy izomcsoport gyűrűjének állapota. A `known: false` csoport 100-asa nem
    eredmény, hanem adathiány — ezért ott nincs szám, csak „—". A riportból
    hiányzó csoport (null / undefined) ugyanígy adathiány, nem hiba. */
export function ringState(muscle) {
  if (!muscle || muscle.known === false)
    return { tone: 'none', value: null, sore: false, pain: false };
  return {
    tone: muscle.readiness >= RC_READY_FROM ? 'ok' : 'rest',
    value: muscle.readiness,
    sore: (muscle.soreness ?? 0) > 0,
    pain: (muscle.pain ?? 0) > 0,
  };
}

/** A „Ma kíméld" lista: az ismert, küszöb alatti csoportok, a legfáradtabb
    elöl. Azonos értéknél a riport (= a felület) sorrendje marad. */
export function spareList(muscles = []) {
  return (muscles ?? [])
    .filter((muscle) => muscle.known !== false && muscle.readiness < RC_SPARE_BELOW)
    .map((muscle, index) => ({ muscle, index }))
    .sort((a, b) => a.muscle.readiness - b.muscle.readiness || a.index - b.index)
    .map(({ muscle }) => {
      const state = ringState(muscle);
      return {
        key: muscle.key,
        label: muscle.label,
        readiness: muscle.readiness,
        sore: state.sore,
        pain: state.pain,
      };
    });
}

/** A gyakorlat-ajánlás verdiktjei, amelyek csökkentést vagy kihagyást kérnek. */
const HELD_BACK_VERDICTS = ['volume', 'reduce', 'skip', 'avoid'];

/** Az idegrendszeri készenlét ez alatt „enyhén terhelt" (lásd a CNS-kártya
    szövege): a nehéz, maximum-közeli munkát nem javasoljuk. */
const CNS_FRESH_MIN = 80;

/** Ez alatt kimerült: a szerver is itt veszi vissza a nehéz alapgyakorlatokat
    (server/exercise-advice.js → LOW_CNS). */
export const CNS_EXHAUSTED_BELOW = 30;

/** Az Áttekintő ítélet-mondatában a részletekre utaló szövegrész — a
    kirajzolás (dashboard/dashboard.js) ezt a részt a Regenerációra linkeli. */
export const DETAILS_ON_RECOVERY = 'részletek a Regeneráción';

/** Az összpontszám melletti egymondatos ítélet; null, ha nincs összpontszám
    (a hívó ilyenkor a „nincs adat" szöveget írja ki).

    Az összpontszám, a CNS és a gyakorlat-ajánlások KÜLÖN mérőszámok, ezért a
    „ma mehet a nehezebb edzés" akkor is kijöhetett (92), amikor lejjebb az
    idegrendszer 78%-on állt, és egy gyakorlat csökkentett terhelést kért. Az
    ítélet ezért a lejjebb látható jelzéseket is figyelembe veszi, hogy a lap
    ne mondjon ellent önmagának.

    A `details` mondja meg, hol vannak a részletek: a Regeneráción „lent"
    ('below'), az Áttekintőn a Regeneráció oldalon ('recovery'). */
export function verdictText(report, { details = 'below' } = {}) {
  const overall = report?.overall;
  if (overall === null || overall === undefined) return null;

  const cns = report.cns?.readiness;
  const heldBack = (report.exercises ?? []).some((lift) =>
    HELD_BACK_VERDICTS.includes(lift.verdict),
  );
  const cnsTired = cns !== null && cns !== undefined && cns < CNS_FRESH_MIN;
  const where = details === 'recovery' ? DETAILS_ON_RECOVERY : 'részletek lent';

  /* Kimerült idegrendszernél a jó összpontszám (alvás, közérzet) sem „rendben
     vagy": lejjebb ugyanez a lap a nehéz emelés ellen szól. */
  if (overall >= 70 && cns !== null && cns !== undefined && cns < CNS_EXHAUSTED_BELOW) {
    return `Az idegrendszered kimerült — ma könnyebb nap javasolt, ${where}.`;
  }
  if (overall >= 85) {
    return heldBack || cnsTired
      ? `Jó állapotban vagy — de a nehéz munkát korlátozd, ${where}.`
      : 'Készen állsz — ma mehet a nehezebb edzés.';
  }
  if (overall >= 70) {
    return heldBack
      ? `Rendben vagy — egyes gyakorlatoknál vissza kell venni, ${where}.`
      : 'Rendben vagy — tartsd a tervezett terhelést.';
  }
  /* A pontszám a hiányzó válaszok korlátja (recovery.js → NO_CHECKIN_CAP): ez
     hiányzó adat, nem fáradtság. Ami a korlát ALATT van, az a naplóból jön. */
  if (report.cappedByMissing) {
    return 'Töltsd ki a teljes mai check-int — enélkül a pontszám csak becslés.';
  }
  return overall >= 55
    ? 'Fáradt vagy — érdemes visszavenni a volumenből.'
    : 'A tested pihenést kér — ma inkább könnyű nap.';
}

/** Az Áttekintő kétsoros idézete: ugyanaz az ítélet, mint a Regeneráción
    (verdictText), a gondolatjel után megtörve. A dashboard válaszában a
    pontszám neve `readiness`, nem `overall`. */
export function dashboardQuote(dashboard) {
  const text = verdictText(
    { ...dashboard, overall: dashboard?.readiness },
    { details: 'recovery' }, // az Áttekintőn nincsenek „lent" részletek
  );
  if (text === null) return ['Még nincs elég adat a készenléthez —', 'töltsd ki a napi check-int.'];
  const cut = text.indexOf('— ') + 1;
  return [text.slice(0, cut), text.slice(cut + 1)];
}

/** A gyűrű kitöltetlen ívének hossza (stroke-dashoffset) egy 0–100 értékhez. */
export function ringDashOffset(value, r) {
  const circumference = 2 * Math.PI * r;
  const clamped = Math.min(Math.max(value, 0), 100);
  return circumference * (1 - clamped / 100);
}

/** A komponens-bontás két része: a jelen lévő sorok és a hiányzók címkéi
    („Nincs adat: közérzet, …"). */
export function componentSummary(components = []) {
  const list = components ?? [];
  return {
    present: list
      .filter((component) => component.present)
      .map(({ key, label, score, weight }) => ({ key, label, score, weight })),
    missing: list.filter((component) => !component.present).map((c) => c.label),
  };
}

/** Az izom-komponens sora alatti magyarázat: hány csoportból jön az érték, és
    hány csoportról nincs adat. Ha egyikről sincs, nincs mit mondani.
    NEM „átlag": a szerver soft-mint számol (átlag − 0,5·(átlag − minimum),
    ld. server/recovery.js), hogy egy tönkrement csoport ne tűnjön el a
    többi között — a felirat ezt mondja ki röviden. */
export function muscleNote(muscles = []) {
  const list = muscles ?? [];
  const known = list.filter((muscle) => muscle.known !== false).length;
  if (known === 0) return null;
  const unknown = list.length - known;
  const base = `${known} izomcsoportból, a leggyengébb felé súlyozva`;
  return unknown > 0 ? `${base} · ${unknown} csoport adat nélkül` : base;
}

/** A szokatlan terhelést (új gyakorlat, hosszú kihagyás) kapott csoportok
    rövid magyarázata a térkép alá, amíg még nem álltak helyre. Null, ha nincs ilyen. */
export function unusualNote(muscles = []) {
  const list = (muscles ?? []).filter(
    (muscle) => muscle.known !== false && muscle.readiness < RC_READY_FROM,
  );
  const labels = (reason) =>
    list.filter((muscle) => muscle.unusual === reason).map((muscle) => muscle.label);
  const parts = [];
  const novel = labels('novelty');
  const gap = labels('gap');
  if (novel.length) parts.push(`új gyakorlat: ${novel.join(', ')}`);
  if (gap.length) parts.push(`hosszú kihagyás után: ${gap.join(', ')}`);
  if (!parts.length) return null;
  return `Szokatlan terhelés (${parts.join('; ')}), ezért ezek lassabban regenerálódnak.`;
}

/** Egyszerre egy nézet látszik; a gyűrűk a figura két oldalán. */
export const MAP_COLUMNS = {
  front: { left: ['shoulders', 'chest', 'biceps'], right: ['core', 'quads'] },
  back: {
    left: ['traps', 'back', 'triceps', 'lowerBack'],
    right: ['glutes', 'hamstrings', 'calves'],
  },
};
