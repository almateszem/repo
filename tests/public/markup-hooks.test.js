// A felület kapcsolódási pontjainak őre: a JS id-k és data-attribútumok
// alapján találja meg az elemeket, ezért egyik sem tűnhet el észrevétlenül
// az oldalak átrendezésekor. A markup-hooks.json a redesign előtti állapot.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (relative) => readFileSync(new URL(relative, import.meta.url), 'utf8');

function extractHooks(html) {
  const withoutComments = html.replace(/<!--[\s\S]*?-->/g, '');
  const hooks = new Set();
  for (const [tag] of withoutComments.matchAll(/<[a-z][^>]*>/gi)) {
    for (const [, name, value] of tag.matchAll(/\s(id|data-[\w-]+)(?:="([^"]*)")?/g)) {
      hooks.add(value === undefined ? name : `${name}="${value}"`);
    }
  }
  return [...hooks].sort();
}

test('a main minden id-je és data-attribútuma megvan', () => {
  const expected = JSON.parse(read('./markup-hooks.json'));
  const current = new Set(extractHooks(read('../../public/index.html')));
  const missing = expected.filter((hook) => !current.has(hook));
  assert.deepEqual(missing, []);
});
