// A JS csak olyan osztályt kereshet, ami a HTML-ben vagy a JS-ben keletkezik.
// Egy átnevezett osztály különben némán kikapcsolna egy működést.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const publicDir = new URL('../../../public/', import.meta.url);
const html = readFileSync(new URL('index.html', publicDir), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
const sources = readdirSync(new URL('js/', publicDir), { recursive: true })
  .filter((path) => path.endsWith('.js'))
  .map((path) => readFileSync(new URL(`js/${path}`, publicDir), 'utf8'))
  .join('\n');

test('a JS által keresett osztályok léteznek', () => {
  const queries = sources.matchAll(
    /(?:\$\$?|querySelector(?:All)?|closest|matches)\(\s*(['"`])(.*?)\1/g,
  );
  const searched = new Set(
    [...queries].flatMap(([, , selector]) =>
      [...selector.matchAll(/\.([a-z][\w-]*)/g)].map(([, name]) => name),
    ),
  );
  const created = new Set(
    [...html.matchAll(/class="([^"]*)"/g)].flatMap(([, names]) => names.split(/\s+/)),
  );
  // JS-ben létrehozott osztály: a név a kereső szelektor „.” előtagja nélkül áll
  const isCreatedInJs = (name) => new RegExp(`['"\`\\s]${name}(?![\\w-])`).test(sources);
  const missing = [...searched].filter((name) => !created.has(name) && !isCreatedInJs(name));
  assert.deepEqual(missing, []);
});
