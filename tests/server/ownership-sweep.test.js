/**
 * Podium — jogosultság minden végponton
 * --------------------------------------------------------------------------
 * Söprő-teszt: az útvonalak listáját a server/ forrásából olvassa ki, tehát
 * egy új, azonosítót kapó végpont nem maradhat ki belőle észrevétlenül.
 *   - azonosítós útvonal más fiók azonosítójával: 403/404, és az adat ép;
 *   - süti nélkül minden /api/ útvonal 401 (a belépés négy végpontja kivétel);
 *   - a törzsben érkező idegen azonosító nem köt idegen sorhoz.
 * A törzsek ÉRVÉNYESEK: egy 400-as válasz azt jelentené, hogy a beviteli
 * ellenőrzés takarja el a jogosultságit — ezért az is bukás.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { cookieFrom, startServer } from './test-harness.js';

const { request } = await startServer({
  label: 'ownership',
  extraEnv: { PODIUM_TRUST_PROXY: '1' },
});

/* ---- Az útvonalak a forrásból ---- */

const serverDir = path.join(import.meta.dirname, '..', '..', 'server');
const sources = [
  path.join(serverDir, 'server.js'),
  ...readdirSync(path.join(serverDir, 'routes')).map((file) =>
    path.join(serverDir, 'routes', file),
  ),
].map((file) => readFileSync(file, 'utf8'));
const ROUTES = sources.flatMap((source) =>
  [...source.matchAll(/\bapp\.(get|post|put|patch|delete)\(\s*'(\/api\/[^']+)'/g)].map(
    ([, method, route]) => `${method.toUpperCase()} ${route}`,
  ),
);
const REFERENCE = [...sources[0].matchAll(/^ {2}'(\/api\/[^']+)':/gm)].map(([, r]) => `GET ${r}`);

/* ---- Szereplők ---- */

let ip = 0;
async function register(username) {
  ip += 1;
  const res = await request('POST', '/api/auth/register', {
    body: { username, displayName: username, password: 'jelszo123' },
    headers: { 'X-Forwarded-For': `10.0.0.${ip}` },
  });
  assert.equal(res.status, 201, `${username} regisztrációja`);
  const cookie = cookieFrom(res);
  return {
    username,
    async call(method, url, body) {
      return request(method, url, { cookie, body });
    },
    async ok(method, url, body) {
      const r = await request(method, url, { cookie, body });
      assert.ok(
        r.status < 300,
        `${username}: ${method} ${url} → ${r.status} ${JSON.stringify(r.json)}`,
      );
      return r.json;
    },
  };
}

const EXERCISES = [
  { name: 'Guggolás', sets: [{ reps: '5', weight: '60', done: true, type: 'work' }] },
];
const WEEK = Array.from({ length: 7 }, () => ({
  type: 'workout',
  name: 'Nap',
  exercises: EXERCISES,
}));
const PROGRAM = {
  weeks: [
    {
      label: '1. hét',
      days: ['A', 'B'].map((name) => ({
        name,
        exercises: [
          {
            name: 'Guggolás',
            role: 'main',
            sets: [
              {
                count: 1,
                reps: 5,
                amrap: false,
                weight: { t: 'op', op: '*', a: { t: 'num', v: 80, pct: true }, b: { t: 'tm' } },
              },
            ],
          },
        ],
      })),
    },
  ],
  rules: [],
  steps: {},
};
const MEAL = { name: 'Reggeli', items: [{ name: 'Zabpehely', grams: 80 }] };

const owner = await register('tulajdonos');
const coach = await register('edzo');
const secondCoach = await register('masikedzo');
const outsider = await register('idegen');
const outsiderAthlete = await register('idegensportolo');

async function connect(from, to) {
  const { linkId } = await from.ok('POST', '/api/athletes', { username: to.username });
  await to.ok('POST', `/api/coach/invites/${linkId}/accept`);
  return linkId;
}

const id = {};
id.link = await connect(coach, owner);
id.invite = (await secondCoach.ok('POST', '/api/athletes', { username: owner.username })).linkId;
const workout = await owner.ok('POST', '/api/workouts', { name: 'Láb', exercises: EXERCISES });
id.workout = workout.id ?? workout.workout.id;
id.plan = (await owner.ok('POST', '/api/plans', { name: 'Heti', week: WEEK })).id;
id.program = (await owner.ok('POST', '/api/programs', { name: 'P', program: PROGRAM })).id;
await owner.ok('POST', `/api/programs/${id.program}/activate`, {
  trainingMaxes: { Guggolás: 100 },
  oneRms: {},
});
id.weight = (
  await owner.ok('PUT', '/api/checkin', { sleepHours: 8, weightKg: 80, soreness: {}, pain: {} })
).weightEntry.id;
await owner.ok('PUT', '/api/measurements', { values: { waist: 80 } });
id.water = (await owner.ok('POST', '/api/water', { ml: 250 })).entries[0].id;
id.food = (await owner.ok('POST', '/api/nutrition/log', { name: 'Zabpehely', grams: 80 })).entry.id;
id.custom = (
  await owner.ok('POST', '/api/foods/custom', {
    name: 'Saját szelet',
    unit: 'g',
    protein: 10,
    carbs: 10,
    fat: 1,
    kcal: 89,
    kcalMode: 'auto',
  })
).id;
const target = `${id.workout}:0`;
id.comment = (await owner.ok('POST', '/api/comments', { targetId: target, text: 'fájt' })).id;
id.meal = (await coach.ok('POST', `/api/athletes/${id.link}/meals`, MEAL))[0].id;
const coachPlan = (await coach.ok('POST', '/api/plans', { name: 'Edzői', week: WEEK })).id;
id.offer = (await coach.ok('POST', `/api/athletes/${id.link}/plan`, { planId: coachPlan })).id;
await coach.ok('POST', `/api/messages/${id.link}`, { text: 'szia' });

// Az idegennek is van edzője-kapcsolata és terve: a szerepe önmagában nem kevés
const ownLink = await connect(outsider, outsiderAthlete);
const ownPlan = (await outsider.ok('POST', '/api/plans', { name: 'Övé', week: WEEK })).id;

/** Minden, amit a tulajdonos lát — a próbák előtt és után összevetve. */
const VISIBLE = [
  '/api/export',
  '/api/coach',
  `/api/messages/${id.link}`,
  '/api/comments/by-target',
  '/api/measurements',
  '/api/water',
  '/api/nutrition/meals',
  '/api/nutrition',
  '/api/training-maxes',
  '/api/workout-template',
  `/api/programs/${id.program}`,
];
const ownerState = async () =>
  JSON.stringify(await Promise.all(VISIBLE.map((url) => owner.ok('GET', url))));

const measurement = (await owner.ok('GET', '/api/measurements')) ?? {};
id.measurement = JSON.stringify(measurement).match(/"id":(\d+)/)?.[1];
assert.ok(id.measurement, 'van testméret-sor');

/* ---- Az azonosítós útvonalak: [az URL azonosítói, érvényes törzs] ---- */

const L = { linkId: id.link };
const P = { id: id.program };
const TABLE = {
  'DELETE /api/athletes/:linkId': [L],
  'DELETE /api/athletes/:linkId/meals/:mealId': [{ ...L, mealId: id.meal }],
  'PUT /api/athletes/:linkId/meals/:mealId': [{ ...L, mealId: id.meal }, MEAL],
  'POST /api/athletes/:linkId/meals': [L, MEAL],
  'DELETE /api/athletes/:linkId/water-goal': [L],
  'PUT /api/athletes/:linkId/water-goal': [L, { liters: 3 }],
  'PUT /api/athletes/:linkId/nutrition-goal': [L, { calories: 2500, protein: 150 }],
  'POST /api/athletes/:linkId/comments': [L, { targetId: target, text: 'x' }],
  'POST /api/athletes/:linkId/plan': [L, { planId: ownPlan }],
  'DELETE /api/coach/invites/:linkId': [{ linkId: id.invite }],
  'POST /api/coach/invites/:linkId/accept': [{ linkId: id.invite }],
  'DELETE /api/comments/:commentId': [{ commentId: id.comment }],
  'DELETE /api/foods/custom/:id': [{ id: id.custom }],
  'DELETE /api/measurements/:id': [{ id: id.measurement }],
  'DELETE /api/nutrition/log/:id': [{ id: id.food }],
  'PUT /api/nutrition/log/:id': [{ id: id.food }, { grams: 50 }],
  'POST /api/nutrition/meals/:id/log': [{ id: id.meal }],
  'DELETE /api/plan-offers/:id': [{ id: id.offer }],
  'POST /api/plan-offers/:id/accept': [{ id: id.offer }],
  'DELETE /api/plans/:id': [{ id: id.plan }],
  'PUT /api/plans/:id': [{ id: id.plan }, { name: 'x', week: WEEK }],
  'POST /api/plans/:id/active': [{ id: id.plan }, { active: true }],
  'DELETE /api/water/:id': [{ id: id.water }],
  'DELETE /api/weight-log/:id': [{ id: id.weight }],
  'PUT /api/weight-log/:id': [{ id: id.weight }, { kg: 70 }],
  'DELETE /api/workouts/:id': [{ id: id.workout }],
  'PUT /api/workouts/:id': [{ id: id.workout }, { name: 'x', exercises: EXERCISES }],
  'PUT /api/workouts/:id/feedback': [{ id: id.workout }, { difficulty: 3, mood: 3, note: 'x' }],
  'GET /api/messages/:linkId': [L],
  'POST /api/messages/:linkId': [L, { text: 'x' }],
  'POST /api/messages/:linkId/read': [L],
  'GET /api/programs/:id': [P],
  'PUT /api/programs/:id': [P, { name: 'x', program: PROGRAM }],
  'GET /api/programs/:id/activation': [P],
  'GET /api/programs/:id/review': [P],
  'POST /api/programs/:id/review': [P, { decisions: { Guggolás: 90 } }],
  'POST /api/programs/:id/mid': [P, { reject: true }],
  'POST /api/programs/:id/skip': [P, { to: 'day' }],
  'POST /api/programs/:id/back': [P],
  'POST /api/programs/:id/activate': [P, { trainingMaxes: {}, oneRms: {} }],
};
/** Paraméteres, de nem egy fiók sorát címzi. */
const NOT_OWNED = ['GET /api/foods/barcode/:code'];

const fill = (route, params) => route.replace(/:(\w+)/g, (_, key) => params[key]);
const denied = (status) => status === 403 || status === 404;

test('a forrásból kiolvasott lista teljes, és minden azonosítós útvonal szerepel', () => {
  assert.ok(ROUTES.length > 90, `${ROUTES.length} útvonal`);
  assert.ok(REFERENCE.length >= 3, `${REFERENCE.length} referencia-útvonal`);
  const withId = ROUTES.filter((route) => route.includes(':') && !NOT_OWNED.includes(route));
  assert.deepEqual(withId.sort(), Object.keys(TABLE).sort());
});

test('más fiók azonosítójával minden útvonal 403/404, és az adat ép marad', async () => {
  const before = await ownerState();
  const leaks = [];
  for (const [key, [params, body]] of Object.entries(TABLE)) {
    const [method, route] = key.split(' ');
    const { status } = await outsider.call(method, fill(route, params), body);
    if (!denied(status)) leaks.push(`${key} → ${status}`);
  }
  assert.deepEqual(leaks, []);
  assert.equal(await ownerState(), before);
});

test('a sportoló a saját kapcsolatával sem hívhat edzői végpontot', async () => {
  const before = await ownerState();
  const leaks = [];
  for (const [key, [params, body]] of Object.entries(TABLE)) {
    if (!key.includes('/api/athletes/')) continue;
    const [method, route] = key.split(' ');
    const { status } = await owner.call(method, fill(route, params), body);
    if (!denied(status)) leaks.push(`${key} → ${status}`);
  }
  assert.deepEqual(leaks, []);
  assert.equal(await ownerState(), before);
});

test('az edző a saját kapcsolatán át sem éri el más sportoló étkezését', async () => {
  const before = await ownerState();
  const url = `/api/athletes/${ownLink}/meals/${id.meal}`;
  assert.ok(denied((await outsider.call('PUT', url, MEAL)).status));
  assert.ok(denied((await outsider.call('DELETE', url)).status));
  assert.equal(await ownerState(), before);
});

test('süti nélkül minden /api/ útvonal 401', async () => {
  const OPEN = ['/api/auth/register', '/api/auth/login', '/api/auth/logout', '/api/auth/me'];
  const open = [];
  for (const key of [...ROUTES, ...REFERENCE]) {
    const [method, route] = key.split(' ');
    if (OPEN.includes(route)) continue;
    const { status } = await request(method, route.replace(/:\w+/g, '1'), {
      body: method === 'GET' || method === 'DELETE' ? undefined : {},
    });
    if (status !== 401) open.push(`${key} → ${status}`);
  }
  assert.deepEqual(open, []);
});

test('a törzsben érkező idegen azonosító nem köt idegen sorhoz', async () => {
  const before = await ownerState();

  // Idegen terv kiosztása
  const assigned = await outsider.call('POST', `/api/athletes/${ownLink}/plan`, {
    planId: id.plan,
  });
  assert.equal(assigned.status, 404);

  // Idegen terv, program és edzés a mentésben és a piszkozatban
  for (const planId of [id.plan, id.program]) {
    const saved = await outsider.call('POST', '/api/workouts', {
      name: `Idegen ${planId}`,
      exercises: EXERCISES,
      planId,
      programStep: { cycle: 1, pos: 0 },
    });
    assert.ok(saved.status < 500, `mentés: ${saved.status}`);
    const draft = await outsider.call('PUT', '/api/workout-draft', {
      name: 'x',
      exercises: EXERCISES,
      planId,
      workoutId: id.workout,
    });
    assert.ok(draft.status < 500, `piszkozat: ${draft.status}`);
  }
  /* A piszkozat a beküldött számot visszaadja (a beküldő saját sora), de
     idegen TARTALOM nem jöhet vele, és a naplóba idegen terv nem kerül. */
  const template = JSON.stringify(await outsider.ok('GET', '/api/workout-template'));
  assert.doesNotMatch(template, /Láb|Heti|"program"/);
  for (const w of await outsider.ok('GET', '/api/workouts'))
    assert.ok(![id.plan, id.program].includes(w.planId), `planId: ${w.planId}`);

  // Megjegyzés idegen edzésre: a szerző saját szálába megy, a tulajdonoshoz nem
  await outsider.call('POST', '/api/comments', { targetId: target, text: 'behatoló' });
  assert.equal(await ownerState(), before);
});
