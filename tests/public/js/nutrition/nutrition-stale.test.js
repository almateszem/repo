/** A Táplálkozás oldal másolatai: a máshol (Edző oldal, másik eszköz)
    naplózott étel a listában is megjelenik (H11), a törölt saját étel a
    „Legutóbbiak" közül is kikerül (H12). */

import assert from 'node:assert/strict';
import test from 'node:test';

import { elementFor, installFakeDom } from '../fake-dom.js';

installFakeDom();
globalThis.IntersectionObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const calls = [];
globalThis.fetch = async (url, init = {}) => {
  calls.push(`${init.method ?? 'GET'} ${url}`);
  if (url === '/api/nutrition') {
    const goal = { calories: 2200, protein: 120, source: 'default', locked: false };
    return Response.json({ intake: 0, protein: 0, carbs: 0, fat: 0, goal });
  }
  if (url.startsWith('/api/foods')) return Response.json({ items: [], total: 0 });
  return Response.json([]);
};
elementFor('[data-list="foods"]');

const { hooks } = await import('../../../../public/js/shared/page-hooks.js');
const { setupNutrition } = await import('../../../../public/js/nutrition/nutrition.js');
const nutrition = await setupNutrition({ open() {} });

test('az oldal frissítése a mai napló listáját is újratölti', async () => {
  calls.length = 0;
  await hooks.refreshCoachMeals();
  assert.ok(calls.includes('GET /api/nutrition'), calls.join(', '));
  assert.ok(calls.includes('GET /api/nutrition/log'), calls.join(', '));
});

test('saját étel felvétele vagy törlése után a „Legutóbbiak" is frissül', async () => {
  calls.length = 0;
  await nutrition.refreshFoods();
  assert.ok(calls.includes('GET /api/nutrition/recent'), calls.join(', '));
});
