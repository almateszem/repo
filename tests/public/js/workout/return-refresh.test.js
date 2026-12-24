/** Két eszköz, ugyanaz a fiók: a nyitva hagyott lap visszatéréskor átveszi a
    máshol frissebb naplót — különben az első érintése a régi állapottal írná
    felül a másikon kipipált szetteket. El nem mentett munkát sosem cserél le. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { createReturnRefresh } from '../../../../public/js/workout/return-refresh.js';

const day = (done, weight = '60') => ({
  name: 'Mell nap',
  exercises: [{ name: 'Fekvenyomás', sets: [{ reps: '8', weight, done }] }],
});

function setup({ local, server, synced = true }) {
  const replaced = [];
  const state = { local, synced };
  const refresh = createReturnRefresh({
    isSynced: () => state.synced,
    readCurrent: () => state.local,
    fetchTemplate: async () => {
      state.whileFetching?.();
      return server;
    },
    replace: (template) => replaced.push(template),
  });
  return { refresh, replaced, state };
}

test('a máshol kipipált szett visszatéréskor megjelenik', async () => {
  const server = { source: 'draft', ...day(true) };
  const { refresh, replaced } = setup({ local: day(false), server });
  await refresh();
  assert.deepEqual(replaced, [server]);
});

test('a máshol befejezett edzés nem marad befejezhető', async () => {
  const server = { source: 'plan', done: true, ...day(false) };
  const { refresh, replaced } = setup({ local: day(true), server });
  await refresh();
  assert.deepEqual(replaced, [server]);
  const free = setup({ local: day(true), server: null });
  await free.refresh();
  assert.deepEqual(free.replaced, [null]);
});

test('változatlan naplót nem rajzol újra', async () => {
  const { refresh, replaced } = setup({
    local: day(true),
    server: { source: 'draft', ...day(true) },
  });
  await refresh();
  assert.equal(replaced.length, 0);
  const empty = setup({ local: { name: '', exercises: [] }, server: null });
  await empty.refresh();
  assert.equal(empty.replaced.length, 0);
});

test('el nem mentett munkát nem cserél le — a lekérés közben kezdettet sem', async () => {
  const unsaved = setup({ local: day(true, '77'), server: day(false), synced: false });
  await unsaved.refresh();
  assert.equal(unsaved.replaced.length, 0);

  const midway = setup({ local: day(false), server: day(true) });
  midway.state.whileFetching = () => (midway.state.synced = false);
  await midway.refresh();
  assert.equal(midway.replaced.length, 0);
});
