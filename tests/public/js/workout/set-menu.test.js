// A szett törlése a szettszám lenyílójában él, nem külön oszlopban.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../../../../public/index.html', import.meta.url), 'utf8');
const template = html.match(/<template id="tpl-set-row">[\s\S]*?<\/template>/)[0];

test('a szett törlése a szett-típus lenyílójának opciója', () => {
  const menu = template.match(/<div\s[^>]*wk-set-type-menu[\s\S]*?<\/div>/)[0];
  const remove = menu.match(/<button[^>]*wk-set-remove[^>]*>/)?.[0] ?? '';
  assert.match(remove, /role="option"/);
});
