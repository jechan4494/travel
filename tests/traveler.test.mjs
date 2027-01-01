import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hintOf, nextClaim, resultLines, settledLines, stateOf } from '../src/features/traveler/words.ts';

const quest = (slot, xp, more = {}) => ({ slot, name: slot, description: '', xp, value: 0, goal: 1, done: false, verified: false, paid: false, swaps: 3, ...more });
const trip = (more = {}) => ({ phase: 'ACTIVE', home: true, ahead_km: null, ahead_xp: 0, km: null, verified: false, activities: 2, activities_needed: 2,
  placed: true, block: null, settled: false, earned: 0, all_bonus: 50, rows: [], stamps: [], xp: 0, level: 1, level_before: 1,
  quests: [quest('prep', 50), quest('explore', 100), quest('local', 75), quest('memory', 75)], ...more });
const done = [quest('prep', 50, { done: true }), quest('explore', 100, { done: true, paid: true }), quest('local', 75), quest('memory', 75)];

test('a quest is before, under way, done or collected', () => {
  assert.equal(stateOf(quest('prep', 50)).label, '진행 전');
  assert.equal(stateOf(quest('prep', 50, { value: 1, goal: 3 })).label, '진행 중 1/3');
  assert.equal(stateOf(quest('prep', 50, { done: true })).label, '완료');
  assert.equal(stateOf(quest('prep', 50, { done: true, paid: true })).label, '보상 받음');
});

test('only what is finished and not collected is offered, and never before the trip has begun', () => {
  assert.equal(nextClaim(trip()), null);
  assert.deepEqual(nextClaim(trip({ quests: done })), { label: '보상 받기 +50 XP', kind: 'quests' });
  assert.equal(nextClaim(trip({ quests: done, activities: 0 })), null);
  for (const phase of ['PLANNING', 'CANCELLED']) assert.equal(nextClaim(trip({ quests: done, phase })), null);
  for (const block of ['overlap', 'month', 'near', 'cancelled']) {
    assert.equal(nextClaim(trip({ quests: done, block })), null);
    assert.ok(hintOf(trip({ block })));
  }
});

test('an ended trip is settled once, and says what is missing', () => {
  assert.equal(nextClaim(trip({ phase: 'COMPLETED' })).kind, 'settle');
  assert.equal(nextClaim(trip({ phase: 'COMPLETED', settled: true })), null);
  assert.match(hintOf(trip({ phase: 'COMPLETED', activities: 1 })), /2개 이상/);
  assert.match(hintOf(trip({ phase: 'COMPLETED', placed: false })), /장소/);
  assert.equal(hintOf(trip({ phase: 'COMPLETED', settled: true })), null);
});

test('the settlement lists each reward with its amount', () => {
  assert.deepEqual(resultLines(trip({ km: 1157, rows: [{ kind: 'quest', delta: 50, label: 'a' }, { kind: 'quest', delta: 100, label: 'b' },
    { kind: 'distance', delta: 120, label: null }, { kind: 'city', delta: 50, label: '오사카' }], stamps: [{ id: 1, name: '오사카', country: '일본', verified: true }] })),
  ['퀘스트 2개 +150', '거리 · 1,157km +120', '새로운 도시 · 오사카 +50', '스탬프 오사카']);
});

test('what was collected before the end is not listed again as if it were new', () => {
  const quests = [{ kind: 'quest', delta: 300, label: 'a' }], city = { kind: 'city', delta: 50, label: '오사카' };
  const now = trip({ settled: true, earned: 350, rows: [...quests, city] });
  assert.deepEqual(settledLines(trip({ rows: quests }), now), ['새로운 도시 · 오사카 +50', '이번 원정 합계 350 XP']);
  assert.deepEqual(settledLines(trip(), now), ['퀘스트 1개 +300', '새로운 도시 · 오사카 +50']);
});
