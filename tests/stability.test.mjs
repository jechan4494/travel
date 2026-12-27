import assert from 'node:assert/strict';
import test from 'node:test';
import { covered, revealBy, sheetHeights } from '../src/lib/keyboard-math.ts';
import { defaultTrip } from '../src/features/trips/model.ts';
import { stayQuest } from '../src/features/world/required.ts';

test('the keyboard takes its room exactly once', () => {
  assert.equal(covered(844, 844, 508), 336); // Drawn over the app: iOS, edge-to-edge Android, mobile browsers.
  assert.equal(covered(800, 500, 500), 0); // The system already shrank the app.
  assert.equal(covered(800, 520, 500), 20); // Shrunk, but not quite enough.
  assert.equal(covered(844, 844, 900), 0);
});
test('the sheet stands on the keyboard with room for a field', () => {
  const closed = sheetHeights(760, 55, 0, 150);
  assert.deepEqual(closed, { peek: 150, half: 395, full: 705 });
  const open = sheetHeights(760, 55, 250, 150);
  assert.equal(open.full, 455); // Same top edge as before.
  assert.equal(open.half, 340);
  const small = sheetHeights(480, 40, 260, 150); // A small phone: never taller than what is left.
  assert.ok(small.half <= small.full && small.full <= 480 - 40 - 260 + 1);
});
test('only a hidden field is scrolled into view', () => {
  const area = { y: 100, height: 300 };
  assert.equal(revealBy(area, { y: 200, height: 48 }), 0);
  assert.equal(revealBy(area, { y: 390, height: 48 }), 58);
  assert.equal(revealBy(area, { y: 90, height: 48 }), -30);
  assert.equal(revealBy(area, { y: 40, height: 44 }), 0); // The search box above the scroller.
  assert.equal(revealBy(area, { y: 300, height: 400 }), 180); // A long memo: its top stays visible.
});
test('an overnight trip has the required 묵을곳 quest, done when every night has a place', () => {
  const trip = { start_date: '2027-01-16', end_date: '2027-01-19' };
  assert.equal(stayQuest({ start_date: '2027-01-16', end_date: '2027-01-16' }, []), null);
  assert.deepEqual(stayQuest(trip, []), { name: '우리의 묵을곳 정하기', nights: 3, settled: 0, done: false, hint: '묵을곳을 정해 볼까요?' });
  const part = stayQuest(trip, [{ check_in: '2027-01-16', check_out: '2027-01-17' }]);
  assert.deepEqual([part.done, part.settled, part.hint], [false, 1, '묵을곳이 없는 밤 2박']);
  assert.equal(stayQuest(trip, [{ check_in: null, check_out: null }]).done, true);
  // Longer dates open it again.
  assert.equal(stayQuest({ ...trip, end_date: '2027-01-20' }, [{ check_in: '2027-01-16', check_out: '2027-01-19' }]).done, false);
});
test('without a choice on this device the trip under way opens, not the oldest', () => {
  const trip = (id, start_date, end_date) => ({ id, start_date, end_date, timezone: 'Asia/Seoul' });
  const old = trip('old', '2026-01-01', '2026-01-03'), now = trip('now', '2026-12-27', '2026-12-29'), next = trip('next', '2027-02-01', '2027-02-02');
  const at = trips => defaultTrip(trips, () => '2026-12-28')?.id;
  assert.equal(at([old, now, next]), 'now');
  assert.equal(at([old, next]), 'next');
  assert.equal(at([old]), 'old');
  assert.equal(at([]), undefined);
});
