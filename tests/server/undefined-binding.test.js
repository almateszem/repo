/**
 * Podium — a hiányzó (undefined) lekérdezés-paraméter mindig hiba
 * ----------------------------------------------------------------
 * A Node 26 node:sqlite modulja az undefined-ot csendben NULL-ként köti be (a
 * 22-es és a 24-es még hibát dobott). Ahol a user_id INTEGER PRIMARY KEY, ott az SQLite
 * a NULL helyére azonosítót oszt ki — egy lemaradt userId így MÁS felhasználó
 * sorába írna. Az ellenőrzés a db/connection.js-ben él.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const workDir = mkdtempSync(path.join(tmpdir(), 'podium-undefined-'));
process.env.PODIUM_DB = path.join(workDir, 'test.db');

const store = await import('../../server/db.js');
const { db } = await import('../../server/db/connection.js');

process.on('exit', () => {
  store.closeDatabase();
  rmSync(workDir, { recursive: true, force: true });
});

const TODAY = '2026.08.15';
const anna = store.createUser('anna', 'Kovács Anna', 'x').user;
const bela = store.createUser('bela', 'Nagy Béla', 'x').user;

const rowCount = (table) => db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;

test('userId nélküli piszkozat-mentés hibát dob, és nem ír más nevében', () => {
  store.saveWorkoutDraft(anna.id, 'Anna edzése', [], TODAY);
  assert.throws(() => store.saveWorkoutDraft(undefined, 'Gazdátlan', [], TODAY), /cannot be bound/);
  assert.equal(store.getWorkoutDraft(bela.id), null, 'Béla nem kaphat idegen piszkozatot');
  assert.equal(rowCount('workout_draft'), 1);
});

test('userId nélküli vízcél-mentés hibát dob, és nem ír más nevében', () => {
  store.saveWaterGoal(anna.id, 2500, anna.id);
  assert.throws(() => store.saveWaterGoal(undefined, 9000, anna.id), /cannot be bound/);
  assert.equal(rowCount('water_goals'), 1);
});

test('az undefined minden végrehajtó metódusnál hiba, névvel kötve is', () => {
  const positional = db.prepare('SELECT ? AS value');
  const named = db.prepare('SELECT $value AS value');
  for (const method of ['get', 'all', 'run', 'iterate']) {
    assert.throws(() => positional[method](undefined), /cannot be bound/, method);
    assert.throws(() => named[method]({ value: undefined }), /cannot be bound/, method);
  }
});

test('a szándékos null és a többi érték továbbra is köthető', () => {
  assert.equal(db.prepare('SELECT ? AS value').get(null).value, null);
  assert.equal(db.prepare('SELECT ? AS value').get(0).value, 0);
  assert.equal(db.prepare('SELECT $value AS value').get({ value: null }).value, null);
  assert.deepEqual(
    [...db.prepare('SELECT ? AS value').iterate('a')].map((row) => row.value),
    ['a'],
  );
  const bytes = db.prepare('SELECT ? AS value').get(new Uint8Array([1, 2])).value;
  assert.deepEqual([...bytes], [1, 2]);
});
