/** A készenléti riport és az izomtérkép kirajzolása. A skálák és a készenléti
    címkék a shared/readiness.js-ben vannak. */

import { $, cloneTemplate } from '../shared/dom.js';
import {
  MAP_COLUMNS,
  RC_SPARE_BELOW,
  componentSummary,
  muscleNote,
  ringDashOffset,
  ringState,
  spareList,
  unusualNote,
  verdictText,
} from './recovery-map.js';
import {
  CONFIDENCE_LABELS,
  MUSCLE_GROUPS,
  hasReadiness,
  readinessTone,
} from '../shared/readiness.js';

const MUSCLE_LABELS = new Map(MUSCLE_GROUPS);

/** A részletes blokk közérzet-skálája (ugyanaz a komponens). */
const MOOD_SCALE = ['mood', 'Közérzet', ['beteg vagyok', 'remekül']];

/* A készenlét NULL, ha a motornak nincs mire alapoznia (vadonatúj fiók: se
   check-in, se naplózott edzés). Ezt sem 0-nak, sem 100-nak nem szabad
   mutatni — előbbi „pihenj ma"-t, utóbbi „tökéletes állapot"-ot állítana
   ott, ahol semmit nem tudunk. (server/recovery.js) */
const NO_READINESS_TEXT =
  'Még nincs elég adat a készenléthez — töltsd ki a napi check-int, ' + 'vagy naplózz egy edzést.';

/** Egy jelző-pötty (izomláz / fájdalom) a „Ma kíméld" sorhoz és a
    gyűrűk alá. A felolvasó a címkét kapja, nem a színt. */
function dot(kind, label) {
  const el = document.createElement('span');
  el.className = `rc-dot rc-dot--${kind}`;
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', label);
  return el;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl(name, attrs = {}) {
  const el = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, String(value));
  return el;
}

/** A felolvasó szövege: név, érték vagy „nincs adat", jelzések. */
function ringAria(muscle, state) {
  const parts = [muscle.label, state.tone === 'none' ? 'nincs adat' : `${state.value}%`];
  if (state.sore) parts.push('izomláz');
  if (state.pain) parts.push('fájdalom');
  return parts.join(', ');
}

/** Egy gyűrű HTML-elemként. A `size` a pixelméret. */
function compactRing(muscle, size) {
  const state = ringState(muscle);
  const r = size / 2 - 3;
  const c = size / 2;
  const item = document.createElement('div');
  item.className = `rc-cring rc-ring--${state.tone}`;
  item.setAttribute('role', 'img');
  item.setAttribute('aria-label', ringAria(muscle, state));

  const box = document.createElement('div');
  box.className = 'rc-cring-box';
  box.style.width = box.style.height = `${size}px`;
  const svg = svgEl('svg', {
    width: size,
    height: size,
    viewBox: `0 0 ${size} ${size}`,
    'aria-hidden': 'true',
  });
  if (state.tone === 'none') {
    svg.append(svgEl('circle', { class: 'rc-ring-empty', cx: c, cy: c, r }));
  } else {
    svg.append(svgEl('circle', { class: 'rc-ring-bg', cx: c, cy: c, r }));
    svg.append(
      svgEl('circle', {
        class: 'rc-ring-fg',
        cx: c,
        cy: c,
        r,
        'stroke-dasharray': (2 * Math.PI * r).toFixed(2),
        'stroke-dashoffset': ringDashOffset(state.value, r).toFixed(2),
        transform: `rotate(-90 ${c} ${c})`,
      }),
    );
  }
  const num = document.createElement('span');
  num.className = 'rc-cring-num';
  num.textContent = state.tone === 'none' ? '—' : String(state.value);
  if (state.tone !== 'none') {
    const pct = document.createElement('span');
    pct.className = 'rc-cring-pct';
    pct.textContent = '%';
    num.append(pct);
  }
  box.append(svg, num);

  const label = document.createElement('span');
  label.className = 'rc-cring-label';
  label.textContent = muscle.label;
  // Adat nélkül a felirat alá „Nincs adat” kerül.
  if (state.tone === 'none') {
    const none = document.createElement('span');
    none.className = 'rc-cring-none';
    none.textContent = 'Nincs adat';
    label.append(none);
  }
  const dots = document.createElement('span');
  dots.className = 'rc-cring-dots';
  if (state.sore) dots.append(dot('sore', 'izomláz'));
  if (state.pain) dots.append(dot('pain', 'fájdalom'));
  item.append(box, label, dots);
  return item;
}

function figureImg(view) {
  const img = document.createElement('img');
  img.className = 'rc-figure';
  img.src = `img/body-${view}.svg`;
  // Díszítő kép: az információt a gyűrűk hordozzák .
  img.alt = '';
  return img;
}

/** A riport egy csoportja kulcs szerint. Ha a riportból hiányzik (régebbi
    szerver, részleges válasz), adathiányos gyűrű lesz belőle — nem hiba. */
function muscleByKey(byKey, key) {
  return byKey.get(key) ?? { key, label: MUSCLE_LABELS.get(key) ?? key, known: false };
}

function ringColumn(keys, byKey, size) {
  const col = document.createElement('div');
  col.className = 'rc-map-col';
  keys.forEach((key) => col.append(compactRing(muscleByKey(byKey, key), size)));
  return col;
}

/** A riport csoportjai kulcs szerint (a muscleByKey ebből keres). */
const indexMuscles = (muscles) => new Map((muscles ?? []).map((muscle) => [muscle.key, muscle]));

/** Egy nézet (elöl vagy hátul), a figura két oldalán a gyűrűkkel. */
function tabbedMap(byKey, view) {
  const tabbed = document.createElement('div');
  tabbed.className = 'rc-map-tabbed';
  const figure = document.createElement('div');
  figure.className = 'rc-map-figure';
  figure.append(figureImg(view));
  tabbed.append(
    ringColumn(MAP_COLUMNS[view].left, byKey, 60),
    figure,
    ringColumn(MAP_COLUMNS[view].right, byKey, 60),
  );
  return tabbed;
}

/** Az izomtérkép a kiválasztott nézettel. */
function renderMuscleMap(muscles, view = 'front') {
  const host = $('[data-rc-map]');
  if (!host) return;
  host.replaceChildren(tabbedMap(indexMuscles(muscles), view));

  const note = unusualNote(muscles);
  if (note) {
    const el = document.createElement('p');
    el.className = 'rc-unusual';
    el.textContent = note;
    host.append(el);
  }
}

/** A készenléti riport kirajzolása. A `report` a GET /api/readiness válasza. */
function renderRecovery(report) {
  const page = $('.app-page[data-page="recovery"]');
  if (!page || !report) return;
  page.rcReport = report;

  // — Összesített pontszám —
  const overall = report.overall;
  const known = hasReadiness(overall);
  $('[data-rc-score]').textContent = known ? String(overall) : '—';

  $('[data-rc-verdict]').textContent = verdictText(report) ?? NO_READINESS_TEXT;

  /* Mi húz vissza: csak ha a nap NEM „készen állsz" — ott nincs mit indokolni.
     A szám a komponens saját 0–100-as pontszáma, nem a hozzájárulása.
     Sapkás napon rejtve: ott a számot a sapka állította (pl. fájdalom), amit
     a komponens-lista nem ismer — a sor egy ártatlan komponenst nevezne meg,
     az okot pedig úgyis kimondja a sapkák listája. */
  const limiter = $('[data-rc-limiter]');
  const limiting = report.limiting;
  limiter.hidden = !known || overall >= 85 || !limiting || report.caps.length > 0;
  limiter.textContent = limiter.hidden
    ? ''
    : `Leginkább visszahúz: ${limiting.label} (${limiting.score})`;

  // — Megbízhatóság —
  const badge = $('[data-rc-confidence-badge]');
  badge.textContent = CONFIDENCE_LABELS[report.confidence] ?? report.confidence;
  badge.dataset.level = report.confidence;
  $('[data-rc-confidence-text]').textContent = report.confidenceNote ?? '';

  // — Sapkák (fájdalom, betegség) —
  const caps = $('[data-list="rc-caps"]');
  caps.replaceChildren();
  report.caps.forEach((text) => {
    const item = document.createElement('li');
    item.className = 'rc-cap';
    item.textContent = text;
    caps.appendChild(item);
  });
  caps.hidden = report.caps.length === 0;

  // — Miből jön a pontszám —
  const { present, missing } = componentSummary(report.components);
  const components = $('[data-list="rc-components"]');
  components.replaceChildren();
  present.forEach((component, index) => {
    const row = cloneTemplate('tpl-rc-component');
    row.style.setProperty('--i', index);
    row.style.setProperty('--value', component.score);
    row.dataset.tone = readinessTone(component.score);
    $('.rc-comp-label', row).textContent = component.label;
    $('.rc-comp-value', row).textContent = String(component.score);
    $('.rc-comp-weight', row).textContent = `súlya ${component.weight}%`;
    const note = component.key === 'muscle' ? muscleNote(report.muscles) : null;
    const noteEl = $('.rc-comp-note', row);
    noteEl.hidden = !note;
    noteEl.textContent = note ?? '';
    components.appendChild(row);
  });
  const missingEl = $('[data-rc-comps-missing]');
  missingEl.hidden = missing.length === 0;
  $('[data-rc-comps-missing-text]').textContent = missing.length
    ? `Nincs adat: ${missing.map((label) => label.toLowerCase()).join(', ')}`
    : '';
  // Összecsukva ez az egy sor látszik a bontásból.
  $('[data-rc-comps-summary]').textContent = present
    .map((component) => `${component.label} ${component.score}`)
    .join(' · ');

  // — Ma kíméld —
  const spare = spareList(report.muscles);
  const spareEl = $('[data-list="rc-spare"]');
  spareEl.replaceChildren();
  spare.forEach((row) => {
    const item = document.createElement('li');
    item.className = 'rc-spare-row';
    const name = document.createElement('span');
    name.className = 'rc-spare-name';
    name.textContent = row.label;
    if (row.sore) name.append(dot('sore', 'izomláz'));
    if (row.pain) name.append(dot('pain', 'fájdalom'));
    const value = document.createElement('span');
    value.className = 'rc-spare-value';
    value.textContent = `${row.readiness}%`;
    item.append(name, value);
    spareEl.appendChild(item);
  });
  $('[data-rc-spare]').hidden = spare.length === 0;
  $('[data-rc-spare-note]').textContent =
    `${RC_SPARE_BELOW}% alatt ezeket ma ne terheld intenzíven.`;

  // — CNS —
  /* Null, ha nincs edzés-előzmény: a nulla terhelés ott üres napló, nem
     friss idegrendszer. */
  const cns = report.cns.readiness;
  $('[data-rc-cns]').textContent = hasReadiness(cns) ? String(cns) : '—';
  $('[data-rc-cns-note]').textContent = !hasReadiness(cns)
    ? 'Még nincs naplózott edzésed.'
    : cns >= 80
      ? 'Friss idegrendszer — a nehéz, alacsony ismétléses munka rendben van.'
      : cns >= 60
        ? 'Enyhén terhelt — kerüld a maximum-közeli szetteket.'
        : 'Terhelt idegrendszer — ma nem javasolt nehéz emelés.';

  // — Gyakorlat-ajánlások —
  const lifts = $('[data-list="rc-lifts"]');
  lifts.replaceChildren();
  report.exercises.forEach((lift, index) => {
    const item = cloneTemplate('tpl-rc-lift');
    item.style.setProperty('--i', index);
    item.dataset.verdict = lift.verdict;
    $('.rc-lift-name', item).textContent = lift.name;
    $('.rc-lift-score', item).textContent = `${lift.readiness}%`;
    $('.rc-lift-score', item).dataset.tone = readinessTone(lift.readiness);
    $('.rc-lift-text', item).textContent = lift.text;
    /* A bemondott erőfelmérésen alapuló ajánlás mögött nincs naplózott
       alkalom: se frissesség, se izomcsoport-szintű regeneráció. A szám az
       összesített készenlétre épül — ezt kimondjuk, mert a bemondás nem mérés. */
    const basisEl = $('[data-lift-basis]', item);
    basisEl.hidden = lift.basis !== 'declared';
    if (!basisEl.hidden) {
      basisEl.textContent = 'A bemondott erőfelmérésed alapján.';
    }

    $('[data-lift-load]', item).textContent = lift.loadDelta;
    $('[data-lift-volume]', item).textContent = lift.volumeDelta;
    lifts.appendChild(item);
  });
  $('[data-rc-lifts-empty]').hidden = report.exercises.length > 0;

  // — Izomtérkép —
  renderMuscleMap(report.muscles, page.dataset.rcView ?? 'front');
}

export { MOOD_SCALE, renderMuscleMap, renderRecovery };
