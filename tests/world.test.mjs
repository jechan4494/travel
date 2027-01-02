import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ARRIVE_MS, JOY_MS, bearing, facing, glide, measure, metres, plan, sample, sideBySide, straight, walked }
  from '../src/features/world/motion.ts';
import { fromNominatim, fromOsm, fromPhoton, fromTile, hasHangul, languageOf, mergeResults, tileRef } from '../src/features/world/places.ts';
import { byDay, currentQuest, dex, doneQuests, lastSpot, openQuests, stamps, teamGoals, timeline } from '../src/features/world/dex.ts';
import { avatarOf } from '../src/features/world/characters.ts';
import { actions, clip, facingFor, facings, missingArt, rowOf } from '../src/features/world/character-anim.ts';
import { atlas, CELL } from '../src/features/world/sprite-frames.ts';
import { PARTNER_LAG, Stage } from '../src/features/world/stage.ts';
import { tripDay } from '../src/features/trips/model.ts';
import { existsSync, readdirSync } from 'node:fs';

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
  const { point } = glide([0, 0], [0.001, 0], 100);
  assert.ok(point[0] > 0 && point[0] < 0.001);
  assert.deepEqual(glide([0, 0], [0.001, 0], 0).point, [0, 0]);
  assert.deepEqual(glide([0, 0], [1, 1], 16).point, [1, 1]);
  // The same walk on any screen: 60 Hz and 120 Hz end up in the same place.
  const walk = ms => { let at = { point: [0, 0], velocity: [0, 0] }; for (let t = 0; t < 960; t += ms) at = glide(at.point, [0.001, 0], ms, 900, at.velocity); return at.point[0]; };
  assert.ok(Math.abs(walk(16) - walk(8)) < 1e-9);
  // A new fix on the way does not make the character start again from standing.
  let at = { point: [0, 0], velocity: [0, 0] };
  for (let i = 0; i < 30; i++) at = glide(at.point, [0.0001, 0], 16, 900, at.velocity);
  const before = at.velocity[0], after = glide(at.point, [0.0002, 0], 16, 900, at.velocity).velocity[0];
  assert.ok(after > before * 0.9, '속도가 이어진다');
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
  assert.equal(fromOsm('tourism', 'hotel'), 'stay');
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
  assert.equal(goals['퀘스트 메이트'].value, 1);
  assert.equal(lastSpot(data, A).id, 'p1', '좌표 없는 예전 장소는 건너뛴다');
  assert.equal(lastSpot(data, B).id, 'p2');
  const stops = timeline(data);
  assert.deepEqual(stops.map(s => s.place.id), ['p1', 'p2']);
  assert.deepEqual(stops[0].records.map(r => r.id), ['e1']);
});

test('모든 동작과 방향은 아틀라스에 실제로 있는 행을 가리킨다', () => {
  for (const who of ['boy', 'girl']) {
    const [w, h] = atlas[who]._size;
    for (const action of actions) for (const facing of facings) {
      const c = clip(who, action, facing);
      assert.ok(c.row in atlas[who], `${who} ${action} ${facing} -> ${c.row}`);
      const { row, count } = rowOf(who, c.row);
      assert.equal(c.count, count);
      assert.ok((row + 1) * CELL <= h && count * CELL <= w, '프레임이 아틀라스 안에 있다');
    }
  }
});

test('원본 프레임 우선, 없는 동작만 반전·보조 모션으로 대체한다', () => {
  assert.deepEqual(clip('boy', 'walk', 'right'), { ...clip('boy', 'walk', 'right'), row: 'walk', flip: false, source: 'sheet' });
  assert.equal(clip('boy', 'walk', 'left').flip, true);
  assert.equal(clip('girl', 'walk', 'left').source, 'mirrored');
  assert.deepEqual([clip('boy', 'walk', 'front').row, clip('boy', 'walk', 'front').aux], ['front', 'bob']);
  assert.equal(clip('girl', 'run', 'back').aux, 'bob-fast');
  assert.equal(clip('girl', 'love', 'front').row, 'heart', '여자 캐릭터는 하트 포즈가 있다');
  assert.equal(clip('boy', 'love', 'front').source, 'other-character-pose');
  assert.equal(clip('boy', 'sleep', 'front').row, 'tired', '남자 캐릭터는 휴식 포즈가 있다');
  assert.equal(clip('girl', 'sleep', 'front').fx, 'zzz');
  assert.equal(clip('boy', 'idle', 'front').count, 4);
  for (const [action, row] of [['eat', 'eat'], ['photo', 'photo'], ['celebrate', 'cheer'], ['jump', 'jump']]) {
    assert.equal(clip('girl', action, 'front').row, row);
    assert.ok(clip('girl', action, 'front').count >= 3, action + ' 연속 프레임');
  }
  assert.ok(missingArt.length > 0);
});

test('이동 방향과 지도 회전으로 화면상 방향을 정한다', () => {
  assert.equal(facingFor(0), 'back');
  assert.equal(facingFor(90), 'right');
  assert.equal(facingFor(180), 'front');
  assert.equal(facingFor(270), 'left');
  assert.equal(facingFor(90, 90), 'back', '지도를 90도 돌리면 동쪽 이동은 화면 위쪽');
  assert.equal(facingFor(-30), 'back');
});

test('추출한 프레임과 아틀라스 파일이 존재한다', () => {
  for (const who of ['boy', 'girl']) {
    assert.ok(existsSync(`assets/characters/${who}.png`));
    const frames = readdirSync(`assets/characters/frames/${who}`);
    const expected = Object.entries(atlas[who]).filter(([k]) => k !== '_size').reduce((n, [, v]) => n + v.count, 0);
    assert.equal(frames.length, expected);
  }
  for (const f of ['couple-sprites-01.png', 'couple-sprites-02.png', 'couple-scene.png']) {
    assert.ok(existsSync('assets/characters/source/' + f), '원본 보존 ' + f);
  }
});

test('캐릭터: 계정 캐릭터가 우선이고, 순서로 성별이나 캐릭터를 정하지 않는다', () => {
  // No saved look: the neutral layered character, whoever comes first or second.
  assert.equal(avatarOf(undefined).look.base, 'chibi');
  assert.deepEqual(avatarOf({ avatar: null }).look, avatarOf({ avatar: null, look: null }).look);
  // An old per-trip pick (before characters moved to the account) still shows.
  assert.equal(avatarOf({ avatar: { body: '#FFFFFF', accent: '#123456', hat: 'none', model: 'girl' } }).model, 'girl');
  assert.equal(avatarOf({ avatar: { body: '#FFFFFF', accent: '#123456', hat: 'none', model: 'girl' } }).accent, '#123456');
  // The account look wins over the old pick, and junk never breaks drawing.
  assert.equal(avatarOf({ avatar: { body: '#FFFFFF', accent: '#123456', hat: 'none', model: 'girl' },
    look: { base: 'boy' } }).model, 'boy');
  assert.equal(avatarOf({ avatar: { body: 'x', accent: 'y', hat: 'none', model: 'cat' } }).accent, '#7FB3D5');
  assert.equal(avatarOf({ avatar: null, look: { base: 'dragon' } }).look.base, 'chibi');
});

test('GPS 오차 범위 안의 작은 움직임은 떨림으로 보고 무시한다', () => {
  const stage = new Stage();
  stage.cast([{ id: 'a', name: '나', avatar: avatarOf(undefined), who: 'boy', me: true }], dotonbori);
  stage.gps('a', dotonbori, 10);
  const first = stage.get('a').target;
  stage.gps('a', [dotonbori[0] + 0.00003, dotonbori[1]], 10);
  assert.deepEqual(stage.get('a').target, first, '약 3m 이동은 무시');
  stage.gps('a', [dotonbori[0] + 0.0003, dotonbori[1]], 10);
  assert.notDeepEqual(stage.get('a').target, first, '약 27m 이동은 반영');
  const target = stage.get('a').target;
  stage.gps('a', namba, 150);
  assert.deepEqual(stage.get('a').target, target, '오차 150m 측정은 캐릭터를 움직이지 않는다');
  stage.setSpeed(4);
  assert.equal(stage.frame().speed, 4);
  stage.setSpeed(99);
  assert.equal(stage.frame().speed, 8);
  assert.ok(PARTNER_LAG > 0);
});

test('여행 일차와 진행 중 퀘스트 선택', () => {
  const trip = { timezone: 'Asia/Tokyo', start_date: '2026-12-20', end_date: '2026-12-23' };
  assert.equal(tripDay(trip, new Date('2026-12-17T12:00:00Z')), 'D-3');
  assert.equal(tripDay(trip, new Date('2026-12-21T03:00:00Z')), 'Day 2/4');
  assert.equal(tripDay(trip, new Date('2026-12-19T16:00:00Z')), 'Day 1/4', '도쿄 기준 자정 이후');
  assert.equal(tripDay(trip, new Date('2026-12-24T03:00:00Z')), '여행 끝');
  const quests = [
    { id: 'far', saved_id: 'p2', status: 'NOT_STARTED', priority: 3 },
    { id: 'near', saved_id: 'p1', status: 'NOT_STARTED', priority: 1 },
    { id: 'none', saved_id: null, status: 'NOT_STARTED', priority: 5 },
  ];
  const places = [{ id: 'p1', lat: 34.6687, lng: 135.5013 }, { id: 'p2', lat: 34.70, lng: 135.53 }];
  assert.equal(currentQuest(quests, places, dotonbori).id, 'near', '가까운 퀘스트 우선');
  assert.equal(currentQuest([...quests, { id: 'go', saved_id: 'p2', status: 'IN_PROGRESS', priority: 1 }], places, dotonbori).id, 'go');
  assert.equal(currentQuest([{ id: 'x', status: 'COMPLETED' }], places, dotonbori), undefined);
});

test('가상 방문만 있는 스탬프는 실제 스탬프와 구분된다', () => {
  const sim = { ...data, experiences: [], visits: [{ id: 'v', created_at: '2026-12-20T00:00:00Z', user_id: A, saved_id: 'p2', memo: '', manual: true, simulated: true }] };
  assert.equal(stamps(sim)[0].simulated, true);
  assert.equal(stamps(data).find(s => s.place.id === 'p1').simulated, false);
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

test('한국어 검색: Nominatim 한국어 이름, 여행 국가 언어, 결과 합치기', () => {
  const castle = fromNominatim({ lat: '34.6873', lon: '135.5262', name: '오사카성;오사카 성', osm_type: 'way', osm_id: 1,
    category: 'historic', type: 'castle', namedetails: { name: '大阪城', 'name:ko': '오사카성;오사카 성' },
    address: { suburb: '中央区', city: '大阪市', country: '일본' } });
  assert.equal(castle.name, '오사카성');
  assert.equal(castle.osm_ref, 'osm:W:1');
  assert.equal(castle.category, 'sight');
  assert.match(castle.address, /大阪城/);
  assert.equal(fromNominatim({ lat: 'x', lon: '1', name: 'a' }), null);
  assert.equal(languageOf('일본'), 'ja');
  assert.equal(languageOf('대만'), 'zh-TW');
  assert.equal(languageOf('미국'), 'en');
  assert.ok(hasHangul('도톤보리') && !hasHangul('道頓堀'));
  const same = { name: '大阪城', category: 'sight', lat: 34.6873, lng: 135.5262, osm_ref: 'osm:W:1', address: '' };
  const near = { name: '大阪城', category: 'sight', lat: 34.6875, lng: 135.5264, osm_ref: null, address: '' };
  const other = { name: '道頓堀', category: 'sight', lat: 34.6687, lng: 135.5013, osm_ref: 'osm:N:2', address: '' };
  const merged = mergeResults([[castle], [same, near, other]]);
  assert.deepEqual(merged.map(r => r.name), ['오사카성', '道頓堀'], '같은 장소는 한국어 이름 하나만');
});

test('이/가 조사', async () => {
  const { iga } = await import('../src/lib/korean.ts');
  assert.equal(iga('봄'), '봄이');
  assert.equal(iga('하루'), '하루가');
  assert.equal(iga('Mina'), 'Mina이(가)');
});

test('where I am is known only while GPS tells', () => {
  const stage = new Stage();
  stage.cast([{ id: 'me', name: 'A', avatar: null, who: 'boy', me: true }, { id: 'mate', name: 'B', avatar: null, who: 'girl', me: false }], [135.5, 34.66]);
  assert.equal(stage.here(), null);
  stage.place(['me'], [135.51, 34.67]);
  assert.equal(stage.here(), null, 'a starting place is not where I am');
  stage.gps('mate', [135.52, 34.68], 5);
  assert.equal(stage.here(), null, 'nor is where a mate is');
  stage.gps('me', [135.53, 34.69], 5);
  assert.deepEqual(stage.here(), [135.53, 34.69]);
  stage.release('me');
  assert.equal(stage.here(), null, 'GPS off again');
});
