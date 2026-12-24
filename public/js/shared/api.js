/**
 * api réteg — az egyetlen hely, ahol az app „adatot kér".
 *
 * Minden getter a backend egy /api/* végpontját hívja (fetch). A frontend nem
 * tárol adatot: az egyetlen forrás a szerver (SQLite — server/db.js). A
 * csak-olvasható referencia-végpontok válasza cache-elt, mert több modul is
 * ugyanazt kéri le induláskor.
 */

import { hooks } from './page-hooks.js';

const SESSION_LOST = 'session-lost';

/** 401 esetén elindítja a visszaterelést, és jelzett hibát dob. */
function handleUnauthorized() {
  hooks.onSessionLost();
  const err = new Error('A munkamenet lejárt — jelentkezz be újra.');
  err.code = SESSION_LOST;
  return err;
}

/* ---- A kliens naptári napja ----
   A naplózás egy NAPRA könyvel (edzés, check-in, étkezés, testsúly), és azt
   a napot korábban a szerver helyi ideje adta. Ez hibás volt: egy UTC-s
   szerveren a magyar felhasználónak este 10 után már a következő napra ment
   minden. Ezért minden kérés viszi a böngésző szerinti mai napot, és a
   szerver ezt használja (ld. server.js → requestDate; a fejlécet ott
   ellenőrzi is, hogy ne lehessen vele tetszőleges napra visszaírni). */
const CLIENT_DATE_HEADER = 'X-Client-Date';

const clientDate = () => {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}.${pad(now.getMonth() + 1)}.${pad(now.getDate())}`;
};

/** Minden kéréshez járó fejlécek. Nem tárolt érték: éjfél után (vagy ha a
    gép időzónája menet közben változik) magától a helyes napot küldi. */
const requestHeaders = (extra) => ({ [CLIENT_DATE_HEADER]: clientDate(), ...extra });

/* ---- A közös kérés-mag ----
   Minden burkoló (getJson, getJsonDetailed, sendJson, del, authRequest) ezen
   megy át, így a hibák egyformán, a felhasználónak szóló magyar mondattal
   érkeznek. Korábban a fetch TypeError-ja („Failed to fetch") és a nyers
   „POST /api/… → 502" jutott el a felületre — a hívóhelyek `err.message ||
   'magyar szöveg'` tartaléka így sosem futott le. */
const NETWORK_MESSAGE = 'Nincs kapcsolat a szerverrel — próbáld újra.';

/** A szerver `error` mezője nélküli hibák szövege a státusz alapján, vagy
    null (ilyenkor a hívó saját, nyers szövege marad). */
function statusMessage(status) {
  if (status === 502 || status === 503 || status === 504) {
    return 'A szerver most nem érhető el — próbáld újra.';
  }
  return status >= 500 ? 'Szerverhiba — próbáld újra.' : null;
}

/**
 * Egy kérés a közös hibakezeléssel. Siker esetén a Response-t adja vissza
 * (a válasz olvasása a hívóé: JSON, vagy semmi a 204-nél).
 *   · Hálózati hiba → magyar üzenet, `err.code = 'network'`.
 *   · AbortError → változatlanul tovább (a lapozott lista így szakítja meg az
 *     elavult keresést).
 *   · 401 → munkamenet-vesztés (handleUnauthorized), kivéve `sessionGuard:
 *     false` mellett — az auth-végpontokon a 401 normális válasz.
 *   · Egyéb hiba → a szerver `error` mezője, ennek híján a státusz szerinti
 *     magyar mondat, végül a hívó `fallback(status)` szövege; `err.status` és
 *     `err.detail` a hívónak.
 */
async function request(
  path,
  init = {},
  {
    sessionGuard = true,
    fallback = (status) => `${init.method ?? 'GET'} ${path} → ${status}`,
  } = {},
) {
  let res;
  try {
    res = await fetch(path, init);
  } catch (cause) {
    if (cause?.name === 'AbortError') throw cause;
    const err = new Error(NETWORK_MESSAGE);
    err.code = 'network';
    err.cause = cause;
    throw err;
  }
  if (sessionGuard && res.status === 401) throw handleUnauthorized();
  if (!res.ok) {
    const detail = await res.json().catch(() => null);
    const err = new Error(detail?.error || statusMessage(res.status) || fallback(res.status));
    err.status = res.status;
    err.detail = detail;
    throw err;
  }
  return res;
}

/** GET egy JSON-végpontra, egységes hibakezeléssel. A `signal`-lal a hívó
    megszakíthatja (a lapozott lista az elavult keresést). */
async function getJson(path, { signal } = {}) {
  const res = await request(path, { headers: requestHeaders(), signal });
  return res.json();
}

/** GET, amely a szerver `error` üzenetét adja tovább, nem csak a státuszt.
    A vonalkód-feloldás hibái tartalmas magyar mondatok („ezt a kódot az OFF
    sem ismeri", „most nem elérhető") — ezeket a felhasználó látja, a
    „GET /api/… → 404" viszont semmit nem mond neki. A státusz az `err.status`
    mezőn marad elérhető a hívónak. */
async function getJsonDetailed(path) {
  const res = await request(path);
  return res.json().catch(() => null);
}

/** JSON-törzsű kérés (POST/PUT) egy végpontra. Hiba esetén a szerver `error`
    üzenetét dobja, ha van, különben a HTTP-státuszt. A választ JSON-ként adja vissza. */
async function sendJson(method, path, body) {
  const res = await request(path, {
    method,
    headers: requestHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(body),
  });
  return res.json();
}

const postJson = (path, body) => sendJson('POST', path, body);

const putJson = (path, body) => sendJson('PUT', path, body);

/** Törlő kérés — a SIKERES válasz üres (204), ezért azt nem olvassuk
    JSON-ként. A HIBÁS választ viszont igen: a szerver `error` mezője a
    felhasználónak szóló mondat („Nincs ilyen edzés…"), és a toast azt
    mutatja meg — nem a nyers HTTP-státuszt. */
async function del(path) {
  await request(path, { method: 'DELETE', headers: requestHeaders() });
}

/* Az auth-végpontokon a 401 normális válasz („nem vagy belépve", „rossz
   jelszó"), nem a munkamenet elvesztése — ezért sessionGuard nélkül. */
async function authRequest(path, body) {
  const res = await request(
    path,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body ?? {}),
    },
    { sessionGuard: false, fallback: (status) => `Hiba (${status})` },
  );
  return res.status === 204 ? null : res.json().catch(() => null);
}

/** Query-sztring a megadott, nem üres paraméterekből. */
function queryString(params) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    search.set(key, String(value));
  }
  return search.toString();
}

/** GET-cache a csak-olvasható referencia-végpontokhoz: több modul kéri
    ugyanazt induláskor, elég egyszer letölteni. (Az athletes-nél tartalmi
    szerepe is van: a kártyák és a részletmodál így ugyanazokon az
    objektumokon osztoznak.) Hiba esetén a bejegyzés törlődik, hogy egy
    későbbi hívás újrapróbálhassa. */
const referenceCache = new Map();

function getJsonCached(path) {
  if (!referenceCache.has(path)) {
    referenceCache.set(
      path,
      getJson(path).catch((err) => {
        referenceCache.delete(path);
        throw err;
      }),
    );
  }
  return referenceCache.get(path);
}

/** Egy cache-elt végpont eldobása, hogy a következő lekérés friss adatot
    hozzon. A /api/charts részben SZÁMÍTOTT adat (heti volumen a mentett
    edzésekből), ezért edzés naplózása után érvényteleníteni kell — enélkül
    a volumen-diagram a munkamenet végéig a betöltéskori értéket mutatná. */
const invalidateCache = (path) => referenceCache.delete(path);

const api = {
  getUser: () => getJsonCached('/api/user'),
  // Friss fiók-adat a cache megkerülésével (edzés-cél mentése, kapcsolat változása után)
  refreshUser: () => {
    invalidateCache('/api/user');
    return getJsonCached('/api/user');
  },
  // Az edzés-cél mentése — a válasz a fiók frissített felületi alakja
  saveGoal: (goal) => putJson('/api/user', { goal }),
  /* A nem SAJÁT kéréssel megy, nem a céllal együtt: a végpont törzse
     részleges, és a két mező két külön legördülő — együtt küldve az egyik
     mindig felülírná a másik épp mentett értékét. */
  saveSex: (sex) => putJson('/api/user', { sex }),
  // Ugyanezért külön: a születési év (null = törlés).
  saveBirthYear: (birthYear) => putJson('/api/user', { birthYear }),
  // A megjelenített név — a szerveren él, így az edző és más eszköz is látja
  saveDisplayName: (displayName) => putJson('/api/user', { displayName }),
  // A mérési helyek listája (címke, mértékegység, tartomány) referencia-adat:
  // egyszer töltjük le
  getMeasurementSites: () => getJsonCached('/api/measurements/sites'),
  getMeasurements: () => getJson('/api/measurements'),
  saveMeasurements: (values) => putJson('/api/measurements', { values }),
  deleteMeasurement: (id) => del(`/api/measurements/${id}`),
  deletePlan: (id) => del(`/api/plans/${id}`),
  updateWeightEntry: (id, kg) => putJson(`/api/weight-log/${id}`, { kg }),
  deleteWeightEntry: (id) => del(`/api/weight-log/${id}`),
  // A válasz az ÉRINTETT nap összesítője — régebbi nap is javítható.
  updateNutritionEntry: (id, grams) => putJson(`/api/nutrition/log/${id}`, { grams }),
  getProfile: () => getJson('/api/profile'),
  /* ---- Erőfelmérés ----
     A BEMONDOTT csúcsok. Nem mérés: viszonyítási alap, amit a naplózott
     edzés felülír — a riport `basis` mezője ki is mondja, min alapul. */
  getStrengthAssessment: () => getJson('/api/strength-assessment'),
  saveStrengthAssessment: (entries) => postJson('/api/strength-assessment', { entries }),
  // Nem cache-elt: a dailyStats a naplózással és a nap váltásával változik
  getDashboard: () => getJson('/api/dashboard'),
  getCharts: () => getJsonCached('/api/charts'),
  // Friss chart-adat a cache megkerülésével (edzés naplózása után)
  refreshCharts: () => {
    invalidateCache('/api/charts');
    return getJsonCached('/api/charts');
  },
  // Nem cache-elt: a saját tervek mentés/szerkesztés után változnak
  getPlans: () => getJson('/api/plans'),
  // Nem cache-elt: a PR-lista a mentett edzésekből épül, mentés után frissül
  getPrs: () => getJson('/api/prs'),
  getPrHistory: (exercise) => getJson(`/api/prs/history?exercise=${encodeURIComponent(exercise)}`),
  // Nem cache-elt: az exercise maxes-ek az edzés közben változhatnak
  getExerciseMaxes: () => getJson('/api/exercise-maxes'),
  /* Ugyanaz soronként, dátummal és forrással — a profil rekord-csempéihez.
     Szintén nem cache-elt: egy most lezárt edzés azonnal átírhatja. */
  getExerciseRecords: () => getJson('/api/exercise-records'),
  /* A napló súly-konvenciói: kezenkénti gyakorlatok, testsúly-tényezők és a
     mai testsúly. Nem cache-elt: a testsúly a munkamenet közben is változhat,
     az élő PR-jelző pedig abból számol. */
  getWeightConventions: () => getJson('/api/weight-conventions'),
  /* Nem cache-elt: a lista a hívó VALÓDI eseményeiből áll össze (olvasatlan
     üzenet, meghívó, friss PR), tehát a panel minden megnyitásakor frisset
     kérünk — a munkamenetre eltett válasz órákig hazudna. */
  getNotifications: () => getJson('/api/notifications'),
  getDefaultSet: () => getJsonCached('/api/default-set'),
  // Az időalapú (kardió) sorok alapértékei és intenzitás-fokozatai. Mindkettő
  // referencia-adat: a fokozat KULCSA mentődik, a felirat innen jön, hogy a
  // kettő ne sodródjon szét (ugyanaz az elv, mint a mérési helyeknél).
  getDefaultCardioSet: () => getJsonCached('/api/default-cardio-set'),
  getCardioIntensities: () => getJsonCached('/api/cardio-intensities'),
  /* ---- Katalógus-keresés ----
     A szerver keres és lapoz (server/catalog-search.js); a válasz
     `{ items, total, nextOffset }`. Nem cache-elt: minden keresés más szelet. */
  searchExercises: ({ q, group, offset, limit, signal } = {}) =>
    getJson(`/api/exercises?${queryString({ q, group, offset, limit })}`, { signal }),
  // A csoport-chipek — referencia-adat, egyszer töltjük le
  getExerciseGroups: () => getJsonCached('/api/exercise-groups'),
  searchFoods: ({ q, offset, limit, signal } = {}) =>
    getJson(`/api/foods?${queryString({ q, offset, limit })}`, { signal }),
  // A beépített étel-kategóriák (a saját étel modál legördülője)
  getFoodGroups: () => getJsonCached('/api/food-groups'),
  // Ételek pontos név szerint — az edzői étrend már bent lévő tételeihez
  getFoodsByName: (names) => {
    const search = new URLSearchParams();
    names.forEach((name) => search.append('name', name));
    return getJson(`/api/foods/by-name?${search}`);
  },
  // A választható edzés-célok (kulcs + kártya-címke + felirat) — referencia-adat
  getGoals: () => getJsonCached('/api/goals'),

  /* ---- Edző–sportoló kapcsolat ----
     EGYIK sem cache-elt: a kapcsolatok, a sportolók állapota és az üzenetek
     a másik fél lépéseitől is változnak, tehát minden megnyitáskor friss
     adat kell. */
  getCoach: () => getJson('/api/coach'),
  acceptCoachInvite: (linkId) => postJson(`/api/coach/invites/${linkId}/accept`),
  declineCoachInvite: (linkId) => del(`/api/coach/invites/${linkId}`),
  leaveCoach: () => del('/api/coach'),
  getAthletes: () => getJson('/api/athletes'),
  inviteAthlete: (username) => postJson('/api/athletes', { username }),
  removeAthlete: (linkId) => del(`/api/athletes/${linkId}`),
  /* Terv-kiosztás. Az edző a SAJÁT tervei közül ajánl fel egyet; a sportoló
     fiókjába csak az elfogadás után kerül be — másolatként, a meglévő
     tervei mellé. */
  assignPlan: (linkId, planId, note) => postJson(`/api/athletes/${linkId}/plan`, { planId, note }),
  acceptPlanOffer: (id) => postJson(`/api/plan-offers/${id}/accept`),
  declinePlanOffer: (id) => del(`/api/plan-offers/${id}`),
  // Üzenetváltás — ugyanaz a szál mindkét oldalról, a kapcsolat azonosítójával
  getMessages: (linkId) => getJson(`/api/messages/${linkId}`),
  sendMessage: (linkId, text) => postJson(`/api/messages/${linkId}`, { text }),
  // A szál nyugtázása: a másik fél üzenetei olvasottá válnak. A felület
  // akkor küldi, amikor a hírfolyam TÉNYLEG látszik — nem minden lekérésnél.
  markMessagesRead: (linkId) => postJson(`/api/messages/${linkId}/read`),
  // A testsúly-napló. Írni nem innen írunk: a testsúlyt a napi check-in
  // kérdi, és a PUT /api/checkin weightKg mezője rögzíti (naponta egy sor).
  getWeightLog: () => getJson('/api/weight-log'),
  getNutrition: () => getJson('/api/nutrition'),
  /* ---- Víznapló ----
     A válasz mindig a nap FRISS állapota ({ totalMl, entries, targetMl }),
     ezért a felületnek nem kell külön újrakérdeznie. A szerver ugyanebben a
     körben a check-in folyadék-mezőjét is frissíti, tehát a készenlét is
     követi — a vízmérő nem külön számláló. */
  getWater: () => getJson('/api/water'),
  addWater: (ml) => postJson('/api/water', { ml }),
  deleteWaterEntry: (id) => sendJson('DELETE', `/api/water/${id}`),

  /* ---- Napi cél ----
     Két forrás lehet (edzői / saját); a válasz megmondja, honnan jön a szám,
     és hogy zárolt-e (`locked`: az edzőé, a sportoló nem módosíthatja). */
  saveNutritionGoal: (calories, protein) => putJson('/api/nutrition/goal', { calories, protein }),
  // A saját cél elvetése; a válasz az ezután érvényes cél (alapértelmezett).
  clearNutritionGoal: () => sendJson('DELETE', '/api/nutrition/goal'),
  setAthleteNutritionGoal: (linkId, calories, protein) =>
    putJson(`/api/athletes/${linkId}/nutrition-goal`, { calories, protein }),
  // Az edző víz-célja literben; a DELETE visszaáll a testsúlyból számoltra.
  // A válasz mindkettőnél a sportoló friss célja (waterMl-lel).
  setAthleteWaterGoal: (linkId, liters) =>
    putJson(`/api/athletes/${linkId}/water-goal`, { liters }),
  clearAthleteWaterGoal: (linkId) => sendJson('DELETE', `/api/athletes/${linkId}/water-goal`),
  /* ---- Edzői étrend ----
     Az étkezés { name, items: [{ name, grams }] } — a makrókat a szerver
     számolja. Az edzői műveletek válasza a sportoló FRISS étrendje. */
  addAthleteMeal: (linkId, meal) => postJson(`/api/athletes/${linkId}/meals`, meal),
  updateAthleteMeal: (linkId, id, meal) => putJson(`/api/athletes/${linkId}/meals/${id}`, meal),
  removeAthleteMeal: (linkId, id) => sendJson('DELETE', `/api/athletes/${linkId}/meals/${id}`),
  getMeals: () => getJson('/api/nutrition/meals'),
  // Egy étkezés MINDEN tételének naplózása ma — a válasz { entries, totals }
  logMeal: (id) => postJson(`/api/nutrition/meals/${id}/log`),
  // A mai naplózott tételek — a Táplálkozás oldal „Mai napló" listájához
  getNutritionLog: () => getJson('/api/nutrition/log'),
  // A legutóbb naplózott ételek (legújabb elöl), a legutóbbi adaggal
  getRecentFoods: () => getJson('/api/nutrition/recent'),
  // Étel naplózása név + adag (gramm) alapján — a válasz { entry, totals }.
  // A makrókat a szerver számolja át az adagra, a kliens csak a grammot küldi.
  addNutritionEntry: (name, grams) => postJson('/api/nutrition/log', { name, grams }),
  // Naplóbejegyzés visszavonása — a válasz a frissített napi összesítő
  removeNutritionEntry: (id) => sendJson('DELETE', `/api/nutrition/log/${id}`),

  /* ---- Saját ételek + vonalkód ----
     A kalóriát a szerver számolja a makrókból (Atwater 4/4/9); a kcalMode
     'manual' esetén a megadott érték marad, de a szerver akkor is sávban tartja. */
  addCustomFood: (food) => postJson('/api/foods/custom', food),
  removeCustomFood: (id) => del(`/api/foods/custom/${id}`),
  // Vonalkód feloldása: saját étel → szerver-cache → Open Food Facts.
  // getJsonDetailed, mert itt a szerver magyar hibaüzenete a lényeg.
  lookupBarcode: (code) => getJsonDetailed(`/api/foods/barcode/${encodeURIComponent(code)}`),
  getWorkouts: () => getJson('/api/workouts'),
  // Edzés mentése — a szerver visszaadja a mentett { id, name, date, exercises }-t.
  // A planId azt rögzíti, melyik tervből indult az edzés (a Tervek oldali
  // haladás ebből párosít, nem névegyezésből).
  /* Edzés utáni visszajelzés az edzőnek: strukturált (nehézség, közérzet) +
     szabad szöveg. Ugyanarra az edzésre újraküldve felülír. */
  /* ---- Megjegyzések egy gyakorlathoz ----
     A címzés a ház szabályát követi: a sajátodat id nélkül éred el, a
     sportolódét a KAPCSOLAT azonosítójával — a belső user-id nem kerül ki. */
  getMyCommentsByTarget: () => getJson('/api/comments/by-target'),
  addMyComment: (targetId, text) => postJson('/api/comments', { targetId, text }),
  // Csak a SAJÁT megjegyzés törölhető — edzőként és sportolóként is.
  deleteMyComment: (commentId) => del(`/api/comments/${commentId}`),
  addAthleteComment: (linkId, targetId, text) =>
    postJson(`/api/athletes/${linkId}/comments`, { targetId, text }),
  saveWorkoutFeedback: (workoutId, feedback) =>
    putJson(`/api/workouts/${workoutId}/feedback`, feedback),
  // A `programStep` a programnap helyzete a sablonból: a szerver ebből veszi
  // észre, ha a napot egy másik lapon már lezárták (409).
  // A `retryAge` egy elveszett válaszú mentés ismétlése: ennyi másodperce volt
  // az első kísérlet — a szerver onnantól keresi a már bent lévő edzést.
  saveWorkout: (name, exercises, planId, programStep, retryAge) =>
    postJson('/api/workouts', { name, exercises, planId, programStep, retryAge }),
  // Mentett edzés javítása. A dátumot NEM küldjük: az edzés a saját napján
  // marad — a javítás nem helyezi át a naplóban.
  updateWorkout: (id, name, exercises) => putJson(`/api/workouts/${id}`, { name, exercises }),
  // Mentett edzés törlése. A szerver az egyéni csúcsokat is újraszámolja,
  // ezért utána a PR-lista és a diagramok is frissítendők.
  deleteWorkout: (id) => del(`/api/workouts/${id}`),
  // Az épp szerkesztett edzés piszkozata — betöltéskor visszaáll, minden változtatás menti
  saveWorkoutDraft: (name, exercises, planId, workoutId, programStep) =>
    putJson('/api/workout-draft', { name, exercises, planId, workoutId, programStep }),
  // Az edzés lezárása után a piszkozat törlődik — új edzés kezdhető ugyanaznap
  clearWorkoutDraft: () => del('/api/workout-draft'),
  // Edzésterv mentése/szerkesztése (terv-építő) — a hét hét napja (plan-week.js);
  // a szerver a mentett tervet adja vissza
  savePlan: (name, week) => postJson('/api/plans', { name, week }),
  updatePlan: (id, name, week) => putJson(`/api/plans/${id}`, { name, week }),
  // Egyszerre egy aktív terv: csak annak a hete töltődik az Edzés oldalra
  setPlanActive: (id, active) => postJson(`/api/plans/${id}/active`, { active }),
  // Blokkos programok (server/routes/programs.js)
  createProgram: (name, program) => postJson('/api/programs', { name, program }),
  updateProgram: (id, name, program) => putJson(`/api/programs/${id}`, { name, program }),
  getProgram: (id) => getJson(`/api/programs/${id}`),
  getProgramActivation: (id) => getJson(`/api/programs/${id}/activation`),
  activateProgram: (id, trainingMaxes, oneRms) =>
    postJson(`/api/programs/${id}/activate`, { trainingMaxes, oneRms }),
  skipProgram: (id, to) => postJson(`/api/programs/${id}/skip`, { to }),
  stepBackProgram: (id) => postJson(`/api/programs/${id}/back`, {}),
  approveProgramReview: (id, decisions) => postJson(`/api/programs/${id}/review`, { decisions }),
  decideProgramMid: (id, decisions) =>
    postJson(`/api/programs/${id}/mid`, decisions ? { decisions } : { reject: true }),
  getTrainingMaxes: () => getJson('/api/training-maxes'),
  /** A programozó képlet-környezete: TM, 1RM, testsúly, és a megadott
      gyakorlatok alap lépésköze (a szerver számolja, ld. formulaContext). */
  getProgramContext: (names = []) =>
    getJson(
      `/api/programs/context?${new URLSearchParams(names.map((name) => ['ex', name])).toString()}`,
    ),
  // Az Edzés oldal induló tartalma: aznapi piszkozat / napra ütemezett terv / null
  getWorkoutTemplate: () => getJson('/api/workout-template'),
  getWorkoutDraft: () => getJson('/api/workout-draft'),
  // Teljes adat-pillanatkép a beállítások exportjához
  exportAll: () => getJson('/api/export'),
  // Recovery Engine — egyik sem cache-elt: naponta (és minden check-in,
  // ill. edzés-mentés után) változnak.
  getReadiness: () => getJson('/api/readiness'),
  /* Ajánlott gyakorlatok a választó tetejére: az edzés címéből, és ha
     `withReadiness`, a mai regeneráltságból is. Nem cache-elt — a cím és a
     készenlét is változik. */
  getExerciseSuggestions: (title, { withReadiness = false } = {}) =>
    getJson(
      `/api/exercise-suggestions?title=${encodeURIComponent(title)}${withReadiness ? '&readiness=1' : ''}`,
    ),
  /* Készenlét-alapú javaslat a MAI naplóra. Az apply ÚJRASZÁMOLJA a
     javaslatot a szerveren — a kliens listáját nem fogadja el bemenetként,
     különben egy hamisított kérés tetszőleges gyakorlatot törölhetne. */
  getSessionAdvice: () => getJson('/api/readiness/advice'),
  // A token a látott javaslat ujjlenyomata: ha a napló azóta változott, 409
  applySessionAdvice: (token) => postJson('/api/readiness/advice/apply', { token }),
  getCheckin: () => getJson('/api/checkin'),
  // A mentés a friss riportot is visszaadja, hogy a felület egy körből frissüljön
  saveCheckin: (fields) => putJson('/api/checkin', fields),

  /* ---- Fiók ----
     A me() a 401-et NEM hibaként kezeli: az a „nincs belépve" normális
     válasza, és a belépő képernyő ebből indul. A firstRun jelzi, ha még
     egyetlen fiók sincs — ilyenkor rögtön a regisztrációt kínáljuk. */
  me: async () => {
    try {
      const res = await request('/api/auth/me', {}, { sessionGuard: false });
      return { user: await res.json(), firstRun: false };
    } catch (err) {
      if (err.status !== 401) throw err;
      return { user: null, firstRun: Boolean(err.detail?.firstRun) };
    }
  },
  login: (username, password) => authRequest('/api/auth/login', { username, password }),
  register: (username, displayName, password) =>
    authRequest('/api/auth/register', { username, displayName, password }),
  logout: () => authRequest('/api/auth/logout'),
  /* Jelszóváltoztatás és fióktörlés. Mindkettő a JELENLEGI jelszót is kéri —
     a munkamenet-süti önmagában nem elég hozzájuk. A jelszóváltás válasza új
     sütit ad (a többi eszköz munkamenete megszűnik), a törlésé pedig törli a
     sütit; utána a felület újratölt, és a belépő képernyőre esik vissza. */
  changePassword: (currentPassword, newPassword) =>
    putJson('/api/auth/password', { currentPassword, newPassword }),
  deleteAccount: (password) => postJson('/api/auth/delete-account', { password }),
};

export { SESSION_LOST, api, clientDate, requestHeaders };
