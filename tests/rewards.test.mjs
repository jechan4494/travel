import assert from 'node:assert/strict';
import { test } from 'node:test';
import { joinRewards } from '../src/features/world/game.ts';

const quest = { title: '퀘스트 완료!', lines: ['강가에서 쉬기'], xp: 100, kind: 'quest' };
const badge = { title: '배지 획득!', lines: ['첫 기록'], kind: 'badge' };
test('a badge that comes with a finished quest never hides it, whichever is first', () => {
  for (const [a, b] of [[quest, badge], [badge, quest]]) {
    const card = joinRewards(a, b);
    assert.equal(card.title, '퀘스트 완료!');
    assert.equal(card.xp, 100);
    assert.deepEqual(card.lines, ['강가에서 쉬기', '배지 · 첫 기록']);
  }
  assert.equal(joinRewards(quest, { title: '여행 레벨 업!', lines: ['Lv.1 → Lv.2'], levelUp: true, kind: 'level' }).levelUp, true);
  assert.equal(joinRewards(quest, { ...quest, title: '도착!', kind: 'arrive' }).title, '도착!');
});

test('my own XP and a badge at one moment are one card, and the XP is not lost', () => {
  const xp = { title: '원정 퀘스트 완료!', lines: ['네온의 도시 +100 XP'], xp: 150, unit: 'XP', kind: 'level' }, badge = { title: '배지 획득!', lines: ['첫 방문'], kind: 'badge' };
  for (const [a, b] of [[xp, badge], [badge, xp]]) {
    const card = joinRewards(a, b);
    assert.equal(card.title, '원정 퀘스트 완료!'); assert.equal(card.xp, 150); assert.deepEqual(card.lines, ['네온의 도시 +100 XP', '배지 · 첫 방문']);
  }
});
