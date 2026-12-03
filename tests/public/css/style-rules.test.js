// A közös stílusszabályok őre: töréspontok és a piros fő gomb.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const publicDir = new URL('../../../public/', import.meta.url);
const read = (path) => readFileSync(new URL(path, publicDir), 'utf8');
const cssFiles = readdirSync(new URL('css/', publicDir)).filter((name) => name.endsWith('.css'));

test('nincs régi 1024/1025px-es töréspont', () => {
  const files = [...cssFiles.map((name) => `css/${name}`), 'js/app/shell.js'];
  const offenders = files.filter((path) => /102[45]px/.test(read(path)));
  assert.deepEqual(offenders, []);
});
