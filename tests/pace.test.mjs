import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { pace } from '../src/features/world/pace.ts';

test('a second of 60 frames is drawn about 30 times and ends on the last frame', () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  const seen = [], p = pace(v => seen.push(v), 33);
  for (let i = 0; i < 60; i++) { p.push(i); mock.timers.tick(16); }
  mock.timers.tick(100);
  assert.ok(seen.length <= 31 && seen.length >= 18, String(seen.length));
  assert.equal(seen[0], 0); assert.equal(seen.at(-1), 59);
  p.push(60); p.push(61); p.stop(); mock.timers.tick(100);
  assert.equal(seen.at(-1), 60);
  mock.timers.reset();
});
