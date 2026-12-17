import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ARRIVE_MS, JOY_MS, bearing, facing, glide, measure, metres, plan, sample, sideBySide, straight, walked }
  from '../src/features/world/motion.ts';
import { fromOsm, fromPhoton, fromTile, tileRef } from '../src/features/world/places.ts';
import { byDay, dex, doneQuests, lastSpot, openQuests, stamps, teamGoals, timeline } from '../src/features/world/dex.ts';
import { FRAMES, avatarOf, frameSvg, stripSvg } from '../src/features/world/characters.ts';

const dotonbori = [135.5013, 34.6687];
const namba = [135.5023, 34.6640];

test('캐릭터 이동: 거리, 방위, 보간', () => {
  assert.ok(Math.abs(metres(dotonbori, namba) - 532) < 10);
  assert.ok(Math.abs(bearing([0, 0], [0, 1]) - 0) < 1e-9);
  assert.ok(Math.abs(bearing([0, 0], [1, 0]) - 90) < 1e-6);
  const path = straight(dotonbori, namba, 10);
  assert.equal(path.length, 11);
  assert.deepEqual(path[0], dotonbori);
  assert.deepEqual(path[10], namba);
  const cum = measure(path);
  assert.ok(Math.abs(cum.at(-1) - metres(dotonbori, namba)) < 0.5);
  const half = walked(path, cum, cum.at(-1) / 2);
  assert.ok(Math.abs(metres(dotonbori, half.at(-1)) - cum.at(-1) / 2) < 1);
});

test('연출 이동은 걷기 → 도착 → 기쁨 → 대기 순서로 끝난다', () => {
  const journey = plan(straight(dotonbori, namba), 0);
  assert.ok(journey.duration >= 2500 && journey.duration <= 12000);
  assert.equal(journey.run, false);
  assert.equal(sample(journey, 0).pose, 'walk');
  assert.deepEqual(sample(journey, 0).point, dotonbori);
  const mid = sample(journey, journey.duration / 2);
  assert.ok(mid.progress > 0.4 && mid.progress < 0.6);
  const end = journey.duration;
  assert.deepEqual(sample(journey, end).point, namba);
  assert.equal(sample(journey, end + 10).pose, 'arrive');
  assert.equal(sample(journey, end + ARRIVE_MS + 10).pose, 'joy');
  assert.equal(sample(journey, end + ARRIVE_MS + JOY_MS + 1).pose, 'idle');
  assert.equal(sample(journey, end + ARRIVE_MS + JOY_MS + 1).done, true);
  // Long trips run and are capped.
  const far = plan(straight([135.5, 34.66], [135.53, 34.70]), 0);
  assert.equal(far.run, true);
  assert.equal(sample(far, 10).pose, 'run');
  assert.equal(far.duration, 12000);
});

test('실시간 GPS는 순간이동 없이 부드럽게 따라가고, 먼 점프는 즉시 반영한다', () => {
  const step = glide([0, 0], [0.001, 0], 100);
  assert.ok(step[0] > 0 && step[0] < 0.001);
  assert.deepEqual(glide([0, 0], [0.001, 0], 0), [0, 0]);
  assert.deepEqual(glide([0, 0], [1, 1], 16), [1, 1]);
});

test('두 캐릭터는 진행 방향의 양옆으로 나란히 선다', () => {
  assert.deepEqual(sideBySide(90, 0, 1), [0, 0]);
  const [a, b] = [sideBySide(0, 0, 2), sideBySide(0, 1, 2)];
  assert.equal(a[0], -b[0]);
  assert.equal(a[1], 0);
  assert.equal(facing(270), 'left');
  assert.equal(facing(90), 'right');
  assert.equal(facing(-45), 'left');
});

test('OSM 분류와 검색 결과 변환', () => {
  assert.equal(fromTile('restaurant'), 'food');
  assert.equal(fromTile('shop', 'bakery'), 'cafe');
  assert.equal(fromTile('unknown'), 'other');
  assert.equal(fromOsm('amenity', 'cafe'), 'cafe');
  assert.equal(fromOsm('tourism', 'attraction'), 'sight');
  assert.equal(fromOsm('tourism', 'hotel'), 'other');
  assert.equal(fromOsm('shop', 'watches'), 'shop');
  const row = fromPhoton({ geometry: { coordinates: dotonbori },
    properties: { name: ' 道頓堀 ', osm_type: 'N', osm_id: 4029007869, osm_key: 'place', osm_value: 'locality', city: '大阪市' } });
  assert.deepEqual({ ...row }, { name: '道頓堀', category: 'other', lng: dotonbori[0], lat: dotonbori[1],
    osm_ref: 'osm:N:4029007869', address: '大阪市' });
  assert.equal(fromPhoton({ geometry: { coordinates: dotonbori }, properties: {} }), null);
  assert.equal(fromPhoton({ properties: { name: 'x' } }), null);
  assert.equal(fromPhoton({ geometry: { coordinates: dotonbori }, properties: { name: 'x', osm_type: 'X', osm_id: 1 } }).osm_ref, null);
  // References always satisfy the server pattern.
  for (const ref of [tileRef(12, 'a', 1, 2), tileRef(undefined, '라멘 가게', 34.66871, -135.5), tileRef(-3, 'Big Camera!', 0, 0)]) {
    assert.match(ref, /^[A-Za-z0-9:._,-]{1,96}$/);
  }
});

const A = 'a0000000-0000-4000-8000-000000000001';
const B = 'b0000000-0000-4000-8000-000000000002';
const place = (id, extra = {}) => ({ id, label: null, favorite: false, google_id: null, name: id, category: 'food',
  lat: 34.66, lng: 135.5, osm_ref: null, created_by: A, ...extra });
const record = (id, extra = {}) => ({ id, created_at: '2026-12-20T00:00:00Z', user_id: A, saved_id: null, quest_id: null,
  kind: 'food', together: false, title: null, body: null, rating: null, amount: null, currency: null,
  visited_at: '2026-12-20T03:00:00Z', ...extra });
const data = {
  members: [{ user_id: A, nickname: '나', avatar: null }, { user_id: B, nickname: '너', avatar: null }],
  places: [place('p1'), place('p2', { category: 'sight', lat: 34.67 }), place('legacy', { lat: null, lng: null, google_id: 'g' })],
  visits: [
    { id: 'v1', created_at: '2026-12-20T01:00:00Z', user_id: A, saved_id: 'p1', memo: '', manual: true },
    { id: 'v2', created_at: '2026-12-20T01:05:00Z', user_id: B, saved_id: 'p1', memo: '', manual: false },
    { id: 'v3', created_at: '2026-12-20T05:00:00Z', user_id: A, saved_id: 'legacy', memo: '', manual: true },
  ],
  experiences: [
    record('e1', { saved_id: 'p1', title: '돈코츠 라멘', rating: 4, together: true, visited_at: '2026-12-20T02:00:00Z' }),
    record('e2', { saved_id: 'p2', kind: 'sight', title: '야경 보기', visited_at: '2026-12-20T04:00:00Z', user_id: B }),
    record('e3', { title: ' 돈코츠  라멘 ', rating: 5, visited_at: '2026-12-21T02:00:00Z' }),
  ],
  quests: [
    { id: 'q1', saved_id: 'p1', status: 'NOT_STARTED' }, { id: 'q2', saved_id: 'p1', status: 'IN_PROGRESS' },
    { id: 'q3', saved_id: 'p2', status: 'COMPLETED' }, { id: 'q4', saved_id: null, status: 'NOT_STARTED' },
  ],
};

test('스탬프와 도감은 실제 방문·기록에서 계산된다', () => {
  const s = stamps(data);
  assert.deepEqual(s.map(r => r.place.id), ['p1', 'p2', 'legacy']);
  assert.deepEqual(s[0].by, [A, B]);
  const food = dex(data.experiences, 'food');
  assert.equal(food.length, 1, '같은 메뉴는 한 항목으로 묶인다');
  assert.equal(food[0].count, 2);
  assert.equal(food[0].best, 5);
  assert.equal(food[0].first, '2026-12-20T02:00:00Z');
  assert.equal(dex(data.experiences, 'sight')[0].title, '야경 보기');
  assert.deepEqual([...openQuests(data)], [['p1', 2]]);
  assert.deepEqual([...doneQuests(data)], [['p2', 1]], '완료 퀘스트는 초록 체크 표시로');
});

test('공동 업적, 마지막 위치, 리플레이 타임라인', () => {
  const goals = Object.fromEntries(teamGoals(data).map(g => [g.name, g]));
  assert.equal(goals['첫 추억'].done, true);
  assert.equal(goals['나란히 발자국'].value, 1);
  assert.equal(goals['퀘스트 파트너'].value, 1);
  assert.equal(lastSpot(data, A).id, 'p1', '좌표 없는 예전 장소는 건너뛴다');
  assert.equal(lastSpot(data, B).id, 'p2');
  const stops = timeline(data);
  assert.deepEqual(stops.map(s => s.place.id), ['p1', 'p2']);
  assert.deepEqual(stops[0].records.map(r => r.id), ['e1']);
});

test('캐릭터 스프라이트는 포즈별 프레임 수만큼 그려지고 꾸미기 값을 검증한다', () => {
  const look = avatarOf({ avatar: { body: '#123456', accent: 'red', hat: 'helmet' } }, 1);
  assert.equal(look.body, '#123456');
  assert.equal(look.accent, '#FF8FAB');
  assert.equal(look.hat, 'ribbon');
  assert.notDeepEqual(avatarOf(undefined, 0), avatarOf(undefined, 1));
  for (const pose of Object.keys(FRAMES)) {
    const strip = stripSvg(look, pose);
    assert.equal((strip.match(/<g transform="translate\(/g) ?? []).length, FRAMES[pose].count);
    assert.match(frameSvg(look, pose, 99), /^<svg [^>]+width="48" height="60"/);
  }
  assert.notEqual(frameSvg(look, 'walk', 0), frameSvg(look, 'walk', 1), '걷기 프레임은 서로 다르다');
});

test('플랫폼별 지도 구현은 네이티브 모듈을 웹 번들에 섞지 않는다', () => {
  const web = readFileSync('src/features/world/WorldMap.web.tsx', 'utf8');
  const native = readFileSync('src/features/world/WorldMap.native.tsx', 'utf8');
  assert.ok(web.includes("from 'maplibre-gl'") && !web.includes('react-native-maps'));
  assert.ok(native.includes("from 'react-native-maps'") && !native.includes('maplibre'));
  for (const file of ['World.tsx', 'stage.ts', 'live.ts', 'panels/RecordForm.tsx']) {
    const source = readFileSync('src/features/world/' + file, 'utf8');
    assert.ok(!source.includes('expo-file-system'), file + ' must go through platform services');
  }
});

test('추억은 날짜별로 최신순 묶음이 된다', () => {
  const days = byDay(data.experiences);
  assert.equal(days.length, 2);
  assert.ok(days[0].day > days[1].day);
  assert.equal(days.flatMap(d => d.records).length, data.experiences.length);
  assert.ok(days[1].records[0].visited_at >= days[1].records.at(-1).visited_at);
});
