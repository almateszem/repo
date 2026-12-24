/** Javítások bekötése. Ezek a modulok (init, setupWorkout, varázsló, sportolói
    nézet) böngésző nélkül nem építhetők fel, a viselkedésüket a saját
    egységtesztjeik őrzik — itt a FORRÁSBÓL nézzük, hogy a bekötés megvan-e.
    Enélkül a javítás hívása észrevétlenül kieshetne. */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = (file) =>
  readFileSync(new URL(`../../../../public/js/${file}`, import.meta.url), 'utf8');

const WIRING = [
  ['tizedesvessző (H2)', 'app/init.js', /^ {2}setupDecimalComma\(\);/m],
  [
    'visszatéréskori frissítés (H3)',
    'workout/workout.js',
    /'visibilitychange'[^;]*visible'\) refreshOnReturn\(\)/,
  ],
  [
    'dupla koppintás a check-inben',
    'checkin/wizard.js',
    /if \(!isGhostTap\(event, stepShownAt\)\) return;[\s\S]{0,120}capture: true/,
  ],
  [
    'félkész válasz a sportolói nézetben (H8)',
    'coach/client.js',
    /typing = hasUnsentReply\(noteListEl\);[\s\S]{0,200}if \(!typing\)/,
  ],
];

for (const [name, file, pattern] of WIRING) {
  test(`bekötve: ${name}`, () => assert.match(source(file), pattern));
}
