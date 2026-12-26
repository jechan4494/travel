import test from 'node:test';
import assert from 'node:assert/strict';
import { DISCOVERY, bookOrder, discover, dishOf, edgePoint, finishLine, kindFor, markerOf, proximity, quickTitle, rowsOf,
  speedOf, todayProgress, trackerOrder } from '../src/features/world/quest-flow.ts';
import { dayPlan, hourIn, nightsOf, stayFor, stayIdeas, tripDays } from '../src/features/world/stays.ts';

const ME = 'me', YOU = 'you';
const place = (id, lat, lng, category = 'sight') => ({ id, label: null, favorite: false, google_id: null, name: id, category, lat, lng,
  osm_ref: null, created_by: ME });
const quest = (id, saved_id, extra = {}) => ({ id, name: id, description: '', reward: 100, priority: 3, status: 'NOT_STARTED',
  revision: 1, kind: 'SUB', due: null, saved_id, category: 'visit', proof: 'auto', together: false, audience: 'all', ...extra });
const base = (quests, places, extra = {}) => ({ quests, places, visits: [], experiences: [], photos: [],
  members: [{ user_id: ME }, { user_id: YOU }], ...extra });
const here = [135.5010, 34.6687];

test('트래커: 고정 → 이동 중 → 오늘 → 가까운 순, 내 몫이 끝난 퀘스트는 빠짐', () => {
  const data = base([
    quest('far', 'p-far'), quest('near', 'p-near'), quest('today', 'p-far', { due: '2026-12-26' }),
    quest('moving', 'p-far', { status: 'IN_PROGRESS' }), quest('done', 'p-near', { status: 'COMPLETED' }),
    quest('mine-done', 'p-near', { together: true, done_by: [ME] }), quest('theirs', 'p-near', { audience: 'me', created_by: YOU }),
  ], [place('p-near', 34.6690, 135.5012), place('p-far', 34.6800, 135.5100)]);
  const rows = rowsOf(data, ME, here);
  assert.deepEqual(trackerOrder(rows, null, '2026-12-26').map(r => r.quest.id), ['moving', 'today', 'near', 'far']);
  assert.deepEqual(trackerOrder(rows, 'far', '2026-12-26').map(r => r.quest.id)[0], 'far');
  assert.ok(rows.find(r => r.quest.id === 'near').distance < 50);
});

test('오늘의 진행률: 오늘 퀘스트가 있으면 오늘만, 보류는 빼고', () => {
  const qs = [{ status: 'COMPLETED', due: 'd' }, { status: 'NOT_STARTED', due: 'd' }, { status: 'SKIPPED', due: 'd' }, { status: 'COMPLETED', due: null }];
  assert.deepEqual(todayProgress(qs, 'd'), { done: 1, total: 2, today: true });
  assert.deepEqual(todayProgress(qs, 'x'), { done: 2, total: 3, today: false });
});

test('근처 발견: 단계별로 한 번씩, 쿨다운, 이동 중·부정확한 GPS는 조용히', () => {
  assert.equal(proximity(600, 10, 150), null);
  assert.equal(proximity(450, 10, 150), 'near');
  assert.equal(proximity(90, 10, 60), 'close');
  assert.equal(proximity(120, 10, 150), 'arrived');
  assert.equal(proximity(50, 300, 150), null, 'a rough reading says nothing');
  const data = base([quest('a', 'p', { due: 'd' })], [place('p', 34.6687, 135.5050)]);
  const heard = new Map();
  let rows = rowsOf(data, ME, here);
  const first = discover(rows, heard, 0, 10, 100, 1, 'd');
  assert.equal(first?.stage, 'near');
  heard.set('a', { stage: first.stage, at: 0 });
  assert.equal(discover(rows, heard, 1000, 10, 100, 1, 'd'), null, 'same stage again stays quiet');
  assert.equal(discover(rows, heard, 1000, 10, 100, 12, 'd'), null, 'nothing while driving');
  rows = rowsOf(data, ME, [135.5049, 34.6687]);
  assert.equal(discover(rows, heard, 2000, 10, 100, 1, 'd')?.stage, 'arrived', 'a closer stage is new');
  heard.set('a', { stage: 'arrived', at: 2000 });
  rows = rowsOf(data, ME, here);
  assert.equal(discover(rows, heard, 3000, 10, 100, 1, 'd'), null, 'walking back out is quiet');
  assert.equal(discover(rows, heard, 2000 + DISCOVERY.cooldown + 1, 10, 100, 1, 'd')?.stage, 'near', 'after the cooldown it may speak');
  assert.equal(speedOf(null, { point: here, at: 0 }), null);
  assert.ok(Math.abs(speedOf({ point: here, at: 0 }, { point: [135.5010, 34.6696], at: 10000 }) - 10) < 0.5);
});

test('지도 마커: 추적 > 완료 가능 > 새 퀘스트 > 사진/음식 > 목적지, 모두 끝나면 체크', () => {
  const data = base([quest('a', 'p', { category: 'photo' }), quest('b', 'p', { category: 'food' })], [place('p', 34.6687, 135.5010)]);
  const rows = rowsOf(data, ME, here);
  assert.equal(markerOf(rows, 'a', new Set(), data, ME), 'tracked');
  assert.equal(markerOf(rows, null, new Set(), data, ME), 'new');
  assert.equal(markerOf(rows, null, new Set(['a', 'b']), data, ME), 'photo');
  const arrived = { ...data, visits: [{ id: 'v', saved_id: 'p', user_id: ME, manual: false, simulated: false, memo: '', created_at: '' }],
    quests: [quest('c', 'p', { category: 'visit' })] };
  assert.equal(markerOf(rowsOf(arrived, ME, here), null, new Set(['c']), arrived, ME), 'ready');
  const finished = base([quest('d', 'p', { status: 'COMPLETED' })], data.places);
  assert.equal(markerOf(rowsOf(finished, ME, here), null, new Set(), finished, ME), 'done');
  assert.equal(markerOf([], null, new Set(), data, ME), null);
});

test('화면 밖 목적지: 가장자리 위치와 방향, 화면 안이면 없음', () => {
  const inset = { top: 100, right: 20, bottom: 200, left: 20 };
  assert.equal(edgePoint(400, 800, 200, 400, inset), null);
  const right = edgePoint(400, 800, 2000, 400 + 50, inset);
  assert.ok(right && Math.abs(right.x - 380) < 1 && Math.abs(right.angle) < 10);
  const up = edgePoint(400, 800, 200, -3000, inset);
  assert.ok(up && Math.abs(up.y - 100) < 1 && Math.abs(up.angle + 90) < 1);
});

test('빠른 퀘스트 제목: 장소 이름으로 바로 채움', () => {
  assert.equal(dishOf('긴자 스시 쿄'), '초밥');
  assert.equal(quickTitle('food', { name: '긴자 스시 쿄', category: 'food' }), '긴자 스시 쿄에서 초밥 먹기');
  assert.equal(quickTitle('food', { name: '노구치타로 라멘', category: 'food' }), '노구치타로 라멘에서 라멘 먹기');
  assert.equal(quickTitle('food', { name: '블루보틀', category: 'cafe' }), '블루보틀에서 커피 마시기');
  assert.equal(quickTitle('food', { name: '어느 식당', category: 'food' }), '어느 식당에서 맛있는 음식 먹기');
  assert.equal(quickTitle('photo', { name: '도톤보리 글리코상' }), '도톤보리 글리코상에서 같이 사진 찍기');
  assert.equal(quickTitle('visit', { name: '난바 호텔', category: 'stay' }), '난바 호텔에 도착하기');
  assert.equal(quickTitle('photo', null), '함께 사진 찍기');
  assert.equal(kindFor('food'), 'food');
  assert.equal(kindFor('sight'), 'photo');
  assert.equal(finishLine('visit', true), '그 장소에 도착하면 완료');
  assert.equal(finishLine('free', false), '한 줄 기록을 남기면 완료');
});

test('퀘스트 일지 정렬: 지금 할 수 있는 것 먼저, 완료는 마지막', () => {
  const data = base([quest('done', null, { status: 'COMPLETED' }), quest('later', null), quest('today', null, { due: 'd' }),
    quest('moving', null, { status: 'IN_PROGRESS' }), quest('pin', null)], []);
  const rows = rowsOf(data, ME, null);
  assert.deepEqual(bookOrder(rows, new Set(['pin']), 'd').map(r => r.quest.id), ['pin', 'moving', 'today', 'later', 'done']);
});

test('묵을곳: 날짜별 숙소, 3박 4일 일정 제안, 당일치기', () => {
  const days = tripDays('2026-12-24', '2026-12-27');
  assert.equal(days.length, 4);
  assert.equal(nightsOf('2026-12-24', '2026-12-24'), 0);
  assert.equal(nightsOf('2026-12-24', '2026-12-27'), 3);
  const hotel = { id: 's1', saved_id: 'h', check_in: '2026-12-24', check_out: '2026-12-27', check_in_time: '15:00',
    check_out_time: '11:00', booking: null, memo: null, revision: 1 };
  assert.equal(stayFor([hotel], '2026-12-25')?.id, 's1');
  assert.equal(stayFor([hotel], '2026-12-27')?.id, 's1', 'check-out morning');
  const plan = dayPlan(days, [hotel], () => '호텔', { arrive: true, depart: true });
  assert.deepEqual(plan.map(d => d.steps.map(s => s.label).join(' → ')), [
    '공항 도착 → 호텔 체크인 → 여행 → 호텔 복귀',
    '호텔 출발 → 여행 → 호텔 복귀',
    '호텔 출발 → 여행 → 호텔 복귀',
    '호텔 체크아웃 → 공항 이동',
  ]);
  // Two hotels: the second night moves.
  const a = { ...hotel, id: 'a', check_out: '2026-12-25' }, b = { ...hotel, id: 'b', check_in: '2026-12-25' };
  const moved = dayPlan(days, [a, b], s => s?.id === 'a' ? 'A' : 'B', { arrive: false, depart: false });
  assert.equal(moved[1].steps.map(s => s.label).join(' → '), 'A 체크아웃 → B 체크인 → 여행 → B 복귀');
  assert.equal(moved[3].steps.map(s => s.label).join(' → '), 'B 체크아웃 → 여행');
  assert.deepEqual(dayPlan(['2026-12-24'], [], () => '', { arrive: false, depart: false })[0].steps.map(s => s.kind), ['explore']);
  const ideas = stayIdeas(days, hotel);
  assert.equal(ideas.length, 7);
  assert.equal(ideas.find(i => i.key === 'checkout').day, '2026-12-27');
  assert.equal(ideas.find(i => i.key === 'depart').day, '2026-12-25');
  assert.ok(hourIn('Asia/Tokyo') >= 0 && hourIn('Asia/Tokyo') < 24);
  assert.equal(hourIn('Not/AZone'), null);
});
