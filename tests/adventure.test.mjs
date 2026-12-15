import test from 'node:test';
import assert from 'node:assert/strict';
import { level, progress } from '../src/features/gamification/rules.ts';
import { move } from '../src/features/itinerary/order.ts';
import { canVisit, distance } from '../src/features/checkin/distance.ts';
import { settle } from '../src/features/expenses/settle.ts';
import { cluster } from '../src/features/map/cluster.ts';

test('레벨 경계와 보상 취소', () => {
  assert.equal(level(499).rank, 1);
  assert.deepEqual(level(500), { rank: 2, points: 0, fraction: 0 });
  assert.equal(level(500 - 1).points, 499);
  assert.equal(level(-1).fraction, 0);
  assert.equal(level(1030).rank, 3);
});

test('빈 여행 및 일자별 진행률', () => {
  assert.equal(progress([]).percent, 0);
  assert.deepEqual(progress([true, false, true].map(done => ({ done }))),
    { done: 2, total: 3, percent: 67 });
});

test('같은 위치, 날짜 변경선, 지구 반대편 거리', () => {
  const point = longitude => ({ latitude: 0, longitude });
  assert.equal(distance(point(0), point(0)), 0);
  assert.ok(Math.abs(distance(point(179.999), point(-179.999)) - 222.39) < 0.1);
  assert.ok(Math.abs(distance(point(0), point(180)) - Math.PI * 6371000) < 0.01);
});

test('체크인 경계값과 부정확한 GPS', () => {
  assert.equal(canVisit(100, 8), true);
  assert.equal(canVisit(100.01, 8), false);
  for (const accuracy of [null, 120, -1, NaN]) assert.equal(canVisit(30, accuracy), false);
  assert.equal(canVisit(20, 21, 20), false);
  assert.equal(canVisit(350, 10, 500), true);
});

test('일정 순서 변경은 원본과 항목을 보존한다', () => {
  const order = [1, 2, 3];
  assert.deepEqual(move(order, 0, 2), [2, 3, 1]);
  assert.deepEqual(move(order, 2, -10), [3, 1, 2]);
  assert.deepEqual(move(order, 9, 0), order);
  assert.deepEqual(order, [1, 2, 3]);
});

test('마커는 확대 시 분리되며 총 개수를 보존한다', () => {
  const rows = [0.01, 0.02, 1].map(latitude => ({ location: { latitude, longitude: 0 } }));
  assert.equal(cluster(rows, 1).length, 2);
  assert.equal(cluster(rows, 0.01).length, 3);
  assert.equal(cluster(rows, 1).flatMap(g => g.group).length, rows.length);
});

test('정산은 지출 시점 멤버와 나머지 원까지 반영한다', () => {
  assert.deepEqual(settle([
    { participants: ['a', 'b', 'c'], user_id: 'a', krw: 100 },
    { participants: ['a', 'b'], user_id: 'b', krw: 50 },
  ]), [{ from: 'b', to: 'a', amount: 8 }, { from: 'c', to: 'a', amount: 33 }]);
  assert.throws(() => settle([{ participants: [], user_id: 'a', krw: 1 }]));
});

test('모든 멤버별 잔액은 정산 후 정확히 0원이다', () => {
  for (let count = 1; count <= 16; count++) {
    const ids = Array.from({ length: count }, (_, i) => String(i));
    const rows = ids.map((user_id, i) => ({ participants: ids, user_id, krw: 101 * (i + 1) }));
    const net = rows.map((row, i) => row.krw - rows.reduce((sum, e) =>
      sum + Math.floor(e.krw / count) + Number(i < e.krw % count), 0));
    for (const t of settle(rows)) {
      assert.ok(Number.isSafeInteger(t.amount) && t.amount > 0);
      net[+t.from] += t.amount;
      net[+t.to] -= t.amount;
    }
    assert.ok(net.every(n => n === 0));
  }
});
