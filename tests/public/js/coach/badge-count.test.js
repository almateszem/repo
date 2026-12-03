import test from 'node:test';
import assert from 'node:assert/strict';

import { coachBadgeCounts } from '../../../../public/js/coach/badge-count.js';

test('edzői kapcsolat nélkül minden jelvény nulla', () => {
  const none = { coach: null, invites: [] };
  assert.deepEqual(coachBadgeCounts(none, { athletes: [] }), { client: 0, manager: 0, total: 0 });
});

test('a fejléc jelvénye a két nézet jelvényének összege', () => {
  const data = { coach: { unread: 2 }, invites: [{}], planOffers: [{}] };
  const panel = { athletes: [{ unread: 3 }, { unread: 0 }] };
  assert.deepEqual(coachBadgeCounts(data, panel), { client: 4, manager: 3, total: 7 });
});
