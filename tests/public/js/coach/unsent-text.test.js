/** A félbehagyott szöveg az Edző oldalon: a chat-mező nem viheti át az egyik
    sportolónak írt üzenetet a másik szálába (H7), a gyakorlat-megjegyzés
    félkész válasza pedig háttér-frissítéskor nem veszhet el (H8). Bontott
    kapcsolat szálánál a hírfolyam a valódi okot írja (H10). */

import assert from 'node:assert/strict';
import test from 'node:test';

import { elementFor, installFakeDom } from '../fake-dom.js';

installFakeDom();
const realSetInterval = globalThis.setInterval;
globalThis.setInterval = (fn, ms) => realSetInterval(fn, ms).unref();
console.error = () => {};
let status = 200;
globalThis.fetch = async () =>
  status === 200
    ? Response.json({ messages: [], unread: 0 })
    : Response.json({ error: 'Nincs ilyen beszélgetés.' }, { status });

const { createChatController } = await import('../../../../public/js/coach/chat.js');
const { hasUnsentReply } = await import('../../../../public/js/workout/exercise-notes.js');

let linkId = 1;
const input = elementFor('#uzenet');
const form = elementFor('#urlap');
const feed = elementFor('#szal');
form.reset = () => {
  input.value = '';
};
const chat = createChatController({ feed, form, input, getLinkId: () => linkId });

test('másik beszélgetésre váltva a félbehagyott üzenet nem megy át', () => {
  chat.reset();
  input.value = 'Bizalmas az elsőnek';
  linkId = null; // a nézet bezárása
  chat.reset();
  linkId = 2;
  chat.reset();
  assert.equal(input.value, '');
});

test('ugyanabba a beszélgetésbe visszatérve a félbehagyott üzenet megmarad', () => {
  linkId = 2;
  chat.reset();
  input.value = 'folytatom';
  linkId = null;
  chat.reset();
  linkId = 2;
  chat.reset();
  assert.equal(input.value, 'folytatom');
});

test('bontott kapcsolatnál a szál a kapcsolat megszűnését írja', async () => {
  status = 404;
  await chat.load();
  assert.match(feed.children[0].textContent, /kapcsolat már nem él/);
  status = 503;
  await chat.load();
  assert.match(feed.children[0].textContent, /most nem tölthetők be/);
});

test('félkész válasznak számít a beírt szöveg és az aktív mező is', () => {
  const list = (values, focused = false) => ({
    contains: () => focused,
    querySelectorAll: () => values.map((value) => ({ value })),
  });
  assert.equal(hasUnsentReply(list(['', ''])), false);
  assert.equal(hasUnsentReply(list(['', 'félkész'])), true);
  assert.equal(hasUnsentReply(list([''], true)), true);
});

test('a késve megérkező küldés nem törli a másik beszélgetésbe írtat', async () => {
  let answer;
  globalThis.fetch = () => new Promise((resolve) => (answer = resolve));
  linkId = 1;
  chat.reset();
  input.value = 'az elsőnek';
  form.dispatch('submit');
  linkId = 2;
  chat.reset();
  input.value = 'a másodiknak írom';
  answer(Response.json({ id: 1, text: 'az elsőnek', mine: true }));
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(input.value, 'a másodiknak írom');
});
