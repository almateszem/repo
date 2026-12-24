/**
 * Podium — a program mentése után a mai edzés is frissül (H6)
 * --------------------------------------------------------------------------
 * Az aktív program átírása (pl. több szett) korábban csak az oldal
 * újratöltése után jelent meg az Edzés oldalon; a heti tervnél azonnal.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { elementFor, installFakeDom } from '../fake-dom.js';

installFakeDom();
globalThis.location = { hash: '' };
let saveStatus = 201;
globalThis.fetch = async (url, init = {}) => {
  if (init.method === 'POST')
    return saveStatus === 201
      ? Response.json({ id: 7 }, { status: 201 })
      : Response.json({ error: 'hiba' }, { status: saveStatus });
  if (String(url).includes('/context'))
    return Response.json({ trainingMaxes: {}, oneRms: {}, bodyweight: null, defaultSteps: {} });
  return Response.json([]);
};

const { hooks } = await import('../../../../public/js/shared/page-hooks.js');
const { setupProgramBuilder } = await import('../../../../public/js/program/program-builder.js');
let refreshed = 0;
hooks.activePlanChanged = async () => {
  refreshed += 1;
};
const builder = setupProgramBuilder(async () => true);
const save = () => elementFor('[data-action="save-program"]').listeners.click[0]();

test('a program mentése után a mai edzés újratöltődik', async () => {
  builder.startNew();
  refreshed = 0;
  await save();
  assert.equal(refreshed, 1);
});

test('sikertelen mentés után nem töltődik újra semmi', async () => {
  builder.startNew();
  refreshed = 0;
  saveStatus = 400;
  await save();
  assert.equal(refreshed, 0);
});
