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

test('fő gombok oldalanként', () => {
  const expected = {
    dashboard: 1,
    workout: 1,
    nutrition: 1,
    recovery: 0,
    plans: 1,
    coach: 2,
    profile: 0,
  };
  const html = read('index.html').replace(/<!--[\s\S]*?-->/g, '');
  const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
  const pages = main.split(/data-page="/).slice(1);
  const actual = Object.fromEntries(
    pages.map((chunk) => [
      chunk.slice(0, chunk.indexOf('"')),
      [...chunk.matchAll(/class="(?:[^"]*\s)?ds-cta(?:\s[^"]*)?"/g)].length,
    ]),
  );
  for (const [page, count] of Object.entries(expected)) {
    assert.equal(actual[page], count, `${page}: ${actual[page]} piros gomb`);
  }
});
