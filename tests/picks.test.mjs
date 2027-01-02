import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ahead, halfHours, isTime, tripClock, wheelStart } from '../src/features/trips/picks.ts';

test('지난 날은 고를 수 없고 오늘부터 고를 수 있다', () => {
  const days = ['2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04'];
  assert.deepEqual(days.filter(d => ahead(d, '2027-01-02')), days.slice(2));
});

test('시간은 30분 간격이고, 오늘은 남은 시간만 나온다', () => {
  assert.equal(halfHours().length, 48);
  assert.ok(halfHours().every(isTime));
  assert.equal(halfHours('13:01')[0], '13:30');
  assert.equal(halfHours('13:30')[0], '13:30');
  assert.deepEqual(halfHours('23:45'), ['23:30']);
});

test('휠은 정해 둔 시간의 30분 칸에서 시작하고, 지난 시간이면 남은 첫 칸에서 시작한다', () => {
  assert.equal(wheelStart('14:37'), '14:30');
  assert.equal(wheelStart('10:00', '15:10'), '15:30');
  assert.equal(wheelStart(''), '00:00');
});

test('여행지의 시계를 쓴다', () => {
  assert.equal(tripClock('Asia/Tokyo', new Date('2027-01-02T15:05:00Z')), '00:05');
  assert.equal(tripClock('Europe/Paris', new Date('2027-01-02T15:05:00Z')), '16:05');
});
