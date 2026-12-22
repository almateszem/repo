/**
 * Podium — a készenlét-motor visszamérése egy adatbázison.
 *
 *   npm run recovery:backtest                  → server/podium.db
 *   npm run recovery:backtest -- masolat.db    → másik fájl
 *
 * CSAK OLVASSA a fájlt (a db.js-t ezért nem importálja: az migrálna), és csak
 * összesített számot ír ki, nevet nem.
 */
import { DatabaseSync } from 'node:sqlite';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildExerciseCatalog } from '../server/data/catalog.js';
import { MIN_DAYS, MIN_PAIRS, backtest } from '../server/recovery-backtest.js';

const DEFAULT_DB = fileURLToPath(new URL('../server/podium.db', import.meta.url));
const file = process.argv[2] ? path.resolve(process.argv[2]) : DEFAULT_DB;
if (!existsSync(file)) {
  console.error(`Nincs ilyen adatbázis: ${file}`);
  process.exit(1);
}

const db = new DatabaseSync(file, { readOnly: true });
const rows = (table, columns, userId) =>
  db.prepare(`SELECT ${columns} FROM ${table} WHERE user_id = ?`).all(userId);
const catalog = buildExerciseCatalog();
const athletes = db
  .prepare('SELECT DISTINCT user_id AS id FROM workouts')
  .all()
  .map(({ id }) => ({
    athlete: id,
    catalog,
    workouts: rows('workouts', 'date, exercises', id).map((row) => ({
      date: row.date,
      exercises: JSON.parse(row.exercises),
    })),
    checkins: rows(
      'checkins',
      'date, sleep_hours AS sleepHours, sleep_quality AS sleepQuality, energy, stress, mood, soreness, pain',
      id,
    ).map((row) => ({
      ...row,
      soreness: JSON.parse(row.soreness),
      pain: JSON.parse(row.pain),
    })),
    weightLog: rows('weight_log', 'date, kg', id),
  }));
db.close();

const LABELS = {
  overall: 'Összpontszám',
  muscle: 'Dolgozó izom',
  cns: 'Idegrendszer',
  sleep: 'Alvás',
  energy: 'Energia',
  stress: 'Stressz',
  mood: 'Közérzet',
  load: 'Terhelés',
};
const VERDICTS = {
  predicts: 'jelzi a teljesítményt',
  unclear: 'nem mutatható ki összefüggés',
  inverse: 'FORDÍTVA jelez',
  'few-data': `kevés adat (legalább ${MIN_PAIRS} mérés és ${MIN_DAYS} nap kell)`,
};
const signed = (value, digits) => `${value >= 0 ? '+' : ''}${value.toFixed(digits)}`;

console.log(`Sportolók edzéssel: ${athletes.length}`);
console.log('Együttjárás −1…+1 (95%-os sáv); különbség: legjobb és legrosszabb harmad közt.\n');
for (const r of backtest(athletes)) {
  const numbers =
    r.correlation === null
      ? ''
      : `${signed(r.correlation, 2)} (${signed(r.low, 2)}…${signed(r.high, 2)}), ${signed(r.gap, 1)}% — `;
  console.log(
    `${LABELS[r.score].padEnd(13)} ${String(r.pairs).padStart(5)} mérés, ${String(r.days).padStart(4)} nap: ${numbers}${VERDICTS[r.verdict]}`,
  );
}
