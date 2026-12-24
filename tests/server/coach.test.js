/**
 * Podium — az EDZŐ–SPORTOLÓ kapcsolat végponti tesztjei
 * ----------------------------------------------------------
 * Ez a fájl azt őrzi, ami az Edző oldalt valódivá teszi: két különböző fiók
 * kapcsolatba lép, üzenetet vált, és az edző a sportoló SAJÁT naplójából
 * számolt összegzést látja — de csak azután, hogy a sportoló elfogadta a
 * meghívót, és csak addig, amíg a kapcsolat él.
 *
 * A hangsúly a HOZZÁFÉRÉSEN van: a users.test.js azt bizonyítja, hogy idegen
 * nem lát bele más adatába; itt az a kérdés, hogy a BELEEGYEZÉSSEL létrejött
 * kapcsolat pontosan annyit nyit meg, amennyit kell — se többet (harmadik fél,
 * függő meghívó, lezárt kapcsolat), se kevesebbet.
 *
 * Az api.test.js-hez hasonlóan a VALÓDI szervert indítja el, saját ideiglenes
 * adatbázissal, és HTTP-n beszél vele.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer, cookieFrom, gyakorlat } from './test-harness.js';

const { request } = await startServer({ label: 'coach' });

/** Új fiók + belépett munkamenet egy lépésben. */
async function register(username, displayName) {
  const res = await request('POST', '/api/auth/register', {
    body: { username, displayName, password: 'jelszo123' },
  });
  assert.equal(res.status, 201, `${username} regisztrációja`);
  return cookieFrom(res);
}

/* A három szereplő: edző, sportoló, és egy kívülálló, akinek semmi köze
   hozzájuk — ő a teszt „támadója". */
const coach = { cookie: await register('edzo', 'Kovács Bence') };
const athlete = { cookie: await register('sportolo', 'Nagy Petra') };
const outsider = { cookie: await register('idegen', 'Idegen Ilona') };

let linkId = 0;

/** A rám érvényes napi cél — a napi összesítőn át, ahonnan a felület is olvassa. */
/** A sportoló saját szála a gyakorlathoz — a csoportosított lekérésből,
    ahogy a felület is olvassa. */
const threadOf = async (cookie) =>
  (await request('GET', '/api/comments/by-target', { cookie })).json[`${mgWorkoutId}:0`] ?? [];

/** Az edző szemszöge: a sportoló-kártya megjegyzései erre a gyakorlatra
    (null, ha a sportoló nincs a listáján). */
async function coachNotesOf(cookie) {
  const { athletes = [] } = (await request('GET', '/api/athletes', { cookie })).json ?? {};
  const kartya = athletes.find((a) => a.name === 'Megj Mária');
  return kartya ? kartya.exerciseNotes.filter((n) => n.target === `${mgWorkoutId}:0`) : null;
}

const goalOf = async (cookie) => (await request('GET', '/api/nutrition', { cookie })).json.goal;

/* ======================================================================
   1. Hozzáférés-védelem
   ====================================================================== */

test('bejelentkezés nélkül a kapcsolat- és üzenet-végpontok is 401-et adnak', async () => {
  const endpoints = [
    ['GET', '/api/athletes'],
    ['POST', '/api/athletes'],
    ['DELETE', '/api/athletes/1'],
    ['GET', '/api/coach'],
    ['DELETE', '/api/coach'],
    ['POST', '/api/coach/invites/1/accept'],
    ['DELETE', '/api/coach/invites/1'],
    ['GET', '/api/messages/1'],
    ['POST', '/api/messages/1'],
    ['POST', '/api/messages/1/read'],
    ['GET', '/api/goals'],
    ['PUT', '/api/user'],
    ['GET', '/api/comments/by-target'],
    ['POST', '/api/comments'],
    ['DELETE', '/api/comments/1'],
    ['POST', '/api/athletes/1/comments'],
    ['PUT', '/api/workouts/1/feedback'],
    ['PUT', '/api/nutrition/goal'],
    ['DELETE', '/api/nutrition/goal'],
    ['PUT', '/api/athletes/1/nutrition-goal'],
    ['PUT', '/api/athletes/1/water-goal'],
    ['DELETE', '/api/athletes/1/water-goal'],
    ['POST', '/api/athletes/1/meals'],
    ['PUT', '/api/athletes/1/meals/1'],
    ['DELETE', '/api/athletes/1/meals/1'],
    ['GET', '/api/nutrition/meals'],
    ['POST', '/api/nutrition/meals/1/log'],
    ['GET', '/api/readiness/advice'],
    ['POST', '/api/readiness/advice/apply'],
    ['GET', '/api/strength-assessment'],
    ['POST', '/api/strength-assessment'],
    ['DELETE', '/api/plans/1'],
    ['PUT', '/api/weight-log/1'],
    ['DELETE', '/api/weight-log/1'],
    ['PUT', '/api/nutrition/log/1'],
    ['GET', '/api/measurements'],
    ['GET', '/api/measurements/sites'],
    ['PUT', '/api/measurements'],
    ['DELETE', '/api/measurements/1'],
    ['POST', '/api/athletes/1/plan'],
    ['POST', '/api/plan-offers/1/accept'],
    ['DELETE', '/api/plan-offers/1'],
    ['GET', '/api/foods/barcode/1'],
  ];
  for (const [method, urlPath] of endpoints) {
    const res = await request(method, urlPath, { body: method === 'GET' ? undefined : {} });
    assert.equal(res.status, 401, `${method} ${urlPath} védtelen!`);
  }
});

/* ======================================================================
   2. Meghívás
   ====================================================================== */

test('friss fióknak nincs edzője és nincs sportolója', async () => {
  const mine = await request('GET', '/api/athletes', { cookie: coach.cookie });
  assert.deepEqual(mine.json, { athletes: [], invites: [] });

  const theirs = await request('GET', '/api/coach', { cookie: athlete.cookie });
  assert.deepEqual(theirs.json, {
    coach: null,
    me: null,
    planHistory: [],
    invites: [],
    planOffers: [],
  });

  /* A `sex` a fiók SAJÁT tulajdonsága (a profil erőszint-érméhez kell, ahol a
     küszöbök nemenként eltérnek) — ettől a lista bővül, de a teszt szándéka
     ugyanaz: szerepkör-jelző (hasCoach / coachesAthletes) NEM kerülhet bele,
     mert az nem a fiók tulajdonsága, hanem a kapcsolatokból következik. */
  const user = await request('GET', '/api/user', { cookie: coach.cookie });
  assert.deepEqual(
    Object.keys(user.json).sort(),
    ['birthYear', 'goal', 'name', 'sex', 'username'],
    'a fiók alakjában nincs szerepkör-jelző: az a kapcsolatokból következik',
  );
});

test('a meghívó visszautasítja az ismeretlen nevet és az önmeghívást', async () => {
  const unknown = await request('POST', '/api/athletes', {
    cookie: coach.cookie,
    body: { username: 'nincs-ilyen' },
  });
  assert.equal(unknown.status, 404);

  const self = await request('POST', '/api/athletes', {
    cookie: coach.cookie,
    body: { username: 'edzo' },
  });
  assert.equal(self.status, 400);

  const empty = await request('POST', '/api/athletes', { cookie: coach.cookie, body: {} });
  assert.equal(empty.status, 400);
});

test('a kiírt „@név” alak is meghívható (H9)', async () => {
  const cookie = await register('kukacos', 'Kukacos Kata');
  const res = await request('POST', '/api/athletes', {
    cookie: coach.cookie,
    body: { username: '@Kukacos' },
  });
  assert.equal(res.status, 201);
  assert.equal(res.json.username, 'kukacos');
  await request('DELETE', `/api/coach/invites/${res.json.linkId}`, { cookie });
});

test('a meghívó függő marad, és addig NEM ad hozzáférést', async () => {
  const res = await request('POST', '/api/athletes', {
    cookie: coach.cookie,
    body: { username: 'SportolO' }, // nagybetűkkel is megtalálja
  });
  assert.equal(res.status, 201);
  assert.equal(res.json.username, 'sportolo');
  assert.equal(res.json.name, 'Nagy Petra');
  linkId = res.json.linkId;

  // Az edzőnél a meghívó látszik, sportoló viszont még nincs
  const mine = await request('GET', '/api/athletes', { cookie: coach.cookie });
  assert.equal(mine.json.athletes.length, 0, 'elfogadás előtt nincs sportoló');
  assert.equal(mine.json.invites.length, 1);
  assert.equal(mine.json.invites[0].linkId, linkId);

  /* A függő meghívó MEZŐI is számítanak, nem csak a sportoló-lista üressége:
     a beleegyezés előtt a másik fél fiók-beállítása (edzés-cél) nem mehet ki.
     Kulcsra ellenőrizzük, mert egy új mező hozzávétele némán szivárogtatna. */
  assert.deepEqual(
    Object.keys(mine.json.invites[0]).sort(),
    ['at', 'linkId', 'name', 'username'],
    'a függő meghívó csak az azonosításhoz szükséges mezőket adja ki',
  );

  // A sportolónál a meghívó megjelenik, de edző még nincs
  const theirs = await request('GET', '/api/coach', { cookie: athlete.cookie });
  assert.equal(theirs.json.coach, null);
  assert.equal(theirs.json.invites.length, 1);
  assert.equal(theirs.json.invites[0].name, 'Kovács Bence');
  // Ugyanez a szabály a MÁSIK irányban: az edző célja sem megy ki elfogadás előtt.
  assert.deepEqual(
    Object.keys(theirs.json.invites[0]).sort(),
    ['at', 'linkId', 'name', 'username'],
    'a beérkezett meghívó sem ad ki az edző fiók-beállításából',
  );

  // Üzenetet küldeni még nem lehet: a szál csak élő kapcsolatban létezik
  const msg = await request('GET', `/api/messages/${linkId}`, { cookie: coach.cookie });
  assert.equal(msg.status, 404, 'függő kapcsolatnak nincs üzenet-szála');

  // Ugyanaz a meghívó nem duplázható
  const again = await request('POST', '/api/athletes', {
    cookie: coach.cookie,
    body: { username: 'sportolo' },
  });
  assert.equal(again.status, 409);
});

test('idegen nem fogadhatja el a más nevére szóló meghívót', async () => {
  const res = await request('POST', `/api/coach/invites/${linkId}/accept`, {
    cookie: outsider.cookie,
  });
  assert.equal(res.status, 404);

  const remove = await request('DELETE', `/api/coach/invites/${linkId}`, {
    cookie: outsider.cookie,
  });
  assert.equal(remove.status, 404);

  const drop = await request('DELETE', `/api/athletes/${linkId}`, { cookie: outsider.cookie });
  assert.equal(drop.status, 404, 'a kapcsolatot csak az edzője bonthatja');
});

/* ======================================================================
   3. Elfogadás — innen látszanak az adatok
   ====================================================================== */

test('elfogadás után az edző látja a sportolót', async () => {
  const accept = await request('POST', `/api/coach/invites/${linkId}/accept`, {
    cookie: athlete.cookie,
  });
  assert.equal(accept.status, 200);
  assert.equal(accept.json.coach.username, 'edzo');

  const mine = await request('GET', '/api/athletes', { cookie: coach.cookie });
  assert.equal(mine.json.invites.length, 0, 'a meghívó elfogadás után nem függő többé');
  assert.equal(mine.json.athletes.length, 1);
  assert.equal(mine.json.athletes[0].name, 'Nagy Petra');

  const theirs = await request('GET', '/api/coach', { cookie: athlete.cookie });
  assert.equal(theirs.json.coach.username, 'edzo', 'a sportoló oldalán is él a kapcsolat');
  assert.equal(theirs.json.invites.length, 0);
});

test('a kártya a sportoló SAJÁT naplójából számol', async () => {
  // A sportoló naplója: heti 2 napra ütemezett terv + egy lezárt edzés
  const plan = await request('POST', '/api/plans', {
    cookie: athlete.cookie,
    body: { name: 'Erőnléti alapok', exercises: [gyakorlat('Guggolás', 100)], days: [0, 3] },
  });
  assert.equal(plan.status, 201);

  // A mentés dátumát a SZERVER adja (mindig a mai nap), ezért itt csak a mai
  // edzés vizsgálható; a napokon átívelő logikát (terv-követés, sorozat,
  // riasztások) a coaching.test.js méri, ahol a dátum megadható.
  const saved = await request('POST', '/api/workouts', {
    cookie: athlete.cookie,
    body: { name: 'Alsótest', exercises: [gyakorlat('Guggolás', 120)] },
  });
  assert.equal(saved.status, 201);

  const res = await request('GET', '/api/athletes', { cookie: coach.cookie });
  const card = res.json.athletes[0];

  assert.equal(card.linkId, linkId);
  assert.equal(card.plan, 'Erőnléti alapok', 'az aktív terv a sportoló tervéből jön');
  assert.equal(card.lastWorkout, 'ma');
  assert.ok(card.streak >= 1, 'a sorozat a mai edzésből legalább 1');
  assert.ok(card.readiness > 0 && card.readiness <= 100, 'a készenlét a Recovery Engine-ből');
  assert.match(card.weekly, /^\d+\/(\d+|–)$/, 'a heti állás "megvolt/kitűzött" alakú');
  assert.equal(card.weekly.split('/')[1], '2', 'a kitűzött a terv két napjából jön');
  assert.ok(
    card.recent.some((entry) => entry.includes('Alsótest')),
    'az aktivitás a valódi edzésekből épül',
  );
  assert.ok(!('userId' in card), 'a sportoló belső azonosítója nem szivárog ki');
});

test('a sportoló UGYANAZT a kártyát látja magáról, amit az edzője', async () => {
  const coachSide = (await request('GET', '/api/athletes', { cookie: coach.cookie })).json
    .athletes[0];
  const res = await request('GET', '/api/coach', { cookie: athlete.cookie });
  assert.equal(res.status, 200);
  const { me, coach: myCoach } = res.json;

  assert.ok(me, 'élő kapcsolatban a sportolói panel megkapja a saját kártyáját');
  for (const key of ['linkId', 'readiness', 'adherence', 'rating', 'alert', 'weekly', 'plan']) {
    assert.deepEqual(me[key], coachSide[key], `a(z) ${key} mindkét oldalon ugyanaz`);
  }
  assert.deepEqual(me.recent, coachSide.recent, 'az aktivitás-lista is ugyanaz');
  assert.equal(me.name, 'Nagy Petra');
  assert.ok(!('userId' in me), 'a saját kártyán sincs belső azonosító');
  assert.match(myCoach.since, /^\d{4}-\d{2}-\d{2}T/, 'az elfogadás időpontja ISO alakban');
  assert.deepEqual(res.json.planHistory, [], 'még nincs megválaszolt ajánlat');
});

test('a kívülálló továbbra sem lát semmit', async () => {
  const mine = await request('GET', '/api/athletes', { cookie: outsider.cookie });
  assert.deepEqual(mine.json.athletes, []);

  const thread = await request('GET', `/api/messages/${linkId}`, { cookie: outsider.cookie });
  assert.equal(thread.status, 404, 'idegen nem olvashatja a szálat');

  const send = await request('POST', `/api/messages/${linkId}`, {
    cookie: outsider.cookie,
    body: { text: 'Beleszólok' },
  });
  assert.equal(send.status, 404, 'idegen nem írhat a szálba');

  // Értelmezhetetlen azonosítóra sem hibázhat a szerver: 400, nem 500 (és nem 404 —
  // az a nem létező vagy nem saját kapcsolaté, ld. http/access.js)
  const bogus = await request('GET', '/api/messages/abc', { cookie: coach.cookie });
  assert.equal(bogus.status, 400);

  const read = await request('POST', `/api/messages/${linkId}/read`, { cookie: outsider.cookie });
  assert.equal(read.status, 404, 'idegen nem nyugtázhatja más szálát');
});

/* ======================================================================
   4. Üzenetek
   ====================================================================== */

test('az üzenet mindkét irányban megérkezik, és a "mine" a nézőtől függ', async () => {
  const sent = await request('POST', `/api/messages/${linkId}`, {
    cookie: coach.cookie,
    body: { text: 'Szép munka a guggolásnál!' },
  });
  assert.equal(sent.status, 201);
  assert.equal(sent.json.mine, true);

  const reply = await request('POST', `/api/messages/${linkId}`, {
    cookie: athlete.cookie,
    body: { text: 'Köszönöm, jövő héten emelek!' },
  });
  assert.equal(reply.status, 201);

  const asCoach = await request('GET', `/api/messages/${linkId}`, { cookie: coach.cookie });
  assert.equal(asCoach.json.partner.name, 'Nagy Petra');
  assert.equal(asCoach.json.partner.role, 'athlete');
  assert.deepEqual(
    asCoach.json.messages.map((m) => m.mine),
    [true, false],
    'időrendben, a saját elöl',
  );

  const asAthlete = await request('GET', `/api/messages/${linkId}`, { cookie: athlete.cookie });
  assert.equal(asAthlete.json.partner.name, 'Kovács Bence');
  assert.equal(asAthlete.json.partner.role, 'coach');
  assert.deepEqual(
    asAthlete.json.messages.map((m) => m.mine),
    [false, true],
    'ugyanaz a szál, fordított nézőpont',
  );
  assert.equal(asAthlete.json.messages[0].text, 'Szép munka a guggolásnál!');

  // A kártya az utolsó üzenetet idézi, az EDZŐ szemszögéből jelölve
  const card = (await request('GET', '/api/athletes', { cookie: coach.cookie })).json.athletes[0];
  assert.equal(card.lastMessage.text, 'Köszönöm, jövő héten emelek!');
  assert.equal(card.lastMessage.mine, false, 'az utolsó szó a sportolóé volt');
});

test('az olvasatlan üzenet számít, a nyugtázás után nem', async () => {
  /* A kiindulás: a fenti teszt két üzenete még nyugtázatlan. Mindkét fél a
     MÁSIK üzenetét látja olvasatlanként — a sajátját senki nem "olvassa el". */
  const coachThread = await request('GET', `/api/messages/${linkId}`, { cookie: coach.cookie });
  assert.equal(coachThread.json.unread, 1, 'az edzőnek a sportoló üzenete olvasatlan');
  assert.deepEqual(
    coachThread.json.messages.map((m) => m.read),
    [false, false],
    'még egyik üzenetet sem olvasták el',
  );

  // A kártya és a nézetváltó jelvénye ugyanabból a számból él
  const before = (await request('GET', '/api/athletes', { cookie: coach.cookie })).json.athletes[0];
  assert.equal(before.unread, 1);
  const athleteSide = await request('GET', '/api/coach', { cookie: athlete.cookie });
  assert.equal(athleteSide.json.coach.unread, 1, 'a sportolónak az edző üzenete olvasatlan');

  // Az edző elolvassa: CSAK a sportoló üzenete válik olvasottá
  const read = await request('POST', `/api/messages/${linkId}/read`, { cookie: coach.cookie });
  assert.equal(read.status, 200);
  assert.equal(read.json.read, 1, 'egy üzenet vált olvasottá');

  const after = (await request('GET', '/api/athletes', { cookie: coach.cookie })).json.athletes[0];
  assert.equal(after.unread, 0, 'az edzőnek nincs több hátraléka');

  const stillUnread = await request('GET', '/api/coach', { cookie: athlete.cookie });
  assert.equal(
    stillUnread.json.coach.unread,
    1,
    'a sportoló hátralékát az edző olvasása nem érinti',
  );

  /* A küldő a saját üzenetén látja, hogy elolvasták — ez az "olvasva" jelölés.
     A sportoló szemszögéből: a SAJÁT üzenete (mine) most már read. */
  const asAthlete = await request('GET', `/api/messages/${linkId}`, { cookie: athlete.cookie });
  const own = asAthlete.json.messages.find((m) => m.mine);
  assert.equal(own.read, true, 'az edző elolvasta a sportoló üzenetét');
  assert.equal(asAthlete.json.unread, 1, 'a sportolónak viszont maradt olvasatlanja');
});

test('a nyugtázás idempotens, és az új üzenet újra hátralékot csinál', async () => {
  const again = await request('POST', `/api/messages/${linkId}/read`, { cookie: coach.cookie });
  assert.equal(again.status, 200);
  assert.equal(again.json.read, 0, 'hátralék nélkül nincs mit megjelölni');

  await request('POST', `/api/messages/${linkId}`, {
    cookie: athlete.cookie,
    body: { text: 'Kihagytam a keddi edzést.' },
  });
  const thread = await request('GET', `/api/messages/${linkId}`, { cookie: coach.cookie });
  assert.equal(thread.json.unread, 1, 'az új üzenet olvasatlanul érkezik');

  // A GET önmagában NEM jelöl olvasottnak: a halk frissítés nem jelenti, hogy
  // a felhasználó a képernyőn is látta a szálat.
  const twice = await request('GET', `/api/messages/${linkId}`, { cookie: coach.cookie });
  assert.equal(twice.json.unread, 1, 'a lekérés önmagában nem nyugtáz');

  await request('POST', `/api/messages/${linkId}/read`, { cookie: coach.cookie });
});

test('az üres üzenetet elutasítja, a hosszút levágja', async () => {
  const empty = await request('POST', `/api/messages/${linkId}`, {
    cookie: coach.cookie,
    body: { text: '   ' },
  });
  assert.equal(empty.status, 400);

  const long = await request('POST', `/api/messages/${linkId}`, {
    cookie: coach.cookie,
    body: { text: 'a'.repeat(500) },
  });
  assert.equal(long.status, 201);
  assert.equal(long.json.text.length, 280);
});

/* ======================================================================
   5. Értesítések — a panel valódi eseményekből
   ====================================================================== */

test('az értesítés-panel a hívó valódi eseményeiből áll össze', async () => {
  /* Kiindulás: a kapcsolat él (a sportoló elfogadta a meghívót), a sportoló
     ma naplózott egy guggolást, és az edző már mindent elolvasott. */
  const forCoach = (await request('GET', '/api/notifications', { cookie: coach.cookie })).json;

  const accepted = forCoach.find((n) => n.cat === 'coach');
  assert.ok(accepted, 'az elfogadott meghívó értesítés');
  assert.equal(accepted.text, 'Nagy Petra elfogadta a meghívódat');
  assert.ok(accepted.at, 'valódi időbélyeggel — nem „5 órája"');

  assert.equal(
    forCoach.some((n) => n.cat === 'message'),
    false,
    'elolvasott szálra nincs üzenet-értesítés',
  );

  /* A sportoló oldala más: neki az edző üzenete még olvasatlan, és a saját
     mai csúcsa is friss esemény. Elfogadott meghívója viszont NINCS —
     ő fogadta el a másikét. */
  const forAthlete = (await request('GET', '/api/notifications', { cookie: athlete.cookie })).json;

  /* Az edző két üzenete vár rá olvasatlanul, tehát az ÖSSZEVONT alak jár —
     szálanként egy sor akkor is, ha közben tíz üzenet gyűlt össze. */
  const message = forAthlete.find((n) => n.cat === 'message');
  assert.ok(message, 'az olvasatlan üzenet értesítés');
  assert.equal(message.text, '2 új üzenet — Kovács Bence');

  const pr = forAthlete.find((n) => n.cat === 'pr');
  assert.ok(pr, 'a mai guggolás egyéni csúcsa is esemény');
  assert.match(pr.text, /^Új egyéni csúcs: Guggolás — \d+ kg \(becsült 1RM\)$/);

  assert.equal(
    forAthlete.some((n) => n.text.includes('elfogadta a meghívódat')),
    false,
    'nem a sportoló meghívóját fogadták el',
  );

  // Időrend: a lista legfrissebbel kezdődik
  const times = forAthlete.map((n) => n.at);
  assert.deepEqual(times, [...times].sort().reverse(), 'legfrissebb elöl');
});

test('az olvasatlan üzenet értesítése a nyugtázással eltűnik', async () => {
  await request('POST', `/api/messages/${linkId}`, {
    cookie: athlete.cookie,
    body: { text: 'Holnap pótolom!' },
  });

  const before = (await request('GET', '/api/notifications', { cookie: coach.cookie })).json;
  const item = before.find((n) => n.cat === 'message');
  assert.equal(item.text, 'Új üzenet — Nagy Petra: „Holnap pótolom!”');

  await request('POST', `/api/messages/${linkId}/read`, { cookie: coach.cookie });

  const after = (await request('GET', '/api/notifications', { cookie: coach.cookie })).json;
  assert.equal(
    after.some((n) => n.cat === 'message'),
    false,
    'az elolvasott szál nem értesít tovább — a panel magától tisztul',
  );
});

test('a panel SEM szivárogtat: a kívülálló csak a sajátját látja', async () => {
  const mine = (await request('GET', '/api/notifications', { cookie: outsider.cookie })).json;
  assert.deepEqual(mine, [], 'nincs kapcsolata és nincs naplója — nincs értesítése sem');

  const unauth = await request('GET', '/api/notifications');
  assert.equal(unauth.status, 401, 'bejelentkezés nélkül nem is kérdezhető');
});

/* ======================================================================
   6. Egy edző egyszerre, és a leválás
   ====================================================================== */

test('második edző csak leválás után fogadható el', async () => {
  const invite = await request('POST', '/api/athletes', {
    cookie: outsider.cookie,
    body: { username: 'sportolo' },
  });
  assert.equal(invite.status, 201);

  const accept = await request('POST', `/api/coach/invites/${invite.json.linkId}/accept`, {
    cookie: athlete.cookie,
  });
  assert.equal(accept.status, 409, 'már van edzője');

  // A meghívó elutasítható
  const decline = await request('DELETE', `/api/coach/invites/${invite.json.linkId}`, {
    cookie: athlete.cookie,
  });
  assert.equal(decline.status, 204);
  const after = await request('GET', '/api/coach', { cookie: athlete.cookie });
  assert.equal(after.json.invites.length, 0);
});

test('leválás után az edző nem lát semmit, és a szál is megszűnik', async () => {
  const leave = await request('DELETE', '/api/coach', { cookie: athlete.cookie });
  assert.equal(leave.status, 204);

  const mine = await request('GET', '/api/athletes', { cookie: coach.cookie });
  assert.deepEqual(mine.json.athletes, [], 'a sportoló eltűnt az edzői panelről');

  const thread = await request('GET', `/api/messages/${linkId}`, { cookie: coach.cookie });
  assert.equal(thread.status, 404, 'a bontott kapcsolat üzenetei nem érhetők el');

  const theirs = await request('GET', '/api/coach', { cookie: athlete.cookie });
  assert.equal(theirs.json.coach, null, 'a sportolónak nincs többé edzője');
  assert.equal(theirs.json.me, null, 'leválás után a saját kártya sem jön');
  assert.deepEqual(theirs.json.planHistory, []);
});

test('a kapcsolat nem fordulhat meg: az edző és a sportoló szerepe nem cserélhető', async () => {
  /* Kiindulás: az előző teszt után a „sportolo" fióknak nincs edzője.
     Ő most meghívja „edzo"-t SPORTOLÓNAK — ez még szabályos, hiszen nincs
     köztük élő kapcsolat. */
  const backwardsInvite = await request('POST', '/api/athletes', {
    cookie: athlete.cookie,
    body: { username: 'edzo' },
  });
  assert.equal(backwardsInvite.status, 201);

  // Közben viszont „edzo" hívja meg őt, és el is fogadja: innentől edzi őt.
  const invite = await request('POST', '/api/athletes', {
    cookie: coach.cookie,
    body: { username: 'sportolo' },
  });
  assert.equal(invite.status, 201);
  const accepted = await request('POST', `/api/coach/invites/${invite.json.linkId}/accept`, {
    cookie: athlete.cookie,
  });
  assert.equal(accepted.status, 200);

  /* A korábbi, függő meghívó ezek után NEM fogadható el: az edző a saját
     sportolójának lenne a sportolója. Két külön üzenet-szál jönne létre
     ugyanazzal az emberrel, és a felületen nem látszana, melyikbe írsz. */
  const accept = await request('POST', `/api/coach/invites/${backwardsInvite.json.linkId}/accept`, {
    cookie: coach.cookie,
  });
  assert.equal(accept.status, 409, 'a saját sportolód nem lehet az edződ');

  // Új meghívót sem lehet küldeni a saját edződnek
  await request('DELETE', `/api/athletes/${backwardsInvite.json.linkId}`, {
    cookie: athlete.cookie,
  });
  const again = await request('POST', '/api/athletes', {
    cookie: athlete.cookie,
    body: { username: 'edzo' },
  });
  assert.equal(again.status, 409);
  assert.match(again.json.error, /edződ/, 'a hibaüzenet megmondja, mi az akadály');

  // Takarítás: a következő teszt friss kapcsolattal indul
  assert.equal((await request('DELETE', '/api/coach', { cookie: athlete.cookie })).status, 204);
});

/* ======================================================================
   6. Edzés-cél (a kártya címkéje)
   ====================================================================== */

test('az edzés-cél mentődik, és csak ismert kulcs fogadható el', async () => {
  const goals = await request('GET', '/api/goals', { cookie: athlete.cookie });
  assert.ok(Array.isArray(goals.json) && goals.json.length > 0);
  const strength = goals.json.find((goal) => goal.key === 'strength');
  assert.ok(strength?.tag, 'a célnak van rövid címkéje a kártyához');

  const bad = await request('PUT', '/api/user', {
    cookie: athlete.cookie,
    body: { goal: 'nincs-ilyen' },
  });
  assert.equal(bad.status, 400);

  const ok = await request('PUT', '/api/user', {
    cookie: athlete.cookie,
    body: { goal: 'strength' },
  });
  assert.equal(ok.status, 200);
  assert.equal(ok.json.goal, 'strength');

  const invite = await request('POST', '/api/athletes', {
    cookie: coach.cookie,
    body: { username: 'sportolo' },
  });
  assert.equal(invite.status, 201);
  // A FÜGGŐ meghívó nem adja ki a célt: az a sportoló fiók-beállítása, és a
  // beleegyezésig nincs mit keresnie az edző oldalán.
  assert.equal(invite.json.goal, undefined, 'a meghívó válasza nem tartalmaz célt');

  // Elfogadás után az edző a sportoló CÍMKÉJÉT látja, nem a nyers kulcsot
  await request('POST', `/api/coach/invites/${invite.json.linkId}/accept`, {
    cookie: athlete.cookie,
  });
  const card = (await request('GET', '/api/athletes', { cookie: coach.cookie })).json.athletes[0];
  assert.equal(card.goal, strength.tag);
  assert.notEqual(card.goal, 'strength', 'a kártyán a címke áll, nem a kulcs');

  const cleared = await request('PUT', '/api/user', { cookie: athlete.cookie, body: { goal: '' } });
  assert.equal(cleared.json.goal, null, 'a cél törölhető');
});

/* ======================================================================
   7. Üzenet-korlát
   ----------------------------------------------------------------------
   A LEGVÉGÉN áll, saját szereplőkkel: húsz üzenet elküldése szükségképpen
   szétzilálná a fenti tesztek gondosan felépített szál-állapotát (olvasatlan
   számok, idézett utolsó üzenet, értesítések).
   ====================================================================== */

test('az üzenet-özön 429-et kap, Retry-After fejléccel — fiókonként', async () => {
  const spammer = { cookie: await register('spammer', 'Türelmetlen Tamás') };
  const target = { cookie: await register('cimzett', 'Címzett Cili') };

  const invite = await request('POST', '/api/athletes', {
    cookie: spammer.cookie,
    body: { username: 'cimzett' },
  });
  assert.equal(invite.status, 201);
  const spamLink = invite.json.linkId;
  await request('POST', `/api/coach/invites/${spamLink}/accept`, { cookie: target.cookie });

  /* A korlát percenként 20 üzenet fiókonként. Szigorúbb, mint az általános
     írás-korlát, mert a szemetet itt egy MÁSIK ember nézi végig. */
  let limited = null;
  let sent = 0;
  for (let i = 0; i < 30 && !limited; i += 1) {
    const res = await request('POST', `/api/messages/${spamLink}`, {
      cookie: spammer.cookie,
      body: { text: `Sorozat ${i}` },
    });
    if (res.status === 429) limited = res;
    else sent += 1;
  }

  assert.ok(limited, 'a 30 üzenet valahol elakad');
  assert.equal(sent, 20, 'pontosan a limitig enged át');
  assert.match(limited.json.error, /gyorsan/, 'a hibaüzenet megmondja, mi a baj');
  assert.ok(Number(limited.retryAfter) > 0, `Retry-After fejléc: ${limited.retryAfter}`);

  // A MÁSIK fél korlátja ettől érintetlen: a számláló fiókonként vezet
  const other = await request('POST', `/api/messages/${spamLink}`, {
    cookie: target.cookie,
    body: { text: 'Én még írhatok.' },
  });
  assert.equal(other.status, 201, 'a címzett nem issza meg a spammer levét');

  // Az olvasás viszont nem korlátozott — a torlódást az írás okozza
  const read = await request('GET', `/api/messages/${spamLink}`, { cookie: spammer.cookie });
  assert.equal(read.status, 200, 'a szálát továbbra is elolvashatja');
  assert.equal(read.json.messages.length, 21);
});

/* ======================================================================
   8. Terv-kiosztás
   ----------------------------------------------------------------------
   A hangsúly itt is a HOZZÁFÉRÉSEN van: az edző a saját tervei közül ajánl,
   a sportoló fiókjába pedig csak az ELFOGADÁSSAL kerül be bármi — és akkor
   is a meglévő tervei MELLÉ, sosem helyettük.
   ====================================================================== */

test('a kiosztás mindkét irányban jogosultságot kér', async () => {
  const trainer = { cookie: await register('terv-edzo', 'Terv Tibor') };
  const client = { cookie: await register('terv-sportolo', 'Terv Tímea') };
  const stranger = { cookie: await register('terv-idegen', 'Kotnyeles Kata') };

  const invite = await request('POST', '/api/athletes', {
    cookie: trainer.cookie,
    body: { username: 'terv-sportolo' },
  });
  const link = invite.json.linkId;

  const own = await request('POST', '/api/plans', {
    cookie: trainer.cookie,
    body: { name: 'Erő alapozó', exercises: [gyakorlat('Guggolás', 100)], days: [0, 3] },
  });
  assert.equal(own.status, 201);

  // FÜGGŐ kapcsolatba még nem lehet kiosztani
  const early = await request('POST', `/api/athletes/${link}/plan`, {
    cookie: trainer.cookie,
    body: { planId: own.json.id },
  });
  assert.equal(early.status, 404, 'elfogadás előtt nincs mibe kiosztani');

  await request('POST', `/api/coach/invites/${link}/accept`, { cookie: client.cookie });

  // Idegen nem oszthat ki ebbe a kapcsolatba
  const outsiderTry = await request('POST', `/api/athletes/${link}/plan`, {
    cookie: stranger.cookie,
    body: { planId: own.json.id },
  });
  assert.equal(outsiderTry.status, 404);

  // A SPORTOLÓ sem oszthat ki az edzőjének: a kiosztás egyirányú
  const backwards = await request('POST', `/api/athletes/${link}/plan`, {
    cookie: client.cookie,
    body: { planId: own.json.id },
  });
  assert.equal(backwards.status, 404, 'a kapcsolat sportoló-oldala nem oszthat ki');

  // Más tervére sem lehet hivatkozni az azonosítójával
  const clientPlan = await request('POST', '/api/plans', {
    cookie: client.cookie,
    body: { name: 'A sajátom', exercises: [gyakorlat('Fekvenyomás', 80)], days: [1] },
  });
  const foreign = await request('POST', `/api/athletes/${link}/plan`, {
    cookie: trainer.cookie,
    body: { planId: clientPlan.json.id },
  });
  assert.equal(foreign.status, 404, 'csak a SAJÁT tervét oszthatja ki');

  const noPlan = await request('POST', `/api/athletes/${link}/plan`, {
    cookie: trainer.cookie,
    body: {},
  });
  assert.equal(noPlan.status, 400);

  /* A tényleges kiosztás. A sportoló tervei EKKOR MÉG változatlanok — az
     ajánlat nem írás a fiókjába. */
  const assigned = await request('POST', `/api/athletes/${link}/plan`, {
    cookie: trainer.cookie,
    body: { planId: own.json.id, note: 'Jövő héttől ezzel kezdjük.' },
  });
  assert.equal(assigned.status, 201);
  assert.equal(assigned.json.name, 'Erő alapozó');

  const beforeAccept = await request('GET', '/api/plans', { cookie: client.cookie });
  assert.deepEqual(
    beforeAccept.json.map((p) => p.name),
    ['A sajátom'],
    'elfogadás előtt semmi nem került a terveihez',
  );

  // Az ajánlat a sportoló Edző oldalán jelenik meg, a tartalmával együtt
  const offers = (await request('GET', '/api/coach', { cookie: client.cookie })).json.planOffers;
  assert.equal(offers.length, 1);
  assert.equal(offers[0].from, 'Terv Tibor');
  assert.equal(offers[0].note, 'Jövő héttől ezzel kezdjük.');
  assert.deepEqual(offers[0].days, [0, 3]);
  assert.equal(offers[0].week.length, 7, 'látja, MIT fogad el — a teljes hetet');
  assert.equal(offers[0].week[0].exercises.length, 1);
  assert.deepEqual(offers[0].week[3], { type: 'same', of: 0 });

  // Idegen nem fogadhatja el a más nevére szóló ajánlatot
  const steal = await request('POST', `/api/plan-offers/${offers[0].id}/accept`, {
    cookie: stranger.cookie,
  });
  assert.equal(steal.status, 404);

  /* Elfogadás: a terv MÁSOLATKÉNT kerül be, a sajátja mellé. */
  const accept = await request('POST', `/api/plan-offers/${offers[0].id}/accept`, {
    cookie: client.cookie,
  });
  assert.equal(accept.status, 201);
  assert.equal(accept.json.name, 'Erő alapozó');

  const afterAccept = await request('GET', '/api/plans', { cookie: client.cookie });
  assert.deepEqual(
    afterAccept.json.map((p) => p.name).sort(),
    ['A sajátom', 'Erő alapozó'],
    'a saját terve megmaradt — ez hozzáadás, nem felülírás',
  );
  /* Az elfogadott edzői terv lesz az AKTÍV: a terv-követés ehhez mér, és csak
     az aktív terv töltődik az Edzés oldalra. Inaktívan a sportoló a régi
     tervét edzené, az edző pedig 0%-os követést látna. */
  assert.deepEqual(
    afterAccept.json.filter((p) => p.active).map((p) => p.name),
    ['Erő alapozó'],
    'az elfogadott edzői terv az aktív',
  );

  // A kétszeri elfogadás nem duplázza a tervet
  const again = await request('POST', `/api/plan-offers/${offers[0].id}/accept`, {
    cookie: client.cookie,
  });
  assert.equal(again.status, 404, 'a lezárt ajánlat nem fogadható el újra');
  const stable = await request('GET', '/api/plans', { cookie: client.cookie });
  assert.equal(stable.json.length, 2);

  // A sportolói panel előzménye: az elfogadott ajánlat, lezárt állapotban
  const history = (await request('GET', '/api/coach', { cookie: client.cookie })).json.planHistory;
  assert.deepEqual(
    history.map((offer) => [offer.name, offer.status]),
    [['Erő alapozó', 'accepted']],
  );

  // Az edző értesítést kap a válaszról
  const notifs = (await request('GET', '/api/notifications', { cookie: trainer.cookie })).json;
  assert.ok(
    notifs.some(
      (n) => n.cat === 'plan' && n.text === 'Terv Tímea elfogadta a „Erő alapozó” tervet',
    ),
    `az elfogadás értesítés: ${JSON.stringify(notifs.map((n) => n.text))}`,
  );
});

test('az elutasított terv nem kerül be, és nem lóg ott tovább', async () => {
  const trainer = { cookie: await register('terv-edzo2', 'Másik Márton') };
  const client = { cookie: await register('terv-sportolo2', 'Nemet Nóra') };

  const invite = await request('POST', '/api/athletes', {
    cookie: trainer.cookie,
    body: { username: 'terv-sportolo2' },
  });
  const link = invite.json.linkId;
  await request('POST', `/api/coach/invites/${link}/accept`, { cookie: client.cookie });

  const own = await request('POST', '/api/plans', {
    cookie: trainer.cookie,
    body: { name: 'Nem kell', exercises: [gyakorlat('Felhúzás', 60)], days: [] },
  });
  await request('POST', `/api/athletes/${link}/plan`, {
    cookie: trainer.cookie,
    body: { planId: own.json.id },
  });

  const offers = (await request('GET', '/api/coach', { cookie: client.cookie })).json.planOffers;
  assert.equal(offers.length, 1);

  // A sportoló értesítése is megjelenik, amíg függő
  const pending = (await request('GET', '/api/notifications', { cookie: client.cookie })).json;
  assert.ok(pending.some((n) => n.text === 'Másik Márton kiosztotta a „Nem kell” tervet'));

  const decline = await request('DELETE', `/api/plan-offers/${offers[0].id}`, {
    cookie: client.cookie,
  });
  assert.equal(decline.status, 204);

  const after = await request('GET', '/api/coach', { cookie: client.cookie });
  assert.deepEqual(after.json.planOffers, [], 'az elutasított ajánlat lekerül');
  // …de az előzményben ott marad, a válasszal együtt
  assert.equal(after.json.planHistory.length, 1);
  assert.equal(after.json.planHistory[0].name, 'Nem kell');
  assert.equal(after.json.planHistory[0].status, 'declined');
  assert.ok(after.json.planHistory[0].respondedAt, 'a válasz időpontja is látszik');

  const plans = await request('GET', '/api/plans', { cookie: client.cookie });
  assert.deepEqual(plans.json, [], 'és semmi nem került a tervei közé');

  // Az edző viszont MEGTUDJA, hogy nemet mondtak — a hallgatás rosszabb lenne
  const notifs = (await request('GET', '/api/notifications', { cookie: trainer.cookie })).json;
  assert.ok(
    notifs.some((n) => n.text === 'Nemet Nóra elutasította a „Nem kell” tervet'),
    `az elutasítás is esemény: ${JSON.stringify(notifs.map((n) => n.text))}`,
  );
});

test('a kapcsolat bontásával a függő terv-ajánlat is eltűnik', async () => {
  const trainer = { cookie: await register('terv-edzo3', 'Rövid Robi') };
  const client = { cookie: await register('terv-sportolo3', 'Váló Vera') };

  const invite = await request('POST', '/api/athletes', {
    cookie: trainer.cookie,
    body: { username: 'terv-sportolo3' },
  });
  const link = invite.json.linkId;
  await request('POST', `/api/coach/invites/${link}/accept`, { cookie: client.cookie });

  const own = await request('POST', '/api/plans', {
    cookie: trainer.cookie,
    body: { name: 'Elmarad', exercises: [gyakorlat('Evezés', 50)], days: [] },
  });
  await request('POST', `/api/athletes/${link}/plan`, {
    cookie: trainer.cookie,
    body: { planId: own.json.id },
  });

  await request('DELETE', '/api/coach', { cookie: client.cookie });

  const after = await request('GET', '/api/coach', { cookie: client.cookie });
  assert.deepEqual(after.json.planOffers, [], 'a bontott kapcsolat ajánlata nem marad ott');
});

/* ======================================================================
   Napi táplálkozási cél — az edző kitűz, és az ZÁROL
   ----------------------------------------------------------------------
   Korábban EGY fix érték szolgálta ki az összes fiókot. Most kettő lehet: az
   edző kitűzött célja és a sportoló sajátja. Az edzőé az erősebb: amíg a
   MOSTANI edző célja él, a sportoló nem módosíthatja. Leválás után a saját
   cél lép újra érvénybe.
   ====================================================================== */

/* A cél-tesztek szereplői: külön edző–sportoló pár, hogy a fenti blokkok
   kapcsolat-bontásai ne zavarjanak bele. */
let celLink = 0;
let celTrainer = null;
let celClient = null;

test('cél nélkül a közös alapérték szól, és látszik, hogy alapérték', async () => {
  const res = await goalOf(outsider.cookie);
  assert.equal(res.source, 'default', 'még senki nem állított be semmit');
  assert.equal(res.locked, false, 'alapértéket bárki módosíthat');
  assert.ok(res.calories > 0, 'a seed alapérték jön');
});

test('a saját cél felülírja az alapértéket — fiókonként külön', async () => {
  const trainer = { cookie: await register('cel-edzo', 'Cél Csaba') };
  const client = { cookie: await register('cel-sportolo', 'Cél Cecília') };

  const invite = await request('POST', '/api/athletes', {
    cookie: trainer.cookie,
    body: { username: 'cel-sportolo' },
  });
  assert.equal(invite.status, 201);
  await request('POST', `/api/coach/invites/${invite.json.linkId}/accept`, {
    cookie: client.cookie,
  });

  const res = await request('PUT', '/api/nutrition/goal', {
    cookie: client.cookie,
    body: { calories: 2400, protein: 150 },
  });
  assert.equal(res.status, 200);
  assert.equal(res.json.calories, 2400);
  assert.equal(res.json.source, 'own');

  // Az edző célja ettől nem változik — a cél nem közös többé.
  const edzoe = await goalOf(trainer.cookie);
  assert.equal(edzoe.source, 'default');

  // A napi összesítő ugyanezt a célt hozza (a felület ahhoz méri a bevitelt).
  const totals = await request('GET', '/api/nutrition', { cookie: client.cookie });
  assert.equal(totals.json.goal.calories, 2400);

  celLink = invite.json.linkId;
  celTrainer = trainer;
  celClient = client;
});

test('az edzői cél felülírja a sportoló sajátját, és látszik, KI tűzte ki', async () => {
  const kituzes = await request('PUT', `/api/athletes/${celLink}/nutrition-goal`, {
    cookie: celTrainer.cookie,
    body: { calories: 2900, protein: 170 },
  });
  assert.equal(kituzes.status, 200);

  const celja = await goalOf(celClient.cookie);
  assert.equal(celja.calories, 2900, 'az EDZŐ célja az érvényes');
  assert.equal(celja.source, 'coach');
  assert.equal(celja.setBy, 'Cél Csaba', 'és látszik, KI tűzte ki');
  assert.equal(celja.locked, true, 'zárolva a sportoló elől');

  // Az edző a sportoló-kártyáján is látja, hogy az ő célja él.
  const kartyak = await request('GET', '/api/athletes', { cookie: celTrainer.cookie });
  const kartya = kartyak.json.athletes.find((a) => a.name === 'Cél Cecília');
  assert.equal(kartya.nutritionGoal.source, 'coach');
});

test('az edzői célt a sportoló nem módosíthatja', async () => {
  const res = await request('PUT', '/api/nutrition/goal', {
    cookie: celClient.cookie,
    body: { calories: 2000, protein: 100 },
  });
  assert.equal(res.status, 403);
  assert.ok(res.json.error, 'beszédes hibaüzenet');

  const celja = await goalOf(celClient.cookie);
  assert.equal(celja.calories, 2900, 'a zárolt cél érintetlen');
});

test('csak az EDZŐ oldala tűzhet ki célt, és csak élő kapcsolatba', async () => {
  // A sportoló a saját linkjén nem edző.
  const sajatMaga = await request('PUT', `/api/athletes/${celLink}/nutrition-goal`, {
    cookie: celClient.cookie,
    body: { calories: 1000, protein: 50 },
  });
  assert.equal(sajatMaga.status, 404, 'nem 403 — a kapcsolat létezése sem derülhet ki');

  const kivulallo = await request('PUT', `/api/athletes/${celLink}/nutrition-goal`, {
    cookie: outsider.cookie,
    body: { calories: 1000, protein: 50 },
  });
  assert.equal(kivulallo.status, 404);

  // A cél érintetlen.
  const celja = await goalOf(celClient.cookie);
  assert.equal(celja.calories, 2900);
});

test('a cél validál: hiányzó mező, tartományon kívüli érték', async () => {
  const rossz = [
    [{ protein: 150 }, 'hiányzó kalória'],
    [{ calories: 2400 }, 'hiányzó fehérje'],
    [{ calories: 100, protein: 150 }, 'irreálisan alacsony kalória'],
    [{ calories: 2400, protein: 900 }, 'irreálisan magas fehérje'],
  ];
  for (const [body, eset] of rossz) {
    // Edző nélküli fiók: nála a saját cél szerkeszthető, tehát a validálás fut
    const res = await request('PUT', '/api/nutrition/goal', { cookie: outsider.cookie, body });
    assert.equal(res.status, 400, eset);
    assert.ok(res.json.error, `${eset}: beszédes hibaüzenet`);
  }
});

/* ======================================================================
   Edzői étrend — étkezések a napi cél mellé
   ----------------------------------------------------------------------
   Az edző étkezéseket állít össze (étel + gramm), a kcal-t és a makrókat a
   szerver számolja. A sportoló látja, és egy gombbal naplózza. A cél-blokk
   szereplőit (celTrainer, celClient, celLink) használjuk újra.
   ====================================================================== */

let reggeliId = 0;

test('az edző étkezést állít össze, a kcal-t és a fehérjét a szerver számolja', async () => {
  const res = await request('POST', `/api/athletes/${celLink}/meals`, {
    cookie: celTrainer.cookie,
    body: {
      name: 'Reggeli',
      items: [
        { name: 'Csirkemell (sült)', grams: 200 },
        { name: 'Csirkemell (nyers)', grams: 150 },
      ],
    },
  });
  assert.equal(res.status, 201, res.text);
  assert.equal(res.json.length, 1);
  const [meal] = res.json;
  // 165 kcal · 31 g / 100 g → 200 g: 330 kcal, 62 g
  assert.deepEqual(
    meal.items.map((item) => [item.name, item.grams, item.kcal, item.protein]),
    [
      ['Csirkemell (sült)', 200, 330, 62],
      ['Csirkemell (nyers)', 150, 165, 34.5],
    ],
  );
  assert.equal(meal.kcal, 495);
  assert.equal(meal.protein, 96.5);
  assert.equal(meal.setBy, 'Cél Csaba');
  reggeliId = meal.id;

  // A sportoló-kártya is hozza — a részletnézet ebből rajzol.
  const kartyak = await request('GET', '/api/athletes', { cookie: celTrainer.cookie });
  const kartya = kartyak.json.athletes.find((a) => a.name === 'Cél Cecília');
  assert.equal(kartya.meals.length, 1);
});

test('az edző SAJÁT étele is bekerülhet — a sportoló a másolatból kapja', async () => {
  const sajat = await request('POST', '/api/foods/custom', {
    cookie: celTrainer.cookie,
    body: { name: 'Edzői zabkása', protein: 10, carbs: 60, fat: 5 },
  });
  assert.equal(sajat.status, 201, sajat.text);

  const res = await request('POST', `/api/athletes/${celLink}/meals`, {
    cookie: celTrainer.cookie,
    body: { name: 'Uzsonna', items: [{ name: 'Edzői zabkása', grams: 100 }] },
  });
  assert.equal(res.status, 201, res.text);
  assert.deepEqual(
    res.json.map((meal) => meal.name),
    ['Reggeli', 'Uzsonna'],
    'a felvétel sorrendjében',
  );

  const sajatEtrend = await request('GET', '/api/nutrition/meals', { cookie: celClient.cookie });
  assert.equal(sajatEtrend.status, 200);
  assert.equal(sajatEtrend.json[1].items[0].name, 'Edzői zabkása');
  assert.equal(sajatEtrend.json[1].kcal, sajat.json.kcal);
});

test('az étkezés szerkeszthető és törölhető', async () => {
  const lista = await request('GET', '/api/nutrition/meals', { cookie: celClient.cookie });
  const uzsonna = lista.json.find((meal) => meal.name === 'Uzsonna');

  const szerk = await request('PUT', `/api/athletes/${celLink}/meals/${uzsonna.id}`, {
    cookie: celTrainer.cookie,
    body: { name: 'Vacsora', items: [{ name: 'Csirkemell (sült)', grams: 100 }] },
  });
  assert.equal(szerk.status, 200, szerk.text);
  const vacsora = szerk.json.find((meal) => meal.id === uzsonna.id);
  assert.equal(vacsora.name, 'Vacsora');
  assert.equal(vacsora.kcal, 165);

  const torles = await request('DELETE', `/api/athletes/${celLink}/meals/${uzsonna.id}`, {
    cookie: celTrainer.cookie,
  });
  assert.equal(torles.status, 200);
  assert.deepEqual(
    torles.json.map((meal) => meal.name),
    ['Reggeli'],
  );

  const ujra = await request('DELETE', `/api/athletes/${celLink}/meals/${uzsonna.id}`, {
    cookie: celTrainer.cookie,
  });
  assert.equal(ujra.status, 404, 'már nincs ilyen étkezés');
});

test('étkezést csak az EDZŐ oldala írhat, és csak élő kapcsolatba', async () => {
  const body = { name: 'Betolakodó', items: [{ name: 'Csirkemell (sült)', grams: 100 }] };
  const sajatMaga = await request('POST', `/api/athletes/${celLink}/meals`, {
    cookie: celClient.cookie,
    body,
  });
  assert.equal(sajatMaga.status, 404);
  const kivulallo = await request('POST', `/api/athletes/${celLink}/meals`, {
    cookie: outsider.cookie,
    body,
  });
  assert.equal(kivulallo.status, 404);
  const torles = await request('DELETE', `/api/athletes/${celLink}/meals/${reggeliId}`, {
    cookie: outsider.cookie,
  });
  assert.equal(torles.status, 404);

  const lista = await request('GET', '/api/nutrition/meals', { cookie: celClient.cookie });
  assert.deepEqual(
    lista.json.map((meal) => meal.name),
    ['Reggeli'],
    'az étrend érintetlen',
  );
});

test('az étkezés validál: név, tételek, ismeretlen étel, adag', async () => {
  const rossz = [
    [{ items: [{ name: 'Csirkemell (sült)', grams: 100 }] }, 'hiányzó név'],
    [{ name: 'Üres', items: [] }, 'tétel nélkül'],
    [{ name: 'X', items: [{ name: 'Nincs ilyen étel', grams: 100 }] }, 'ismeretlen étel'],
    [{ name: 'X', items: [{ name: 'Csirkemell (sült)', grams: 0 }] }, 'nulla adag'],
    [{ name: 'X', items: [{ name: 'Csirkemell (sült)', grams: 5000 }] }, 'túl nagy adag'],
  ];
  for (const [body, eset] of rossz) {
    const res = await request('POST', `/api/athletes/${celLink}/meals`, {
      cookie: celTrainer.cookie,
      body,
    });
    assert.equal(res.status, 400, eset);
    assert.ok(res.json.error, `${eset}: beszédes hibaüzenet`);
  }
});

test('a sportoló egy gombbal naplózza az étkezést — minden tétel a mai naplóba kerül', async () => {
  const elotte = await request('GET', '/api/nutrition', { cookie: celClient.cookie });

  const res = await request('POST', `/api/nutrition/meals/${reggeliId}/log`, {
    cookie: celClient.cookie,
  });
  assert.equal(res.status, 201, res.text);
  assert.deepEqual(
    res.json.entries.map((entry) => [entry.name, entry.grams, entry.kcal]),
    [
      ['Csirkemell (sült)', 200, 330],
      ['Csirkemell (nyers)', 150, 165],
    ],
  );
  assert.equal(res.json.totals.intake, elotte.json.intake + 495);

  const naplo = await request('GET', '/api/nutrition/log', { cookie: celClient.cookie });
  assert.equal(naplo.json.length, 2, 'a Mai napló is mutatja a tételeket');

  const reggeli = res.json.meals.find((meal) => meal.id === reggeliId);
  assert.equal(reggeli.eatenToday, true, 'a válasz a friss étrendet is hozza');
});

test('egy étkezés naponta csak EGYSZER naplózható — és az edző is látja, hogy megette', async () => {
  const ujra = await request('POST', `/api/nutrition/meals/${reggeliId}/log`, {
    cookie: celClient.cookie,
  });
  assert.equal(ujra.status, 409);
  assert.ok(ujra.json.error, 'beszédes hibaüzenet');

  const naplo = await request('GET', '/api/nutrition/log', { cookie: celClient.cookie });
  assert.equal(naplo.json.length, 2, 'a második koppintás nem írt a naplóba');

  const etrend = await request('GET', '/api/nutrition/meals', { cookie: celClient.cookie });
  assert.equal(etrend.json.find((meal) => meal.id === reggeliId).eatenToday, true);

  const kartyak = await request('GET', '/api/athletes', { cookie: celTrainer.cookie });
  const kartya = kartyak.json.athletes.find((a) => a.name === 'Cél Cecília');
  assert.equal(kartya.meals.find((meal) => meal.id === reggeliId).eatenToday, true);
});

test('más étrendjének étkezése nem naplózható', async () => {
  const res = await request('POST', `/api/nutrition/meals/${reggeliId}/log`, {
    cookie: outsider.cookie,
  });
  assert.equal(res.status, 404);
});

test('az edző kitűzi a napi víz-célt — a vízmérő ezt mutatja, a sportoló nem írja felül', async () => {
  const elotte = await request('GET', '/api/water', { cookie: celClient.cookie });
  assert.equal(elotte.json.targetSource, 'auto', 'edzői cél nélkül a testsúlyból számol');

  const kituzes = await request('PUT', `/api/athletes/${celLink}/water-goal`, {
    cookie: celTrainer.cookie,
    body: { liters: 3.5 },
  });
  assert.equal(kituzes.status, 200, kituzes.text);
  assert.equal(kituzes.json.waterMl, 3500);

  const viz = await request('GET', '/api/water', { cookie: celClient.cookie });
  assert.equal(viz.json.targetMl, 3500);
  assert.equal(viz.json.targetSource, 'coach');

  // Az edző a kártyán látja
  const kartyak = await request('GET', '/api/athletes', { cookie: celTrainer.cookie });
  const kartya = kartyak.json.athletes.find((a) => a.name === 'Cél Cecília');
  assert.equal(kartya.nutritionGoal.waterMl, 3500);
});

test('a víz-célt csak az edző írhatja, validál, és visszaállítható automatikusra', async () => {
  const sajatMaga = await request('PUT', `/api/athletes/${celLink}/water-goal`, {
    cookie: celClient.cookie,
    body: { liters: 1 },
  });
  assert.equal(sajatMaga.status, 404);
  const kivulallo = await request('PUT', `/api/athletes/${celLink}/water-goal`, {
    cookie: outsider.cookie,
    body: { liters: 1 },
  });
  assert.equal(kivulallo.status, 404);

  for (const liters of [0, 0.2, 25, 'sok', null]) {
    const res = await request('PUT', `/api/athletes/${celLink}/water-goal`, {
      cookie: celTrainer.cookie,
      body: { liters },
    });
    assert.equal(res.status, 400, `érvénytelen: ${liters}`);
    // A határ tizedes vesszővel, mint a felület többi száma
    assert.match(res.json.error, /0,5 és 10 liter/, res.json.error);
  }

  const torles = await request('DELETE', `/api/athletes/${celLink}/water-goal`, {
    cookie: celTrainer.cookie,
  });
  assert.equal(torles.status, 200);
  assert.equal(torles.json.waterMl, null);
  const viz = await request('GET', '/api/water', { cookie: celClient.cookie });
  assert.equal(viz.json.targetSource, 'auto');

  // A leválás-teszthez újra kitűzzük
  await request('PUT', `/api/athletes/${celLink}/water-goal`, {
    cookie: celTrainer.cookie,
    body: { liters: 3.5 },
  });
});

test('leválás után a régi edző célja már nem zárol — a saját cél szól', async () => {
  // A blokk ELEJÉN beállított saját cél (2400) végig megmaradt
  const levalas = await request('DELETE', '/api/coach', { cookie: celClient.cookie });
  assert.ok(levalas.status < 300, levalas.text);

  const celja = await goalOf(celClient.cookie);
  assert.equal(celja.source, 'own');
  assert.equal(celja.calories, 2400);
  assert.equal(celja.locked, false);
  assert.equal(celja.waterMl, null, 'a régi edző víz-célja sem él tovább');

  const sajat = await request('PUT', '/api/nutrition/goal', {
    cookie: celClient.cookie,
    body: { calories: 2600, protein: 160 },
  });
  assert.equal(sajat.status, 200, 'edző nélkül újra szerkeszthető');
});

/* ======================================================================
   Edzés utáni visszajelzés
   ----------------------------------------------------------------------
   STRUKTURÁLT mező a workouts soron, nem üzenet — így a nehézség és a
   közérzet szám marad, tehát később elemezhető. A kockázat itt is a
   kereszt-fiók írás: a visszajelzés a SAJÁT edzésre szól, idegenére nem.
   ====================================================================== */

let fbLink = 0;
let fbTrainer = null;
let fbClient = null;
let fbWorkoutId = 0;

test('a sportoló visszajelzést küld a saját edzéséről, és az edzője LÁTJA', async () => {
  fbTrainer = { cookie: await register('vj-edzo', 'Vissza Viktor') };
  fbClient = { cookie: await register('vj-sportolo', 'Vissza Vera') };
  const invite = await request('POST', '/api/athletes', {
    cookie: fbTrainer.cookie,
    body: { username: 'vj-sportolo' },
  });
  fbLink = invite.json.linkId;
  await request('POST', `/api/coach/invites/${fbLink}/accept`, { cookie: fbClient.cookie });

  const edzes = await request('POST', '/api/workouts', {
    cookie: fbClient.cookie,
    body: { name: 'Lábnap', exercises: [gyakorlat('Guggolás', 100)] },
  });
  assert.equal(edzes.status, 201);
  fbWorkoutId = edzes.json.id;
  assert.equal(edzes.json.feedback, null, 'friss edzésen még nincs visszajelzés');

  const kuldes = await request('PUT', `/api/workouts/${fbWorkoutId}/feedback`, {
    cookie: fbClient.cookie,
    body: { difficulty: 4, mood: 2, note: 'Nehéz volt, de kibírtam.' },
  });
  assert.equal(kuldes.status, 200);
  assert.equal(kuldes.json.feedback.difficulty, 4);
  assert.equal(kuldes.json.feedback.mood, 2);
  assert.ok(kuldes.json.feedback.at, 'a küldés ideje is rögzül');

  const kartyak = await request('GET', '/api/athletes', { cookie: fbTrainer.cookie });
  const kartya = kartyak.json.athletes.find((a) => a.name === 'Vissza Vera');
  assert.equal(kartya.lastFeedback.difficulty, 4, 'az edzői kártyán ott a visszajelzés');
  assert.equal(kartya.lastFeedback.note, 'Nehéz volt, de kibírtam.');
  assert.equal(kartya.lastFeedback.workout, 'Lábnap', 'és az is, MELYIK edzésről szól');
});

test('a visszajelzés megjelenik az edző értesítés-panelján', async () => {
  const ertesitesek = await request('GET', '/api/notifications', { cookie: fbTrainer.cookie });
  const sor = ertesitesek.json.find((n) => n.cat === 'feedback');
  assert.ok(sor, 'a származtatott panel új forrásból is épít');
  assert.match(sor.text, /Vissza Vera visszajelzést küldött/);
  assert.match(sor.text, /Lábnap/);
  assert.ok(sor.at, 'valódi időbélyeggel — enélkül nem kerülhetne a panelre');
});

test('a visszajelzés ideje ISO-alakú, és a „mind olvasott" után is újnak számít', async () => {
  /* A feedback_at SQLite-alakú („ÉÉÉÉ-HH-NN ÓÓ:PP:MM", UTC, Z nélkül); a többi
     értesítés ISO. A kliens szövegesen hasonlít (notif.at > seenAt): a szóközös
     alak aznap mindig a „T"-s mögé rendeződött, így nem kapott jelvényt. */
  const iso = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
  const seenAt = new Date(Date.now() - 2000).toISOString();
  const kuldes = await request('PUT', `/api/workouts/${fbWorkoutId}/feedback`, {
    cookie: fbClient.cookie,
    body: { difficulty: 4, mood: 2, note: 'Nehéz volt, de kibírtam.' },
  });
  assert.match(kuldes.json.feedback.at, iso, 'az edzés visszajelzése');

  const ertesitesek = await request('GET', '/api/notifications', { cookie: fbTrainer.cookie });
  const sor = ertesitesek.json.find((n) => n.cat === 'feedback');
  assert.match(sor.at, iso, 'az értesítés');
  assert.ok(sor.at > seenAt, `${sor.at} > ${seenAt}: a jelvény megjelenik`);
});

test('IDEGEN edzésre nem lehet visszajelzést küldeni', async () => {
  /* Az edző OLVASNI lát a sportolójánál — írni a naplójába nem. A user_id
     feltétel miatt nem talál sort: 404, nem 403. */
  const edzoe = await request('PUT', `/api/workouts/${fbWorkoutId}/feedback`, {
    cookie: fbTrainer.cookie,
    body: { difficulty: 1, mood: 1, note: 'nem az enyém' },
  });
  assert.equal(edzoe.status, 404);

  const kivulallo = await request('PUT', `/api/workouts/${fbWorkoutId}/feedback`, {
    cookie: outsider.cookie,
    body: { difficulty: 1, mood: 1 },
  });
  assert.equal(kivulallo.status, 404);
});

test('az újraküldés FELÜLÍR, és a HIÁNYZÓ mező null marad — nem nulla', async () => {
  const res = await request('PUT', `/api/workouts/${fbWorkoutId}/feedback`, {
    cookie: fbClient.cookie,
    body: { mood: 5 },
  });
  assert.equal(res.status, 200);
  assert.equal(res.json.feedback.mood, 5);
  assert.equal(res.json.feedback.difficulty, null, 'a meg nem adott nehézség null');
  assert.equal(res.json.feedback.note, null, 'az üres szöveg nem üres string, hanem null');
});

test('a visszajelzéses edzés javításának válaszában a feedback megmarad', async () => {
  const res = await request('PUT', `/api/workouts/${fbWorkoutId}`, {
    cookie: fbClient.cookie,
    body: { name: 'Lábnap (javítva)', exercises: [gyakorlat('Guggolás', 105)] },
  });
  assert.equal(res.status, 200);
  assert.equal(res.json.name, 'Lábnap (javítva)');
  assert.equal(res.json.feedback?.mood, 5, 'a javítás nem „felejti el" a visszajelzést');
});

test('a visszajelzés validál: tartományon kívüli érték, túl hosszú megjegyzés', async () => {
  const rossz = [
    [{ difficulty: 0 }, 'nehézség a tartomány alatt'],
    [{ mood: 6 }, 'közérzet a tartomány felett'],
    [{ note: 'x'.repeat(501) }, 'túl hosszú megjegyzés'],
  ];
  for (const [body, eset] of rossz) {
    const res = await request('PUT', `/api/workouts/${fbWorkoutId}/feedback`, {
      cookie: fbClient.cookie,
      body,
    });
    assert.equal(res.status, 400, eset);
    assert.ok(res.json.error, `${eset}: beszédes hibaüzenet`);
  }
});

/* ======================================================================
   Megjegyzések egy gyakorlathoz
   ----------------------------------------------------------------------
   Nem üzenetek: a beszélgetés a messages táblában él, ez egy konkrét
   gyakorlathoz tapad. A címzés a ház szabályát követi — a saját
   megjegyzéseidet id nélkül éred el, a sportolódéit a KAPCSOLAT
   azonosítójával, tehát a belső user-id nem kerül ki az edzőhöz.
   ====================================================================== */

let mgLink = 0;
let mgTrainer = null;
let mgClient = null;
let mgWorkoutId = 0;

test('a sportoló megjegyzést fűz a saját gyakorlatához, és az edzője LÁTJA', async () => {
  mgTrainer = { cookie: await register('mg-edzo', 'Megj Miklós') };
  mgClient = { cookie: await register('mg-sportolo', 'Megj Mária') };
  const invite = await request('POST', '/api/athletes', {
    cookie: mgTrainer.cookie,
    body: { username: 'mg-sportolo' },
  });
  mgLink = invite.json.linkId;
  await request('POST', `/api/coach/invites/${mgLink}/accept`, { cookie: mgClient.cookie });

  const edzes = await request('POST', '/api/workouts', {
    cookie: mgClient.cookie,
    body: { name: 'Felsőtest', exercises: [gyakorlat('Fekvenyomás', 60)] },
  });
  mgWorkoutId = edzes.json.id;

  const created = await request('POST', '/api/comments', {
    cookie: mgClient.cookie,
    body: { targetId: `${mgWorkoutId}:0`, text: 'Fájt a vállam a 3. szettnél.' },
  });
  assert.equal(created.status, 201);
  assert.equal(created.json.authorName, 'Megj Mária', 'a szerző a bejelentkezett fiók');
  assert.ok(created.json.at, 'ISO időbélyeggel — a relatív időt a kliens képzi');

  const edzoiNezet = await coachNotesOf(mgTrainer.cookie);
  assert.equal(edzoiNezet.length, 1);
  assert.equal(edzoiNezet[0].text, 'Fájt a vállam a 3. szettnél.');
});

test('az edzői megjegyzés UGYANABBA a szálba kerül, más szerzővel', async () => {
  const created = await request('POST', `/api/athletes/${mgLink}/comments`, {
    cookie: mgTrainer.cookie,
    body: { targetId: `${mgWorkoutId}:0`, text: 'Vidd lejjebb a könyököd.' },
  });
  assert.equal(created.status, 201);

  const szal = await threadOf(mgClient.cookie);
  assert.equal(szal.length, 2, 'egy szál, két szerző');
  assert.deepEqual(
    szal.map((c) => c.authorName),
    ['Megj Mária', 'Megj Miklós'],
    'időrendben, a legrégebbi elöl',
  );
});

test('az edzői kártya FELOLDOTT gyakorlatnevet ad — és nem szivárogtat user-id-t', async () => {
  const kartyak = await request('GET', '/api/athletes', { cookie: mgTrainer.cookie });
  const kartya = kartyak.json.athletes.find((a) => a.name === 'Megj Mária');
  assert.equal(kartya.userId, undefined, 'a belső azonosító nem kerül ki');
  assert.equal(kartya.exerciseNotes.length, 2);
  assert.equal(
    kartya.exerciseNotes[0].exercise,
    'Fekvenyomás',
    'a nyers "edzésId:index" célból az edző semmit nem tudna kiolvasni',
  );
  assert.equal(kartya.exerciseNotes[0].workout, 'Felsőtest');
  assert.ok(
    kartya.exerciseNotes.every((note) => !('authorId' in note)),
    'a szerző belső azonosítója sem kerül ki',
  );
  assert.ok(
    kartya.exerciseNotes.every((note) => typeof note.mine === 'boolean'),
    'helyette a néző szemszögéből: „én írtam-e"',
  );
  // A legfrissebb elöl: az edzőé (az övé), utána a sportolóé (nem az övé)
  assert.deepEqual(
    kartya.exerciseNotes.map((note) => note.mine),
    [true, false],
    'az edző a SAJÁT megjegyzését „Te"-ként látja',
  );
});

test('a csoportosított lekérés egy körből megadja, hol VAN megjegyzés', async () => {
  const res = await request('GET', '/api/comments/by-target', { cookie: mgClient.cookie });
  assert.equal(res.status, 200);
  assert.equal(res.json[`${mgWorkoutId}:0`].length, 2);
});

test('a KÍVÜLÁLLÓ és a sportoló sem írhat a kapcsolat edzői oldalán', async () => {
  // A sportoló a SAJÁT linkjén nem edző.
  const sajat = await request('POST', `/api/athletes/${mgLink}/comments`, {
    cookie: mgClient.cookie,
    body: { targetId: `${mgWorkoutId}:0`, text: 'x' },
  });
  assert.equal(sajat.status, 404, 'nem 403 — a kapcsolat létezése sem derülhet ki');

  assert.equal(await coachNotesOf(outsider.cookie), null, 'a kívülálló nem látja a sportolót');

  const szal = await threadOf(mgClient.cookie);
  assert.equal(szal.length, 2, 'nem került be semmi');
});

test('megjegyzést CSAK a szerzője törölhet', async () => {
  const szal = await threadOf(mgClient.cookie);
  const edzoie = szal.find((c) => c.authorName === 'Megj Miklós');

  // A sportoló a SAJÁT adatán van, mégsem törölheti az edző megjegyzését.
  const sportoloTorol = await request('DELETE', `/api/comments/${edzoie.id}`, {
    cookie: mgClient.cookie,
  });
  assert.equal(sportoloTorol.status, 404, 'nem a szerzője — nem talál sort');

  const sajatja = szal.find((c) => c.authorName === 'Megj Mária');
  const torles = await request('DELETE', `/api/comments/${sajatja.id}`, {
    cookie: mgClient.cookie,
  });
  assert.equal(torles.status, 204);

  const utana = await threadOf(mgClient.cookie);
  assert.equal(utana.length, 1);
});

test('a megjegyzés validál: üres és túl hosszú szöveg', async () => {
  for (const [body, eset] of [
    [{ text: '   ' }, 'csak szóköz'],
    [{ text: 'x'.repeat(1001) }, 'túl hosszú'],
  ]) {
    const res = await request('POST', '/api/comments', {
      cookie: mgClient.cookie,
      body: { targetId: `${mgWorkoutId}:0`, ...body },
    });
    assert.equal(res.status, 400, eset);
    assert.ok(res.json.error, `${eset}: beszédes hibaüzenet`);
  }
});

test('a kapcsolat bontása után a volt edző nem éri el a megjegyzéseket', async () => {
  const sajat = await request('POST', '/api/comments', {
    cookie: mgClient.cookie,
    body: { targetId: `${mgWorkoutId}:0`, text: 'Saját jegyzet a bontás előtt' },
  });
  assert.equal(sajat.status, 201);

  await request('DELETE', `/api/athletes/${mgLink}`, { cookie: mgTrainer.cookie });
  assert.equal(await coachNotesOf(mgTrainer.cookie), null, 'a volt sportoló kikerült a listáról');

  // A sportoló SAJÁT megjegyzése marad; a volt edzőé a bontással ment
  // (különben a következő edző látná, és a sportoló nem tudná törölni).
  const szal = await threadOf(mgClient.cookie);
  assert.deepEqual(
    szal.map((c) => c.authorName),
    ['Megj Mária'],
  );
});

/* ======================================================================
   Kapcsolat- és ajánlat-azonosítók: 400 a nem szám id-re, 404 a nem létező
   vagy nem saját kapcsolatra — minden végponton ugyanígy (server/http/
   access.js → linkFor, parseIdParam).
   ====================================================================== */

test('a kapcsolat-végpontok egységesen: 400 a nem szám id-re, 404 a nem létezőre', async () => {
  const cookie = await register('id-param', 'Azonosító Anna');
  const endpoints = [
    ['DELETE', '/api/athletes/:id'],
    ['POST', '/api/coach/invites/:id/accept'],
    ['DELETE', '/api/coach/invites/:id'],
    ['GET', '/api/messages/:id'],
    ['POST', '/api/messages/:id', { text: 'szia' }],
    ['POST', '/api/messages/:id/read'],
    ['POST', '/api/athletes/:id/plan', { planId: 1 }],
    ['POST', '/api/athletes/:id/comments', { text: 'jó', target: '1:0' }],
    ['PUT', '/api/athletes/:id/water-goal', { liters: 3 }],
    ['DELETE', '/api/athletes/:id/water-goal'],
    ['PUT', '/api/athletes/:id/nutrition-goal', { kcal: 2000 }],
    ['POST', '/api/athletes/:id/meals', { name: 'Ebéd', items: [] }],
    ['POST', '/api/plan-offers/:id/accept'],
    ['DELETE', '/api/plan-offers/:id'],
  ];
  for (const [method, pattern, body] of endpoints) {
    const bad = await request(method, pattern.replace(':id', 'abc'), { cookie, body });
    assert.equal(bad.status, 400, `${method} ${pattern} — nem szám id`);
    const missing = await request(method, pattern.replace(':id', '987654'), { cookie, body });
    assert.equal(missing.status, 404, `${method} ${pattern} — nem létező id`);
  }
});
