import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nextStep, prepare, preparing } from '../src/features/world/prepare.ts';
import { mateLocation, myLocation } from '../src/features/world/location-state.ts';

const fresh = { nights: 3, staysKept: true, stays: 0, open: 3, places: 0, quests: 0, owner: true, mates: 0, solo: false };
const ids = steps => steps.map(s => s.id);
test('a new trip is prepared in order: 묵을곳, place, quest, mates', () => {
  assert.deepEqual(ids(prepare(fresh)), ['stay', 'place', 'quest', 'invite']);
  assert.equal(nextStep(prepare(fresh)).id, 'stay');
  assert.equal(nextStep(prepare({ ...fresh, stays: 1, open: 0 })).id, 'place');
  assert.equal(nextStep(prepare({ ...fresh, stays: 1, open: 0, places: 1, quests: 1 })).id, 'invite');
  assert.equal(nextStep(prepare({ ...fresh, stays: 1, open: 0, places: 1, quests: 1, mates: 1 })), null);
});
test('only what the trip needs is asked for', () => {
  assert.deepEqual(ids(prepare({ ...fresh, nights: 0, open: 0 })), ['place', 'quest', 'invite']);
  assert.deepEqual(ids(prepare({ ...fresh, solo: true })), ['stay', 'place', 'quest']);
  assert.deepEqual(ids(prepare({ ...fresh, owner: false })), ['stay', 'place', 'quest'], 'only the owner can invite');
  assert.deepEqual(ids(prepare({ ...fresh, staysKept: false })), ['place', 'quest', 'invite']);
});
test('a step put off is passed, never marked done, and nights left open are said', () => {
  const steps = prepare(fresh, ['stay']);
  assert.equal(nextStep(steps).id, 'place');
  assert.equal(steps[0].done, false);
  assert.match(prepare({ ...fresh, stays: 1, open: 2 })[0].title, /2박/);
});
test('on the way preparing leads only while there is nothing to do', () => {
  const steps = prepare(fresh);
  assert.equal(preparing('PLANNING', steps, 5), true);
  assert.equal(preparing('ACTIVE', steps, 0), true);
  assert.equal(preparing('ACTIVE', steps, 1), false);
  assert.equal(preparing('COMPLETED', steps, 0), false);
});

const mine = { phase: 'ACTIVE', mates: 1, sharing: true, hidden: false, gps: 'on', offline: false, accuracy: 12 };
const id = changes => myLocation({ ...mine, ...changes }).id;
test('my position: one state for consent, GPS and connection', () => {
  assert.equal(id({}), 'sharing');
  assert.equal(id({ sharing: false }), 'off');
  assert.equal(id({ gps: 'off' }), 'paused');
  assert.equal(id({ gps: 'denied' }), 'blocked');
  assert.equal(id({ gps: 'asking' }), 'asking');
  assert.equal(id({ gps: 'weak' }), 'weak');
  assert.equal(id({ accuracy: 900 }), 'weak');
  assert.equal(id({ offline: true }), 'offline');
  assert.equal(id({ sharing: false, hidden: true }), 'hidden');
  assert.equal(id({ phase: 'PLANNING', gps: 'off' }), 'planning');
  assert.equal(id({ phase: 'COMPLETED' }), 'ended');
});
test('"sharing" is never claimed unless positions really go out, and every problem has a reason', () => {
  for (const gps of ['off', 'asking', 'weak', 'denied', 'unavailable', 'insecure', 'unsupported', 'on']) for (const sharing of [true, false]) for (const offline of [true, false]) {
    const now = myLocation({ ...mine, gps, sharing, offline });
    if (now.id === 'sharing') assert.ok(gps === 'on' && sharing && !offline);
    assert.ok(now.reason.length > 5 && now.label.length > 2);
    if (now.tone === 'problem' && !['insecure', 'unsupported'].includes(gps)) assert.ok(now.fix, gps + ' has a way out');
  }
});
test('a mate is live only when heard, and an old position says its age', () => {
  const now = Date.parse('2027-01-16T10:00:00Z');
  const at = { heard: null, spotAt: null, together: false };
  assert.deepEqual(mateLocation({ ...at, heard: now - 12_000 }, now), { tone: 'live', label: '실시간 · 12초 전' });
  assert.deepEqual(mateLocation({ ...at, spotAt: '2027-01-16T09:57:00Z' }, now), { tone: 'last', label: '마지막 위치 · 3분 전' });
  assert.equal(mateLocation({ ...at, together: true }, now).label, '같이 있어요');
  assert.equal(mateLocation(at, now).label, '위치 공유 안 함');
  assert.equal(mateLocation({ ...at, sharing: true }, now).label, '신호를 기다리는 중');
});
