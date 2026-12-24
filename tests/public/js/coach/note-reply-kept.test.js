/** Az edzői részletnézet háttér-frissítése nem rajzolja újra a megjegyzéseket,
    amíg félkész válasz áll valamelyikben (H8); másik sportolónál viszont igen. */

import assert from 'node:assert/strict';
import test from 'node:test';

import { elementFor, installFakeDom } from '../fake-dom.js';

installFakeDom();
globalThis.Option = class {};
const realSetInterval = globalThis.setInterval;
globalThis.setInterval = (fn, ms) => realSetInterval(fn, ms).unref();
globalThis.fetch = async () => Response.json([]);

const athlete = (linkId) => ({
  linkId,
  username: 's',
  name: 'S',
  goal: null,
  confidence: 'low',
  adherenceDetail: null,
  rating: null,
  streak: 0,
  weekly: '0/0',
  recent: [],
  unread: 0,
  nutritionGoal: { calories: 2900, protein: 170, source: 'default', waterMl: null },
  meals: [],
  lastFeedback: null,
  exerciseNotes: [],
});

const { setupAthleteDetail } = await import('../../../../public/js/coach/coach.js');
const detail = setupAthleteDetail({});
const list = elementFor('[data-modal-note-list]');
let drawn = 0;
list.replaceChildren = () => {
  drawn += 1;
};

test('félkész válasz mellett a frissítés nem rajzol újra', () => {
  detail.open(athlete(1));
  drawn = 0;
  detail.sync([athlete(1)]);
  assert.equal(drawn, 1, 'üres mezőkkel frissül');
  list.querySelectorAll = () => [{ value: 'félkész válasz' }];
  detail.sync([athlete(1)]);
  assert.equal(drawn, 1, 'félkész válasszal nem');
  detail.open(athlete(2));
  assert.equal(drawn, 2, 'másik sportolónál igen');
});
