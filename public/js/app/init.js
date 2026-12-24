/** Indítás: a vezérlők felépítése és összekötése, belépési kapu. */

import { api } from '../shared/api.js';
import { onDayChange, startDayWatcher } from '../shared/day.js';
import { setupDecimalComma } from '../shared/decimal-comma.js';
import { $, $$, prefersReducedMotion } from '../shared/dom.js';
import { hooks } from '../shared/page-hooks.js';
import { prefs } from '../shared/prefs.js';
import { showToast } from '../shared/toast.js';
import { setupNavRing } from './navring.js';
import { applyPhoneNav } from './phone-nav.js';
import { dirToPage, navigate, onPageShow, setOnboardingLock, setupRouter } from './router.js';
import {
  renderCharts,
  renderChromeDate,
  renderDashboard,
  renderUserName,
  setupDashboard,
} from '../dashboard/dashboard.js';
import { renderPrs, renderWorkout } from '../workout/history.js';
import { setupCheckinWizard } from '../checkin/wizard.js';
import { setupChromeHeight, setupConnectivity, setupShortcuts } from './shell.js';
import { setupAthleteDetail, setupCoachPage } from '../coach/coach.js';
import { setupCustomFood } from '../nutrition/custom-food.js';
import { enhanceSelects } from '../shared/custom-select.js';
import { loadIntensityLevels } from '../workout/set-controls.js';
import { loadWeightConventions } from '../shared/weight-conventions.js';
import { setupExercisePicker } from '../workout/exercise-picker.js';
import { setupFoodDetail } from '../nutrition/food-detail.js';
import {
  setupAdviceModal,
  setupConfirmDialog,
  setupPrModal,
  setupVideoModal,
} from '../shared/modals.js';
import { setupNotifications } from './notifications.js';
import { setupNutrition } from '../nutrition/nutrition.js';
import { setupWaterMeter } from '../nutrition/water.js';
import { setupPlanBuilder } from '../plans/plan-builder.js';
import { setupProgramBuilder } from '../program/program-builder.js';
import { setupProgramRun } from '../program/program-run.js';
import { renderPlans, setupPlans } from '../plans/plans.js';
import { setupProfile } from '../profile/profile.js';
import { setupRecovery } from '../recovery/recovery.js';
import { setupScanner } from '../nutrition/scanner.js';
import { setupSettingsModal } from '../profile/settings.js';
import { setupSummary, setupWeeklyCompare } from '../workout/summary.js';
import { refreshWeightLog } from '../recovery/weight.js';
import { setupWorkout } from '../workout/workout.js';
import { setupWorkoutPicker } from '../workout/workout-picker.js';
import { bindPasswordReveal } from '../shared/password-reveal.js';

/* ======================================================================
   8. Init
   ====================================================================== */
async function init() {
  // Egy init-lépés hibája (pl. egy végpont nem válaszol) ne vigye el a
  // többit: naplózzuk, a hibás szekció üresen marad, a többi működik.
  let hadError = false;
  const safe = (task) =>
    Promise.resolve()
      .then(task)
      .catch((err) => {
        hadError = true;
        console.error('Betöltési hiba:', err);
        return null;
      });

  applyPhoneNav();

  // A natív <select>-ek saját lenyílót kapnak (a natív opciólista a sötét
  // témában olvashatatlan). A select a helyén marad, így a setupok változatlanul
  // az id-jével érik el, és a gomb a későbbi opció-cseréket is követi.
  enhanceSelects();

  // Kezdeti tartalom betöltése — a renderelők az api-n keresztül kérnek
  // adatot a backendtől. Párhuzamosan, mert függetlenek.
  await Promise.all([
    safe(renderCharts),
    safe(renderDashboard),
    safe(renderUserName),
    safe(renderChromeDate),
    safe(renderWorkout),
    safe(renderPrs),
    safe(renderPlans),
    /* Az intenzitás-fokozatok felirata a szervertől. A gyakorlat-kártyák
       rajzolása szinkron, ezért a listának a setup-ok ELŐTT kell megérkeznie —
       innentől minden időalapú sor készen találja. */
    safe(loadIntensityLevels),
  ]);

  // Megerősítő ablak — szinkron felépítésű, mert több setup is erre épül
  const confirmAction = setupConfirmDialog();
  /* A készenlét-javaslat ablaka. A setupRecovery ELŐTT kell felépülnie:
     a check-in mentése onnan hívja a maybeShow-t. */
  hooks.adviceModal = setupAdviceModal();

  /* Az Edző oldal a router ELŐTT épül fel, hogy az induló oldal effektjei
     (pl. a kártya-pontszámok animációja) már a jó nézetet lássák. A
     sportoló-részletnézet előbb kell nála: a sorok azt nyitják, a belőle
     indított kapcsolat-bontás pedig visszafelé frissíti az oldalt. */
  let coachPage = null;
  const athleteDetail = await safe(() =>
    setupAthleteDetail({
      confirmAction,
      onUnlink: () => coachPage?.refresh(),
      // Az elolvasott üzenetek után a sor és a nézetváltó jelvénye is
      // elavult — a panel újratöltése hozza helyre.
      onRead: () => coachPage?.refresh(),
      // Kiosztás után szintén: az értesítés-panel és a sorok is változhatnak
      onAssign: () => coachPage?.refresh(),
    }),
  );
  coachPage = await safe(() => setupCoachPage(athleteDetail, confirmAction));
  /* Az Edző oldal MÁSIK EMBER adatát mutatja (a sportolóid állapotát, az
     edződ üzeneteit), ami a saját gépeléseinktől függetlenül változik —
     ezért minden megnyitáskor friss adatot kérünk. A frissítő rajzolja ki a
     sportoló-sorokat is, és az ő végén pörögnek fel a pontszámok. A hibát
     itt nyeljük el: a korábbi tartalom marad a képernyőn, és a következő
     megnyitás újrapróbálja — egy pillanatnyi hálózati hiba miatt nem
     üresedhet ki az oldal. */
  onPageShow('coach', () =>
    coachPage
      ?.refresh({ animate: true })
      .catch((err) => console.error('Edző oldal frissítési hiba:', err)),
  );

  /* A kezenkénti-súly konvenció listája a katalógusból, MINDEN gyakorlat-
     kártya kirajzolása ELŐTT: a renderExercise szinkron, menet közben nem
     várhat rá, és félig feltöltött halmazzal két egyforma kártya más feliratot
     kapna. Ez egy saját kérés (/api/weight-conventions, nem cache-elt: a mai
     testsúly is benne van, és az élő PR-jelző abból számol). */
  await safe(loadWeightConventions);

  setupRouter();

  const videoModal = setupVideoModal();
  const prModal = setupPrModal();
  /* Értesítésre kattintva a forráshoz ugrunk: az Edző oldalon a nézetet, a
     sportolót és a fület az oldal maga állítja be (reveal), máshol oldalváltás
     és görgetés a megjelölt szekcióhoz. */
  const notifPanel = await safe(() =>
    setupNotifications({
      onOpen: (target) => {
        if (target.page === 'coach') {
          coachPage?.reveal(target);
          return;
        }
        navigate(target.page);
        if (!target.anchor) return;
        /* A hashchange után (a setTimeout a sorban mögé kerül): addigra az
           oldal látszik, és a router tetejére-görgetését ez írja felül. */
        setTimeout(() =>
          document.getElementById(target.anchor)?.scrollIntoView({
            block: 'start',
            behavior: prefersReducedMotion ? 'auto' : 'smooth',
          }),
        );
      },
    }),
  );
  const settingsModal = await safe(() =>
    setupSettingsModal({
      onNotifCatsChange: () => notifPanel?.updateBadge(),
      confirmAction,
    }),
  );
  setupDashboard(settingsModal);
  // A setupDashboard UTÁN: a profiloldal „Beállítások" gombját is az köti be
  // (minden [data-action="settings"] elemre), a tartalmat pedig a
  // megnyitási feladata (onPageShow) tölti fel az első megnyitáskor.
  await safe(setupProfile);
  // A testsúly-napló a Regeneráció oldal trend-kártyáját és az áttekintő Δ
  // statját tölti — a setupRecovery ELŐTT, mert az a mai bejegyzésből tölti
  // a részletes űrlap testsúly-mezőjét.
  await safe(refreshWeightLog);
  await safe(setupRecovery);
  // A setupRecovery UTÁN: a varázsló mentése az ott beállított
  // applyCheckinSaved-en keresztül frissíti a Regeneráció oldalt.
  await safe(setupCheckinWizard);
  // A közös gyakorlat-választó — az edzésnapló és a terv-építő is ezt célozza át
  const picker = await safe(() => setupExercisePicker(confirmAction));
  // A blokkos program sávja az Edzés oldalon — a setupWorkout ELŐTT, mert az
  // induló sablon betöltése már kirajzolja
  setupProgramRun({ reload: () => hooks.reloadWorkoutTemplate?.() });
  const workout = await safe(() => setupWorkout(videoModal, prModal, picker, confirmAction));
  // A javaslat elfogadása a szerveren írja át a piszkozatot — a naplót
  // utána újra kell tölteni, ezért kell a modálnak az edzés vezérlője.
  hooks.adviceModal.attachWorkout(workout);
  await safe(setupWeeklyCompare);
  // Az étel-modál és a Táplálkozás oldal kölcsönösen hivatkoznak egymásra
  // (a nyíl nyitja a modált, a modál naplóz az oldal állapotán keresztül),
  // ezért a naplózó függvény a felépült oldalról kerül be utólag.
  let nutrition = null;
  const foodDetail = setupFoodDetail({
    onAdd: (food, grams) => nutrition.logFood(food, grams),
  });
  nutrition = await safe(() => setupNutrition(foodDetail));
  // A vízmérő önálló: nem függ a katalógustól, és ha a Táplálkozás oldal
  // felépítése elbukik, ettől még működhet.
  await safe(setupWaterMeter);

  /* Saját étel + vonalkód-olvasó. A szkenner szinkron épül fel (nem kér
     adatot); a saját-étel modál viszont a felépült Táplálkozás oldalra
     támaszkodik: onnan frissíti a listát, és onnan nyitja az adagválasztót.
     Ha a setupNutrition elbukott (safe → null), a gombok nem szállnak el —
     az opcionális láncolás miatt csendben nem csinálnak semmit. */
  const scanner = setupScanner();
  await safe(() =>
    setupCustomFood({
      scanner,
      confirmAction,
      onSaved: () => nutrition?.refreshFoods(),
      onLog: (food) => nutrition?.openFoodDetail(food),
    }),
  );

  // A „Meglévő edzés betöltése" választója — szinkron épül fel, adatot
  // csak megnyitáskor kér
  const workoutPicker = await safe(() => setupWorkoutPicker(confirmAction));
  const planBuilder = await safe(() => setupPlanBuilder(picker, workoutPicker, confirmAction));
  // A blokkos programok szerkesztője (programozó oldal)
  const programBuilder = await safe(() => setupProgramBuilder(confirmAction));
  setupPlans(planBuilder, workout, confirmAction, programBuilder);
  setupSummary();
  setupShortcuts();
  setupDecimalComma();
  setupConnectivity();
  setupChromeHeight();

  setupNavRing($('#navKnob'), (dir) => navigate(dirToPage(dir)));

  // Napváltás-figyelő: éjfél után az egész áttekintő az új napra áll — a
  // fejléc dátuma, a napi statok, a streak, a készenlét, a mai edzés, és a
  // check-in emlékeztető is visszatér (az új napra még nincs check-in).
  // (A táplálkozás-oldali frissítő a setupNutrition-ben iratkozik fel.)
  onDayChange(() => {
    renderChromeDate();
    /* A /api/charts cache-elt, de a NAPTÓL függ (vasárnapról hétfőre az „ez a
       hét" sáv a lezárult hetet mutatná): a frissítő eldobja a cache-t, és
       az Edzés oldali összehasonlítót meg az Áttekintő diagramját is
       újrarajzolja. */
    hooks.refreshVolumeChart?.().catch((err) => console.error('Diagram-frissítési hiba:', err));
    return renderDashboard();
  });
  startDayWatcher();

  if (hadError) {
    showToast('Nem minden adat töltődött be — próbáld frissíteni az oldalt', 'error');
  }
}

/* ======================================================================
   Belépő képernyő (au-*)
   Az app előtt áll: amíg nincs érvényes munkamenet, a szerver minden
   /api/* végponton 401-et ad, tehát nincs mit renderelni mögötte. Ezért
   nem modál — nem lehet bezárni, nincs háttér-átkattintás.
   ====================================================================== */
function setupAuthGate() {
  const screen = $('#authScreen');
  const form = $('[data-form="auth"]');
  const titleEl = $('#authTitle');
  const leadEl = $('[data-au-lead]');
  const errorEl = $('[data-au-error]');
  const submitBtn = $('[data-au-submit]');
  const switchBtn = $('[data-au-switch]');
  const switchTextEl = $('[data-au-switch-text]');
  const passwordInput = $('#au-password');
  const passwordReveal = bindPasswordReveal(
    passwordInput,
    $('[data-action="reveal-password"]', form),
  );

  let mode = 'login'; // 'login' | 'register'
  let onSuccess = null; // a sikeres belépés után futtatandó lépés

  const MODES = {
    login: {
      title: 'Belépés',
      lead: 'Jelentkezz be a saját edzésnaplódhoz.',
      submit: 'Belépés',
      switchText: 'Még nincs fiókod?',
      switchLabel: 'Regisztráció',
      autocomplete: 'current-password',
    },
    register: {
      title: 'Regisztráció',
      lead: 'Hozz létre egy fiókot.',
      submit: 'Fiók létrehozása',
      switchText: 'Van már fiókod?',
      switchLabel: 'Belépés',
      autocomplete: 'new-password',
    },
  };

  const showError = (message) => {
    errorEl.textContent = message;
    errorEl.hidden = !message;
  };

  const applyMode = () => {
    const config = MODES[mode];
    titleEl.textContent = config.title;
    leadEl.textContent = config.lead;
    submitBtn.textContent = config.submit;
    switchTextEl.textContent = config.switchText;
    switchBtn.textContent = config.switchLabel;
    passwordInput.autocomplete = config.autocomplete;
    $$('[data-au-only="register"]').forEach((el) => {
      el.hidden = mode !== 'register';
    });
    showError('');
  };

  switchBtn.addEventListener('click', () => {
    mode = mode === 'login' ? 'register' : 'login';
    applyMode();
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const username = $('#au-username').value.trim();
    const password = passwordInput.value;
    const displayName = $('#au-display-name').value.trim();

    showError('');
    submitBtn.disabled = true;
    try {
      /* A válasz `onboarding` mezője dönti el, kell-e első check-in. A
         belépés is hozza — így az a fiók is a varázslóra kerül, amelyik
         regisztrált, de a check-int félbehagyta és később lépett vissza. */
      const account =
        mode === 'register'
          ? await api.register(username, displayName, password)
          : await api.login(username, password);
      // A beállítások a fiókhoz kötődnek — a siker utáni lépés (init) előtt,
      // ami már olvassa őket.
      prefs.bind(account?.username ?? username);
      setOnboardingLock(Boolean(account?.onboarding));

      form.reset();
      passwordReveal.hide(); // a következő megnyitáskor ne látsszon a jelszó
      screen.hidden = true;
      screen.setAttribute('aria-hidden', 'true');
      onSuccess?.();
    } catch (err) {
      showError(err.message);
      passwordInput.focus();
      passwordInput.select();
    } finally {
      submitBtn.disabled = false;
    }
  });

  /** A képernyő megnyitása. `firstRun` esetén rögtön a regisztráció látszik
      (még egyetlen fiók sincs), `next` pedig a siker utáni lépés. */
  const open = ({ firstRun = false, next = null, message = '' } = {}) => {
    mode = firstRun ? 'register' : 'login';
    onSuccess = next;
    applyMode();
    if (message) showError(message);
    screen.hidden = false;
    screen.setAttribute('aria-hidden', 'false');
    $('#au-username').focus();
  };

  return { open, isOpen: () => !screen.hidden };
}

export { init, setupAuthGate };
