/**
 * Podium — az edzésnapló és a program útja váratlan helyzetekben (HTTP)
 * ------------------------------------------------------------------------
 * Két megnyitott lap, félbeszakadt mentés, éjfél, tervváltás, kiürített
 * napló: egyik sem veszíthet munkát, és nem léptetheti el a programot.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { startServer, cookieFrom } from './test-harness.js';

const { request, workDir } = await startServer({ label: 'training-flow' });

let seq = 0;
async function user() {
  seq += 1;
  const res = await request('POST', '/api/auth/register', {
    body: { username: `flow${seq}`, displayName: `Teszt ${seq}`, password: 'jelszo123' },
  });
  assert.equal(res.status, 201);
  const cookie = cookieFrom(res);
  return (method, url, body, headers) => request(method, url, { cookie, body, headers });
}

const num = (v, pct = false) => ({ t: 'num', v, pct });
const day = (name) => ({
  name,
  exercises: [
    {
      name: 'Guggolás',
      role: 'main',
      sets: [
        {
          count: 2,
          reps: 5,
          amrap: false,
          weight: { t: 'op', op: '*', a: num(80, true), b: { t: 'tm' } },
        },
      ],
    },
  ],
});
async function startProgram(api, names = ['A', 'B', 'C'], rules = []) {
  const created = await api('POST', '/api/programs', {
    name: 'Program',
    program: { weeks: [{ label: '1. hét', days: names.map(day) }], rules, steps: {} },
  });
  assert.equal(created.status, 201);
  const { id } = created.json;
  const active = await api('POST', `/api/programs/${id}/activate`, {
    trainingMaxes: { Guggolás: 100 },
    oneRms: {},
  });
  assert.ok(active.status < 300);
  return id;
}
const weekly = (name = 'Heti nap') => ({
  name: 'Heti terv',
  week: Array.from({ length: 7 }, () => ({
    type: 'workout',
    name,
    exercises: [{ name: 'Fekvenyomás', sets: [{ reps: '8', weight: '60' }] }],
  })),
});
const template = async (api, headers) =>
  (await api('GET', '/api/workout-template', undefined, headers)).json;
const position = async (api, id) => (await api('GET', `/api/programs/${id}`)).json.state.pos;
/** A sablon úgy, ahogy a felület küldi: kipipálva, a program helyzetével. */
const finished = (t, reps) => ({
  name: t.name,
  planId: t.planId,
  programStep: t.program && { cycle: t.program.cycle, pos: t.program.pos },
  exercises: t.exercises.map((exercise) => ({
    ...exercise,
    sets: exercise.sets.map((set) => ({ ...set, ...(reps && { reps }), done: true })),
  })),
});
const tomorrow = () => ({
  'X-Client-Date': new Date(Date.now() + 86_400_000).toLocaleDateString('sv').replaceAll('-', '.'),
});
const logged = async (api) => (await api('GET', '/api/workouts')).json.length;

test('két lap: a máshol már lezárt programnap nem léptet még egyet', async () => {
  const api = await user();
  const id = await startProgram(api);
  const stale = await template(api);
  assert.equal((await api('POST', '/api/workouts', finished(stale))).status, 201);

  const again = await api('POST', '/api/workouts', finished(stale, '6'));
  assert.equal(again.status, 409);
  assert.match(again.json.error, /már lezártad/);
  assert.equal(await position(api, id), 1);
  assert.equal(await logged(api), 1);

  // A régi lap automatikus mentése sem hozhatja vissza az A napot
  assert.equal((await api('PUT', '/api/workout-draft', finished(stale, '6'))).status, 409);
  assert.match((await template(api)).name, /B/);
});

test('az elveszett válasz utáni ismétlés a ciklus utolsó napján is siker', async () => {
  const api = await user();
  const id = await startProgram(api, ['A']);
  const body = finished(await template(api));
  const first = await api('POST', '/api/workouts', body);
  const retry = await api('POST', '/api/workouts', body);
  assert.equal(retry.status, 201);
  assert.equal(retry.json.id, first.json.id);
  assert.equal(await position(api, id), 1);
  assert.equal((await template(api)).source, 'program-review');
});

test('félbeszakadt mentés: vagy minden megtörténik, vagy semmi', async () => {
  const api = await user();
  const id = await startProgram(api);
  const body = finished(await template(api));
  await api('PUT', '/api/workout-draft', body);

  const db = new DatabaseSync(path.join(workDir, 'training-flow.db'));
  const broken = async (run) => {
    db.exec(`CREATE TRIGGER broken BEFORE UPDATE ON program_state
             BEGIN SELECT RAISE(ABORT, 'próba'); END`);
    try {
      return await run();
    } finally {
      db.exec('DROP TRIGGER broken');
    }
  };
  try {
    assert.equal((await broken(() => api('POST', '/api/workouts', body))).status, 500);
    assert.equal(await logged(api), 0, 'az edzés sem maradt a naplóban');
    assert.equal((await template(api)).source, 'draft', 'a piszkozat megmaradt');

    assert.equal((await api('POST', '/api/workouts', body)).status, 201);
    assert.equal(await position(api, id), 1, 'az újrapróbálás léptet');
    assert.equal(await logged(api), 1);

    // Ciklus végi jóváhagyás: a TM és a következő ciklus is együtt megy
    await api('POST', `/api/programs/${id}/skip`, { to: 'cycle-end' });
    const maxes = async () =>
      db.prepare("SELECT COUNT(*) AS n FROM training_maxes WHERE source = 'review'").get().n;
    const before = await maxes();
    const review = () => api('POST', `/api/programs/${id}/review`, { decisions: {} });
    assert.equal((await broken(review)).status, 500);
    assert.equal(await maxes(), before);
  } finally {
    db.close();
  }
});

test('éjfél után a félbehagyott programnap a pipáival együtt marad', async () => {
  const api = await user();
  await startProgram(api);
  const fresh = await template(api);
  const half = finished(fresh);
  half.exercises[0].sets[1].done = false;
  await api('PUT', '/api/workout-draft', half);
  const next = await template(api, tomorrow());
  assert.equal(next.source, 'draft');
  assert.deepEqual(
    next.exercises[0].sets.map((set) => set.done),
    [true, false],
  );
  assert.equal(next.program.pos, 0, 'programnap maradt');
});

test('éjfél után a pipa nélküli programnap friss súlyokkal jön', async () => {
  const api = await user();
  await startProgram(api);
  const fresh = await template(api);
  await api('PUT', '/api/workout-draft', { ...finished(fresh), exercises: fresh.exercises });
  assert.equal((await template(api, tomorrow())).source, 'program');
});

test('tervváltás: a régi programnap nem marad az Edzés oldalon', async () => {
  const api = await user();
  await startProgram(api);
  const old = await template(api);
  const plan = (await api('POST', '/api/plans', weekly())).json;
  await api('PUT', '/api/workout-draft', { ...finished(old), exercises: old.exercises });
  await api('POST', `/api/plans/${plan.id}/active`, { active: true });
  const now = await template(api);
  assert.equal(now.source, 'plan');
  assert.match(now.name, /Heti nap/);
});

test('tervváltás megkezdett edzéssel: a munka megmarad, szabad edzésként', async () => {
  const api = await user();
  const id = await startProgram(api);
  const body = finished(await template(api));
  const plan = (await api('POST', '/api/plans', weekly())).json;
  await api('PUT', '/api/workout-draft', body);
  await api('POST', `/api/plans/${plan.id}/active`, { active: true });
  const kept = await template(api);
  assert.equal(kept.source, 'draft');
  assert.equal(kept.planId, null);
  assert.equal(kept.exercises[0].sets[0].done, true);

  // A nyitva maradt lap még a régi program azonosítójával ment és fejez be
  await api('PUT', '/api/workout-draft', body);
  assert.equal((await template(api)).planId, null);
  const saved = await api('POST', '/api/workouts', body);
  assert.equal(saved.status, 201);
  assert.equal(saved.json.planId ?? null, null);
  assert.equal(await position(api, id), 0);
});

test('a program törlése után sem marad ott a napja', async () => {
  const api = await user();
  const id = await startProgram(api);
  const old = await template(api);
  await api('PUT', '/api/workout-draft', { ...finished(old), exercises: old.exercises });
  assert.equal((await api('DELETE', `/api/plans/${id}`)).status, 204);
  assert.equal(await template(api), null);
});

test('edzői terv elfogadása is elengedi a régi programnapot', async () => {
  const coach = await user();
  const api = await user();
  const username = `flow${seq}`;
  const { linkId } = (await coach('POST', '/api/athletes', { username })).json;
  await api('POST', `/api/coach/invites/${linkId}/accept`);
  const plan = (await coach('POST', '/api/plans', weekly('Edzői nap'))).json;
  const offer = await coach('POST', `/api/athletes/${linkId}/plan`, { planId: plan.id });
  assert.equal(offer.status, 201);

  await startProgram(api);
  const old = await template(api);
  await api('PUT', '/api/workout-draft', { ...finished(old), exercises: old.exercises });
  assert.equal((await api('POST', `/api/plan-offers/${offer.json.id}/accept`)).status, 201);
  assert.match((await template(api)).name, /Edzői nap/);
});

test('a kiürített napló nem takarja el a mai tervet és a programot', async () => {
  const api = await user();
  await api('PUT', '/api/workout-draft', { name: '', exercises: [] });
  assert.equal(await template(api), null, 'terv nélkül üres a napló');
  await api('PUT', '/api/workout-draft', { name: 'Mell nap', exercises: [] });
  assert.equal((await template(api)).name, 'Mell nap', 'a beírt név megmarad');

  await api('POST', '/api/plans', weekly());
  assert.equal((await template(api)).source, 'plan');
  await startProgram(api);
  assert.equal((await template(api)).source, 'program');
});

test('fájdalomszabály: a kitöltött check-in jelölt fájdalom nélkül nulla fájdalom', async () => {
  const rule = {
    on: 'cycle',
    when: { t: 'cmp', op: '>=', a: { t: 'stat', k: 'pain' }, b: num(7) },
    then: { t: 'addPct', pct: -30 },
    otherwise: { t: 'step' },
  };
  const suggested = async (checkin) => {
    const api = await user();
    await startProgram(api, ['A'], [rule]);
    if (checkin) await api('PUT', '/api/checkin', checkin);
    await api('POST', '/api/workouts', finished(await template(api)));
    return (await template(api)).suggestions[0].suggested;
  };
  assert.equal(await suggested({ energy: 4, pain: {} }), 105);
  assert.equal(await suggested({ energy: 4, pain: { chest: 8 } }), 70);
  assert.equal(await suggested(null), 100, 'check-in nélkül továbbra sincs adat');
});

test('legutóbbi ételek: ételenként a legutóbbi adag, nagy naplónál is gyorsan', async () => {
  const api = await user();
  const foods = (await api('GET', '/api/foods')).json;
  const names = foods.items.slice(0, 3).map((food) => food.name);
  for (const [index, name] of [names[0], names[1], names[0], names[2]].entries()) {
    const res = await api('POST', '/api/nutrition/log', { name, grams: 100 + index });
    assert.equal(res.status, 201);
  }
  const db = new DatabaseSync(path.join(workDir, 'training-flow.db'));
  try {
    const row = db.prepare('SELECT * FROM nutrition_log ORDER BY id LIMIT 1').get();
    const columns = Object.keys(row);
    // Három évnyi, régebbi sor (kisebb azonosítóval) ugyanennek a felhasználónak
    const insert = db.prepare(
      `INSERT INTO nutrition_log (${columns}) VALUES (${columns.map(() => '?')})`,
    );
    db.exec('BEGIN');
    for (let i = 1; i <= 6500; i += 1) {
      insert.run(
        ...columns.map((key) => ({ id: -i, name: `régi étel ${i % 45}` })[key] ?? row[key]),
      );
    }
    db.exec('COMMIT');
  } finally {
    db.close();
  }
  const started = performance.now();
  const recent = (await api('GET', '/api/nutrition/recent')).json;
  assert.ok(performance.now() - started < 1000, 'korábban 3,5 másodperc volt');
  assert.deepEqual(
    recent.map((food) => [food.name, food.grams]),
    [
      [names[2], 103],
      [names[0], 102],
      [names[1], 101],
    ],
  );
});

test('a ma befejezett heti nap nem jön vissza új edzésként', async () => {
  const api = await user();
  await api('POST', '/api/plans', weekly());
  const fresh = await template(api);
  assert.equal(fresh.done ?? false, false, 'befejezés előtt még hátravan');
  assert.equal((await api('POST', '/api/workouts', finished(fresh))).status, 201);
  assert.equal((await template(api)).done, true);
  assert.equal((await api('GET', '/api/dashboard')).json.todayDone, true);
  assert.equal((await api('GET', '/api/readiness/advice')).json.items.length, 0);

  // Másnap a terv megint hátravan, és egy mai új piszkozat elsőbbséget kap
  assert.equal((await template(api, tomorrow())).done ?? false, false);
  await api('PUT', '/api/workout-draft', { name: 'Ráadás', exercises: fresh.exercises });
  assert.equal((await template(api)).source, 'draft');
  assert.equal((await api('GET', '/api/dashboard')).json.todayDone, false);
});

test('elveszett válasz: percekkel később ismételve sem lesz két edzés', async () => {
  const api = await user();
  const body = {
    name: 'Szabad',
    exercises: [{ name: 'Guggolás', sets: [{ reps: 5, weight: 80, done: true }] }],
  };
  const first = await api('POST', '/api/workouts', body);
  const db = new DatabaseSync(path.join(workDir, 'training-flow.db'));
  try {
    db.prepare("UPDATE workouts SET created_at = datetime('now', '-10 minutes') WHERE id = ?").run(
      first.json.id,
    );
  } finally {
    db.close();
  }
  const retry = await api('POST', '/api/workouts', { ...body, retryAge: 600 });
  assert.equal(retry.json.id, first.json.id);
  assert.equal(await logged(api), 1);

  // Az első kísérletnél RÉGEBBI azonos edzés nem ez a mentés: újként kerül be
  await api('POST', '/api/workouts', { ...body, retryAge: 5 });
  assert.equal(await logged(api), 2);

  // Jelzés nélkül a szándékosan megismételt edzés továbbra is új edzés
  // (a két percen belüli ismétlés-védelem miatt más néven)
  await api('POST', '/api/workouts', { ...body, name: 'Szabad 2' });
  assert.equal(await logged(api), 3);
});

test('éjfél előtt elveszett válasz: éjfél után ismételve sem lesz két edzés', async () => {
  const api = await user();
  const body = {
    name: 'Késői',
    exercises: [{ name: 'Guggolás', sets: [{ reps: 5, weight: 80, done: true }] }],
  };
  const first = await api('POST', '/api/workouts', body);
  const again = await api('POST', '/api/workouts', { ...body, retryAge: 60 }, tomorrow());
  assert.equal(again.json.id, first.json.id);
  assert.equal(await logged(api), 1);
});

test('a tárolt piszkozat napváltás után is lekérhető', async () => {
  const api = await user();
  assert.equal((await api('GET', '/api/workout-draft')).json, null);
  const exercises = [{ name: 'Guggolás', sets: [{ reps: 5, weight: 77, done: true }] }];
  await api('PUT', '/api/workout-draft', { name: 'Esti', exercises });
  const { json } = await api('GET', '/api/workout-draft', undefined, tomorrow());
  assert.equal(json.name, 'Esti');
  assert.equal(json.exercises[0].sets[0].weight, '77');
});

const daysAhead = (n) => ({
  'X-Client-Date': new Date(Date.now() + n * 86_400_000)
    .toLocaleDateString('sv')
    .replaceAll('-', '.'),
});
/** Heti terv, az első napja félig kipipálva — vissza: a félkész törzs. */
async function halfWeekly(api) {
  await api('POST', '/api/plans', weekly());
  const fresh = await template(api);
  const half = finished(fresh, '7');
  half.exercises[0].sets.push({ reps: '8', weight: '60', done: false });
  await api('PUT', '/api/workout-draft', half);
  return half;
}

test('tegnap megkezdett heti edzés: előbb az jön, a befejezése után a mai terv', async () => {
  const api = await user();
  const half = await halfWeekly(api);
  const next = await template(api, tomorrow());
  assert.equal(next.source, 'draft');
  assert.equal(next.carried, true);
  assert.deepEqual(
    next.exercises[0].sets.map((set) => set.done),
    [true, false],
  );

  // A mai folytatás (automatikus mentés) után is a tegnapi edzés marad
  half.exercises[0].sets[1].done = true;
  await api('PUT', '/api/workout-draft', half, tomorrow());
  assert.equal((await template(api, tomorrow())).carried, true);

  const saved = await api('POST', '/api/workouts', half, tomorrow());
  assert.equal(saved.json.date, daysAhead(0)['X-Client-Date'], 'a tegnapi napra kerül');
  const today = await template(api, tomorrow());
  assert.equal(today.source, 'plan');
  assert.equal(today.done, false, 'a mai terv még hátravan');

  // Ugyanaz a mentés másik lapról sem lesz második edzés
  const again = await api('POST', '/api/workouts', half, tomorrow());
  assert.equal(again.json.id, saved.json.id);
  assert.equal(await logged(api), 1);
});

test('tegnapi szabad edzés pipával: heti terv mellett sem vész el', async () => {
  const api = await user();
  await api('POST', '/api/plans', weekly());
  const free = { name: 'Szabad', exercises: finished(await template(api)).exercises };
  await api('PUT', '/api/workout-draft', free);
  assert.equal((await template(api, tomorrow())).name, 'Szabad');
});

test('tegnapi heti piszkozat pipa nélkül: a mai terv jön, és mai edzés lesz belőle', async () => {
  const api = await user();
  await api('POST', '/api/plans', weekly());
  const fresh = await template(api);
  await api('PUT', '/api/workout-draft', { ...finished(fresh), exercises: fresh.exercises });
  const next = await template(api, tomorrow());
  assert.equal(next.source, 'plan');
  await api('PUT', '/api/workout-draft', finished(next), tomorrow());
  const saved = await api('POST', '/api/workouts', finished(next), tomorrow());
  assert.equal(saved.json.date, tomorrow()['X-Client-Date']);
});
