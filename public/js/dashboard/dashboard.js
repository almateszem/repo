/**
 * Podium — az Áttekintő
 * ------------------------------------------------------------------------
 * A kirajzolás (diagramok, napi statisztika, készenlét, mai edzés), az
 * adatok (/api/dashboard, /api/charts, /api/user lekérése és a legutóbbi
 * áttekintő-adat) és az oldal vezérlője egy fájlban.
 */

import { api, clientDate } from '../shared/api.js';
import { $, $$ } from '../shared/dom.js';
import { animateNumber, formatNumber, formatWhole } from '../shared/format.js';
import { prefs } from '../shared/prefs.js';
import { paintChromeDate, paintChromeName } from '../shared/chrome-identity.js';
import { renderChart } from '../shared/chart.js';
import { CONFIDENCE_LABELS, hasReadiness } from '../shared/readiness.js';
import { navigate, onPageShow } from '../app/router.js';
import { DETAILS_ON_RECOVERY, dashboardQuote } from '../recovery/recovery-map.js';
import { showToast } from '../shared/toast.js';

/** Ennyi gyakorlat látszik a mai edzésből; a többit a „+ N további” nyitja. */
const TODAY_PREVIEW = 3;

/** A mai edzés listája le van-e nyitva. A modulban él, hogy egy újrarender
    (check-in mentése, edzés befejezése) ne csukja vissza. */
let todayOpen = false;

/** A gyors víz egy koppintása — ugyanannyi, mint a Táplálkozás oldal +250-e. */
const QUICK_WATER_ML = 250;

/* ======================================================================
   Kirajzolás
   ====================================================================== */

/** Minden data-chart konténert feltölt a kapott (/api/charts) adatokból. */
function paintCharts(charts) {
  $$('[data-chart]').forEach((container) => {
    const data = charts[container.dataset.chart];
    if (data) renderChart(container, data);
  });
}

/** Az Áttekintő „Utolsó 14 nap" diagramja a már lekért chartokból. Edzés
    befejezése, javítása és törlése után ez fut (hooks.refreshVolumeChart) —
    a teljes renderCharts() NEM: annak itt nincs dolga, csak ez az egy
    diagram változik. */
function renderVolumeTrend(charts) {
  const container = $('[data-chart="volumeTrend"]');
  if (container && charts?.volumeTrend) renderChart(container, charts.volumeTrend);
}

/** Az idézet sora a „részletek a Regeneráción" utalás nélkül: az egész
    készenléti blokk a Regenerációra visz (mobilon nyíl, desktopon „Részletek
    →" jelzi), a mondatban egy második, beágyazott link nem lehet. A lógó
    „— ", „, " vagy „: " is lekerül, ami a kivágott rész előtt állt. */
function withoutDetails(line) {
  const at = line.indexOf(DETAILS_ON_RECOVERY);
  if (at === -1) return line;
  const before = line.slice(0, at).replace(/[\s—–,:;(]+$/u, '');
  const after = line.slice(at + DETAILS_ON_RECOVERY.length).replace(/^[\s)]+/u, '');
  if (!before) return after;
  return /^[.!?]/.test(after) || !after ? before + after : `${before} ${after}`;
}

/** Az áttekintő napi statjainak (kalória/fehérje) kiírása. */
function renderDailyStats(dailyStats) {
  const setText = (selector, value) => {
    const el = $(selector);
    if (el) el.textContent = value;
  };
  setText('[data-daily="calories"]', dailyStats.calories);
  setText('[data-daily="caloriesTarget"]', ` / ${dailyStats.caloriesTarget} kcal`);
  setText('[data-daily="protein"]', dailyStats.protein);
  setText('[data-daily="carbs"]', dailyStats.carbs);
  setText('[data-daily="fat"]', dailyStats.fat);
  // Literben, egy tizedessel (vesszővel) — a Táplálkozás oldal vízmérőjével egyezően.
  setText('[data-daily="water"]', formatNumber((Number(dailyStats.waterMl) || 0) / 1000));

  /* A sávok 100 százaléknál megállnak: a túlevés a számokból látszik. Fehérje-
     cél nélkül a csempe csak az értéket mutatja. */
  const setFill = (selector, value, target) => {
    const pct = target > 0 ? Math.min(100, (value / target) * 100) : 0;
    $(selector)?.style.setProperty('--w', `${pct}%`);
  };
  const proteinTarget = Number(dailyStats.proteinTarget) || 0;
  setFill('[data-daily-fill]', dailyStats.calories, Number(dailyStats.caloriesTarget) || 0);
  setFill('[data-protein-fill]', dailyStats.protein, proteinTarget);
  setText('[data-daily="proteinTarget"]', proteinTarget ? ` / ${proteinTarget}g` : 'g');
  const proteinBar = $('[data-protein-bar]');
  if (proteinBar) proteinBar.hidden = !proteinTarget;
}

/** A napi check-in emlékeztető ki/be kapcsolása az áttekintőn. A gomb csak
    addig látszik, amíg a mai check-in hiányzik.

    A korábbi data-checkin-pending jelző elmaradt: az a kártyarácsnak kellett,
    ahol a gomb egy teljes oszlopot töltött ki, és a rejtésekor másik
    grid-template-re kellett váltani. A mostani elrendezésben a bal hasáb
    egyszerű függőleges folyam — a rejtett elem helye magától összecsukódik. */
function syncCheckinCta(checkinPresent) {
  const cta = $('[data-checkin-cta]');
  if (!cta) return;
  cta.hidden = Boolean(checkinPresent);
}

/** Az áttekintő kirajzolása a kapott (/api/dashboard) adatokból: sorozat,
    regeneráció, napi statok, aktuális edzésnév és a Regenerációval közös
    készenléti ítélet. A lekérés lent, a renderDashboard-é. */
function paintDashboard(dashboardData) {
  const { readiness, streak, recovery, dailyStats, workoutName, restDay, todayDone } =
    dashboardData;

  const setText = (selector, value) => {
    const el = $(selector);
    if (el) el.textContent = value;
  };

  // Sorozat + napi statok
  setText('[data-stat="streak"]', streak);
  renderDailyStats(dailyStats);

  // A fejléc-sáv sorozat-jelvénye. Nulla sorozatnál elrejtjük: a „0 nap” nem
  // információ, csak zaj a név mellett.
  const streakChip = $('[data-chrome-streak]');
  if (streakChip) {
    streakChip.textContent = `${streak} nap`;
    streakChip.hidden = !streak;
  }

  // Regeneráció
  setText('[data-recovery="sleep"]', recovery.sleep);
  setText('[data-recovery="fatigue"]', recovery.fatigue);
  setText('[data-recovery="soreness"]', recovery.soreness);

  const readinessKnown = hasReadiness(readiness);
  // A szám animálását az Áttekintő megnyitási feladata végzi — ha nincs adat, ott sincs mit
  // felpörgetni, ezért a helyőrzőt itt írjuk ki.
  if (!readinessKnown) {
    const num = $('.db-percent-num');
    if (num) num.textContent = '—';
    // A helyőrző a saját szélességén álljon, ne egy korábbi szám rögzített dobozában
    const box = $('.db-percent');
    if (box) box.style.width = '';
  }

  const confidence = $('[data-db-confidence]');
  if (confidence) {
    const level = dashboardData.readinessConfidence;
    confidence.textContent = CONFIDENCE_LABELS[level] ?? '';
    confidence.dataset.level = level ?? '';
    confidence.hidden = !readinessKnown || !CONFIDENCE_LABELS[level];
  }

  // A check-in emlékeztető gomb. A check-in mentése renderDashboard-ot hív,
  // így a gomb azonnal eltűnik — újratöltés nélkül.
  syncCheckinCta(dashboardData.checkinPresent);

  // Aktuális edzés neve (aznapi piszkozat vagy a mára ütemezett terv a
  // szerverről; null, ha nincs egyik sem): az áttekintő CTA-ja. Az edzésnapló
  // címéhez NEM nyúlunk: azt induláskor az applyTemplate állítja be — ez a
  // render edzés befejezése és check-in mentése után is lefut, és a terv nevét
  // írta volna az üres (vagy kézzel elnevezett) naplóba.
  // Az aktív terv szerinti pihenőnapon ezt mondjuk ki — az edzés persze így is
  // indítható. Ha a mai tervből ma már mentett edzés van (todayDone), nem
  // kínáljuk újra, mintha hátra lenne: a gomb ilyenkor új edzést indít.
  const title = todayDone
    ? 'Mai edzés kész ✓'
    : workoutName || (restDay ? 'Pihenőnap' : 'Kezdj új edzést');
  setText('[data-workout-name]', title);
  setText('[data-cta-label]', todayDone ? 'Új edzés' : 'Edzés indítása');
  // Kész mai edzés után a gomb nem piros: az „Új edzés" ne sürgessen.
  const cta = $('[data-action="open-workout"]');
  if (cta) cta.className = todayDone ? 'db-start ds-btn' : 'db-start ds-cta';

  /* A mai edzés gyakorlat-előnézete. A lista a szervertől készen jön
     (workoutPlan): a sorozat/ismétlés/súly összefűzése ott történik, hogy a
     felület ne kezdjen el a napló belső alakjával számolni. */
  const sideList = $('[data-list="today-exercises"]');
  if (sideList) {
    const exercises = dashboardData.workoutPlan?.exercises ?? [];
    sideList.replaceChildren(
      ...exercises.map((exercise, index) => {
        const li = document.createElement('li');
        // A 4.-től csak lenyitva látszik (CSS: .db-side-item--extra).
        li.className = index < TODAY_PREVIEW ? 'db-side-item' : 'db-side-item db-side-item--extra';

        const no = document.createElement('span');
        no.className = 'db-side-no';
        no.textContent = String(index + 1).padStart(2, '0');

        const text = document.createElement('span');
        text.className = 'db-side-text';
        const name = document.createElement('span');
        name.className = 'db-side-name';
        name.textContent = exercise.name;
        text.appendChild(name);
        // A részletsor elmarad, ha a tervben nincs súly és ismétlés — az üres
        // sor csak helyet foglalna.
        if (exercise.detail) {
          const detail = document.createElement('span');
          detail.className = 'db-side-detail';
          detail.textContent = exercise.detail;
          text.appendChild(detail);
        }

        li.append(no, text);
        return li;
      }),
    );

    const meta = $('[data-workout-meta]');
    if (meta) {
      // A becslés durva, de van referenciája: gyakorlatonként ~12 perc.
      meta.textContent = `${exercises.length} gyakorlat · ~${exercises.length * 12} perc`;
      meta.hidden = exercises.length === 0;
    }
    const empty = $('[data-side-empty]');
    if (empty) empty.hidden = exercises.length > 0;
    paintTodayToggle(exercises.length);
  }

  // Kontextusfüggő ítélet a készenléti szám mellett. A két sor szóközzel
  // fut össze (a rövid sorhossz maga tördel) — textContent-tel, nem
  // innerHTML-lel, hogy az adatból származó rész se kerülhessen HTML-ként a lapra.
  const quoteEl = $('[data-db-quote]');
  if (quoteEl) {
    /* Az ítélet ugyanaz, mint a Regeneráción (verdictText): korábban itt egy
       saját 85/65-ös lánc futott CNS és gyakorlat-ítélet nélkül, és ellentmondott
       neki (92 + CNS 78 → „ma mehet a nehezebb" vs. „korlátozd"). */
    const [first, second] = dashboardQuote(dashboardData);
    quoteEl.textContent = [first, withoutDetails(second)].filter(Boolean).join(' ');
  }
}

/** A „+ N további gyakorlat” / „− Kevesebb” gomb és a lista nyitott állapota. */
function paintTodayToggle(count) {
  const list = $('[data-list="today-exercises"]');
  const toggle = $('[data-action="toggle-today"]');
  if (!list || !toggle) return;
  const extra = count - TODAY_PREVIEW;
  toggle.hidden = extra <= 0;
  const open = todayOpen && extra > 0;
  list.toggleAttribute('data-open', open);
  toggle.setAttribute('aria-expanded', String(open));
  toggle.textContent = open ? '− Kevesebb' : `+ ${extra} további gyakorlat`;
}

/** A fejléc-sáv dátuma. Ugyanabból a clientDate()-ből, amit minden kérés visz —
    így a sávon látott nap mindig az, amelyikre a szerver ír. */
function renderChromeDate() {
  paintChromeDate(clientDate());
}

/** A készenléti szám dobozát a VÉGÉRTÉK szélességére rögzíti, mielőtt a szám
    0-ról felpörög. Enélkül a doboz minden képkockán más széles volt (egy- és
    kétjegyű értékek, és a rendszerbetűk számjegyei a tabular-nums ellenére sem
    egyformák), így a % jel rezgett, asztalon pedig a mellette álló idézet
    sorról sorra ugrált. A szélesség em-ben áll: a szám mérete a nézet
    szélességével skálázódik (clamp), elforgatáskor a rögzítés vele nő/fogy.
    A mérés után még a kirajzolás előtt a 0 kerül vissza — nem villan fel a
    végérték. */
function lockReadinessWidth(finalText) {
  const box = $('.db-percent');
  const num = $('.db-percent-num');
  if (!box || !num) return;
  box.style.width = '';
  num.textContent = finalText;
  const fontSize = parseFloat(getComputedStyle(box).fontSize);
  box.style.width = `${box.getBoundingClientRect().width / fontSize}em`;
  num.textContent = formatWhole(0);
}

/** A megjelenített felhasználónév — a szerveré (a lekérés lent, a
    renderUserName-é). A telefonos köszönés és a monogram is ebből lesz
    (chrome-identity.js). */
function paintUserName(user) {
  paintChromeName(user.name);
}

/* ======================================================================
   Adatok
   ====================================================================== */

/** Az áttekintő adatai (renderDashboard tölti fel; az Áttekintő megnyitási feladata innen veszi
    a készenlét-értéket az animációhoz). */
let dashboardData = null;

/** Minden diagram a szerver friss adataiból. */
async function renderCharts() {
  paintCharts(await api.getCharts());
}

/** Csak az áttekintő élő értékeinek újralekérése — étel-naplózás és napváltás
    után, hogy a napi statok és a check-in emlékeztető a friss szerver-állapotot
    mutassák a többi dashboard-elem (pl. az edzésnév-mező) újrarenderelése
    nélkül. Éjfél után ez hozza vissza az emlékeztetőt: a szerver az új napra
    számol, amire még nincs check-in. */
async function refreshDailyStats() {
  const { dailyStats, checkinPresent } = await api.getDashboard();
  if (dashboardData) {
    dashboardData.dailyStats = dailyStats;
    dashboardData.checkinPresent = checkinPresent;
  }
  renderDailyStats(dailyStats);
  syncCheckinCta(checkinPresent);
}

/** Ennyi ideig számít frissnek egy lefutott renderDashboard: az Áttekintő
    megnyitása (router → onPageShow) ezen belül nem kér újra — pl. az induláskori
    render után nem megy ki második /api/dashboard kérés. */
const DASHBOARD_FRESH_MS = 2000;
let lastRenderAt = -Infinity;
let renderInFlight = null;

/** Az áttekintő (dashboard) DB-vezérelt feltöltése: sorozat, regeneráció,
    napi statok, aktuális edzésnév, és a Regenerációval közös
    készenléti ítélet (a statikus motivációs szöveg helyett).
    Mindig friss adatot kér: a hívók (edzés, check-in mentése) a saját
    változásuk utáni állapotot várják. */
async function renderDashboard() {
  const run = api.getDashboard().then((data) => {
    dashboardData = data;
    paintDashboard(data);
  });
  renderInFlight = run;
  try {
    await run;
    lastRenderAt = Date.now();
  } finally {
    if (renderInFlight === run) renderInFlight = null;
  }
}

/** Az Áttekintő megnyitásakor: ha épp fut egy render, ahhoz csatlakozik; ha
    az utolsó DASHBOARD_FRESH_MS-on belül futott, nem kér újra; különben friss
    adatot kér. A visszaadott ígéret a `dashboardData` frissülése után teljesül. */
function refreshDashboardIfStale() {
  if (renderInFlight) return renderInFlight;
  if (Date.now() - lastRenderAt < DASHBOARD_FRESH_MS) return Promise.resolve();
  return renderDashboard();
}

/** A megjelenített felhasználónév: a saját (localStorage) név, különben a
    szerveré. Külön renderelő, mert korábban csak a beállítások modal
    felépítése írta ki — ha az a lépés elhasalt, a név helye üresen maradt. */
async function renderUserName() {
  if (!$('.db-username')) return;
  paintUserName(await migrateLocalName(await api.getUser()));
}

/** A korábban csak ebben a böngészőben átírt név (prefs → displayName)
    egyszeri felküldése: utána a szerveré az egyetlen név. Hálózati hibánál
    a helyi név megmarad a következő próbára; érvénytelen névnél (400)
    elengedjük, és a szerveré marad. */
async function migrateLocalName(user) {
  const local = prefs.get('displayName');
  if (!local) return user;
  if (local === user.name) {
    prefs.set('displayName', undefined);
    return user;
  }
  try {
    await api.saveDisplayName(local);
    prefs.set('displayName', undefined);
    return await api.refreshUser();
  } catch (err) {
    if (err.status === 400) prefs.set('displayName', undefined);
    return user;
  }
}

/* ======================================================================
   Vezérlő
   ====================================================================== */

function setupDashboard(settingsModal) {
  /* MINDEN beállítás-gomb, nem csak az első: a fogaskerék az áttekintőn és a
     „Beállítások" a profiloldalon is ide fut. A $ (első találat) itt némán
     kihagyta volna a másikat.
     A settingsModal null lehet, ha a betöltése hibázott — a gomb ilyenkor inaktív. */
  $$('[data-action="settings"]').forEach((btn) => {
    btn.addEventListener('click', () => settingsModal?.open());
  });
  $('[data-action="open-workout"]').addEventListener('click', () => navigate('workout'));

  $('[data-action="toggle-today"]')?.addEventListener('click', () => {
    todayOpen = !todayOpen;
    paintTodayToggle(dashboardData?.workoutPlan?.exercises?.length ?? 0);
  });

  /* Gyors víz: ugyanaz a hívás, mint a Táplálkozás oldal +250-e (a szerver a
     check-in folyadék-mezőjét is frissíti). Utána a napi számok újra. */
  const waterBtn = $('[data-action="quick-water"]');
  waterBtn?.addEventListener('click', async () => {
    waterBtn.disabled = true;
    try {
      await api.addWater(QUICK_WATER_ML);
      showToast(`+${QUICK_WATER_ML} ml víz`);
      await refreshDailyStats();
    } catch (err) {
      console.error('Gyors víz hiba:', err);
      showToast('Nem sikerült menteni a folyadékot.', 'error');
    } finally {
      waterBtn.disabled = false;
    }
  });
  // Az avatar+név gomb: korábban az értesítés-panelt nyitotta, most a profil
  // oldalra visz (az értesítéseknek saját harang gombjuk van mellette).
  $('[data-action="profile"]').addEventListener('click', () => navigate('profile'));

  onPageShow('dashboard', () => {
    /* Megnyitáskor friss adat — mint a többi oldalon: terv-aktiválás után az
       új „mai edzés", éjfél után a mai streak és készenlét. Az induláskori
       render után (2 mp-en belül) nem kér újra, egy futó renderhez csatlakozik
       (refreshDashboardIfStale). A szám a MEGÉRKEZETT adatból pörög fel, így
       nincs régi → új villanás. */
    renderChromeDate();
    refreshDashboardIfStale()
      .then(() => {
        if (!dashboardData || !hasReadiness(dashboardData.readiness)) return;
        // formatWhole: a lap legnagyobb számánál egyetlen tizedesvessző is
        // megtörné az elrendezést minden képkockán.
        lockReadinessWidth(formatWhole(dashboardData.readiness));
        animateNumber($('.db-percent-num'), dashboardData.readiness, {
          from: 0,
          duration: 900,
          format: formatWhole,
        });
      })
      .catch((err) => console.error('Áttekintő frissítési hiba:', err));
  });
}

export {
  dashboardData,
  paintDashboard,
  refreshDashboardIfStale,
  refreshDailyStats,
  renderCharts,
  renderChromeDate,
  renderDashboard,
  renderUserName,
  renderVolumeTrend,
  setupDashboard,
};
