import assert from 'node:assert/strict';
import test from 'node:test';
const { advise, missing, movable, sharedFirst } = await import('../src/features/trips/together.ts');
const { isStale } = await import('../src/lib/fresh.ts');
const iso = n => new Date(Date.now() + n * 86400e3).toISOString().slice(0, 10);
const trip = (id, from, more = {}) => ({ id, name: id, status: 'PLANNING', start_date: iso(from), end_date: iso(from + 2), timezone: 'Asia/Seoul', relation: 'couple', ...more });
const crew = (t, mates) => ({ trip: t, mates, data: {} });
const base = { trip: trip('mine', 5), mates: 0, crews: [], invitations: [], friends: 1, closed: [] };

test('초대가 먼저, 그다음 함께하는 다른 여행, 그다음 초대하기', () => {
  const shared = crew(trip('ours', 9), ['b']);
  assert.equal(advise({ ...base, crews: [shared], invitations: [{ id: 'i' }] }).kind, 'invited');
  assert.equal(advise({ ...base, crews: [shared] }).crew.trip.id, 'ours');
  assert.equal(advise(base).kind, 'alone');
  assert.equal(advise({ ...base, trip: undefined, invitations: [{ id: 'i' }] }).kind, 'invited');
});
test('함께 있거나, 혼자 여행이거나, 끝났거나, 닫았으면 말하지 않는다', () => {
  assert.equal(advise({ ...base, mates: 1, crews: [crew(trip('x', 1), ['b'])] }), null);
  assert.equal(advise({ ...base, trip: trip('mine', 5, { relation: 'solo' }) }), null);
  assert.equal(advise({ ...base, trip: trip('mine', -20) }), null);
  assert.equal(advise({ ...base, friends: 0 }), null);
  assert.equal(advise({ ...base, closed: ['alone:mine'] }), null);
});
test('함께하는 여행은 진행 중, 다음 여행 순서로 고른다', () => {
  assert.equal(sharedFirst([crew(trip('later', 9), ['b']), crew(trip('soon', 4), ['b']), crew(trip('solo', 1), [])]).trip.id, 'soon');
  assert.equal(sharedFirst([crew(trip('soon', 4), ['b']), crew(trip('now', -1, { status: 'ACTIVE' }), ['b'])]).trip.id, 'now');
  assert.equal(sharedFirst([crew(trip('old', -30), ['b'])]), null);
});
test('이미 있는 장소는 다시 가져오지 않는다', () => {
  const p = (id, name, lat, more = {}) => ({ id, name, label: null, lat, lng: 135.5, osm_ref: null, ...more });
  const there = [p('1', '성', 34.1), p('2', 'other', 34.2, { osm_ref: 'n1' })];
  assert.deepEqual(missing([p('a', '성', 34.1001), p('b', '성', 34.5), p('c', '탑', 34.9, { osm_ref: 'n1' }), p('d', '없음', null)], there).map(x => x.id), ['b']);
  assert.deepEqual(movable([{ id: 1, day: '2027-01-05' }, { id: 2, day: '2027-01-09' }, { id: 3, day: '2027-01-05', owner_id: 'me' }], { start_date: '2027-01-04', end_date: '2027-01-06' }).map(x => x.id), [1]);
});
test('배포로 사라진 파일 때문일 때만, 한 번만 새로고침한다', () => {
  assert.equal(isStale('Requiring unknown module "822".', 0, 1e6), true);
  assert.equal(isStale('Loading module https://x/login-1.js failed.', 990_000, 1e6), false);
  assert.equal(isStale('Cannot read properties of undefined', 0, 1e6), false);
});
