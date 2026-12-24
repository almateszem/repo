/** Erőfelmérés: ha a mentés sikerült, de a lista frissítése nem, az nem
    látszhat sikertelen mentésnek (H23). */

import assert from 'node:assert/strict';
import test from 'node:test';

import { elementFor, installFakeDom } from '../fake-dom.js';

installFakeDom();
console.error = () => {};
globalThis.Option = class {};
const created = [];
const realCreate = globalThis.document.createElement;
globalThis.document.createElement = (tag) => {
  const el = realCreate(tag);
  created.push(el);
  return el;
};
globalThis.fetch = async (url, init = {}) => {
  if (init.method === 'POST') return Response.json({ entries: [{ stored: true }] });
  throw new TypeError('Failed to fetch');
};

const { setupProfile } = await import('../../../../public/js/profile/profile.js');
await setupProfile();

test('a mentett felmérés sikernek látszik akkor is, ha a lista nem frissül', async () => {
  const form = elementFor('[data-form="strength-assessment"]');
  form.reset = () => {};
  elementFor('#pf-assess-exercise').value = 'Guggolás';
  created.length = 0;
  form.dispatch('submit');
  await new Promise((resolve) => setTimeout(resolve, 20));
  const texts = created.map((el) => el.textContent).filter(Boolean);
  assert.ok(texts.includes('Felmérés mentve'), texts.join(' | '));
});
