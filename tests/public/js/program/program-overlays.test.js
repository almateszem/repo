/** A program saját ablakai (aktiválás, képletkészítő) úgy viselkednek, mint a
    többi modál: nyitott ablaknak számítanak (a gyorsbillentyűk nem váltanak
    oldalt), Escape-re és oldalváltásra bezárulnak (H19). */

import assert from 'node:assert/strict';
import test from 'node:test';

import { installFakeDom } from '../fake-dom.js';

installFakeDom();
const listeners = { document: new Map(), window: new Map() };
for (const [name, map] of Object.entries(listeners)) {
  globalThis[name].addEventListener = (type, fn) => map.set(fn, type);
  globalThis[name].removeEventListener = (type, fn) => map.delete(fn);
}
const fire = (name, type, event = {}) =>
  [...listeners[name]].filter(([, t]) => t === type).forEach(([fn]) => fn(event));
let overlay = null;
globalThis.document.body.append = (el) => {
  overlay = el;
  el.remove = () => {
    overlay = null;
  };
};
globalThis.fetch = async (url) =>
  String(url).endsWith('/activation')
    ? Response.json({ trainingMaxes: [], oneRms: [] })
    : Response.json({ plan: { name: 'P' }, trainingMaxes: {} });

const { openFormulaWindow } = await import('../../../../public/js/program/formula-window.js');
const { programCardActions } = await import('../../../../public/js/program/program-run.js');

const OPENERS = {
  aktiválás: async () => {
    const [button] = programCardActions({ id: 1, active: false }, {}).children;
    button.dispatch('click');
    await new Promise((resolve) => setTimeout(resolve, 20));
  },
  képletkészítő: async () =>
    openFormulaWindow({ title: 'T', formula: null, where: 'set', preview: () => '' }),
};

for (const [name, open] of Object.entries(OPENERS)) {
  test(`${name}: nyitott modálnak látszik, Escape és oldalváltás bezárja`, async () => {
    await open();
    assert.match(overlay.className, /\bis-open\b/);
    fire('document', 'keydown', { key: 'Escape' });
    assert.equal(overlay, null, 'Escape');
    await open();
    assert.ok(overlay);
    fire('window', 'hashchange');
    assert.equal(overlay, null, 'oldalváltás');
  });
}
