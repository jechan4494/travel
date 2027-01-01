import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canFinish, canStart, hintOf, homeLine, missing, newsOf, nextAction, previewLines, resultLines, shareLine, stateOf } from '../src/features/traveler/words.ts';

const quest = (slot, xp, more = {}) => ({ slot, template: slot, name: slot, description: '', xp, done: false, verified: false, reward: 'none', ready: null, options: [], ...more });
const sum = (more = {}) => ({ lines: [], total: 0, paid: 0, due: 0, km: null, verified: false, activities: 2, activities_needed: 2, visits: 1, ready: true, block: null, ...more });
const trip = (more = {}) => ({ id: 'e', name: '여행', country: '일본', city: '오사카', theme: null, mate: false, met: true, home_name: null, phase: 'ACTIVE', state: 'started', open: true, home: 'set', ahead_km: null, ahead_xp: 0, all_bonus: 50, settlement: sum(),
  earned: 0, rows: [], stamps: [], xp: 0, level: 1, quests: [quest('prep', 50), quest('explore', 100), quest('local', 75), quest('memory', 75)], ...more });

test('a quest is before, done and waiting, or paid', () => {
  assert.equal(stateOf(quest('prep', 50)).label, '진행 전');
  assert.match(stateOf(quest('prep', 50, { done: true, reward: 'pending' })).label, /첫 활동/);
  assert.equal(stateOf(quest('prep', 50, { done: true, reward: 'paid' })).label, '보상 받음');
  // Done on a trip that earns nothing: never said to be on its way.
  assert.equal(stateOf(quest('prep', 50, { done: true })).label, '완료');
});

test('an expedition begins and ends by its own state, not the trip alone', () => {
  assert.ok(canStart(trip({ state: 'startable' }))); assert.ok(!canStart(trip({ state: 'waiting', phase: 'PLANNING' }))); assert.ok(!canStart(trip()));
  assert.ok(canFinish(trip())); assert.ok(canFinish(trip({ phase: 'COMPLETED' })));
  assert.ok(!canFinish(trip({ settlement: sum({ activities: 0 }) })));
  for (const state of ['waiting', 'startable', 'ended', 'settled']) assert.ok(!canFinish(trip({ state })));
});

test('what holds rewards back is said, and home only while it can still matter', () => {
  for (const block of ['overlap', 'month', 'near', 'cancelled']) assert.ok(hintOf(trip({ settlement: sum({ block }) })));
  assert.equal(hintOf(trip({ state: 'settled' })), null);
  assert.match(homeLine(trip({ home: 'none' })), /첫 활동 전에/);
  assert.match(homeLine(trip({ home: 'missed' })), /거리 보상이 없어요/);
  assert.match(homeLine(trip({ ahead_km: 823, ahead_xp: 300 })), /823km.*\+300 XP/);
  assert.equal(homeLine(trip({ state: 'settled', home: 'missed' })), null);
});

test('what is missing for the settlement', () => {
  assert.equal(missing(sum()), null);
  assert.equal(missing(sum({ ready: false, activities: 1 })), '활동 1/2개');
  assert.equal(missing(sum({ ready: false, visits: 0 })), '장소가 있는 활동 0/1개');
});

test('the preview and the result say the same', () => {
  const rows = [['quest', 50, 'a'], ['quest', 100, 'b'], ['all', 50, '퀘스트 모두 완료'], ['distance', 300, '원정 거리'], ['city', 50, '오사카'], ['country', 100, '일본']];
  const lines = ['퀘스트 2개 +150', '퀘스트 모두 완료 +50', '원정 거리 823km +300', '새로운 도시 · 오사카 +50', '새로운 나라 · 일본 +100'];
  assert.deepEqual(resultLines(rows.map(([kind, delta, label]) => ({ kind, delta, label })), 823), lines);
  assert.deepEqual(previewLines(sum({ km: 823, lines: rows.map(([kind, amount, label]) => ({ kind, amount, label, key: kind + label })) })), lines);
});

test('news is one popup, with every level gained in it', () => {
  const one = newsOf({ entry: 2, xp: 150, level_before: 1, rows: [{ kind: 'quest', delta: 100, label: '네온의 도시' }, { kind: 'quest', delta: 50, label: '여행 준비' }] }, 2);
  assert.deepEqual(one, { title: '원정 퀘스트 완료!', settled: false, grown: true, lines: ['네온의 도시 +100 XP', '여행 준비 +50 XP', '여행자 Lv.1 → Lv.2'] });
  const end = newsOf({ entry: 9, xp: 500, level_before: 3, rows: [{ kind: 'distance', delta: 500, label: '원정 거리' }] }, 5);
  assert.equal(end.title, '원정 완료!'); assert.equal(end.lines.at(-1), '여행자 Lv.3 → Lv.5');
});

test('the home card offers one next step for every state', () => {
  const all = [quest('prep', 50, { done: true })];
  const view = more => nextAction(trip(more)).view;
  assert.equal(view({ state: 'waiting', phase: 'PLANNING' }), 'quests');
  assert.equal(view({ state: 'startable' }), 'start');
  assert.equal(view({}), 'quests');
  assert.equal(view({ quests: all }), 'settle');
  assert.equal(view({ phase: 'COMPLETED' }), 'settle');
  assert.equal(view({ phase: 'COMPLETED', settlement: sum({ activities: 0 }) }), 'quests');
  for (const state of ['ended', 'settled']) assert.equal(view({ state }), 'result');
});

test('what is shared never tells how far from home it was', () => {
  const line = shareLine(trip({ state: 'settled', level: 5, home_name: '서울', ahead_km: 829, settlement: sum({ km: 829 }), rows: [{ kind: 'distance', delta: 300, label: '원정 거리' }],
    stamps: [{ kind: 'city', code: 'JP', name: '오사카', country: '일본', verified: true }] }));
  assert.match(line, /오사카 원정/); assert.match(line, /Lv\.5/); assert.doesNotMatch(line, /829|km|서울|300/);
});
