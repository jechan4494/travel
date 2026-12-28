import assert from 'node:assert/strict';
import { test } from 'node:test';
import { byDay } from '../src/features/world/quests.ts';

test('no open quest is left out, whatever its date', () => {
  const q = (id, due) => ({ id, due }), all = [q('today', '2026-12-29'), q('none', null), q('tomorrow', '2026-12-30'), q('missed', '2026-12-28'), q('walking', '2026-12-30')];
  const groups = byDay(all, '2026-12-29', x => x.id === 'walking');
  assert.deepEqual(groups.map(g => [g.title, g.quests.map(x => x.id)]), [['오늘', ['today', 'walking']], ['언제든', ['none', 'missed']], ['다른 날', ['tomorrow']]]);
  assert.deepEqual(byDay([q('none', null)], '2026-12-29', () => false).map(g => g.title), ['언제든']);
});
