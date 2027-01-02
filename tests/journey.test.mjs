import test from 'node:test';
import assert from 'node:assert/strict';
import { distanceLabel, duplicateOf, journey, needOf, phaseOf, planLine, progressOf, questArt, questKey, swapped, typeOf } from '../src/features/world/quests.ts';
import { challenges } from '../src/features/world/challenges.ts';
import { Stage } from '../src/features/world/stage.ts';
import { straight } from '../src/features/world/motion.ts';

const place = (id, category, lng, lat) => ({ id, label: null, favorite: false, google_id: null, name: id, category,
  lat, lng, osm_ref: null, created_by: 'a' });
const quest = (id, saved_id, status = 'NOT_STARTED', extra = {}) => ({ id, name: id, description: '', reward: 100,
  priority: 3, status, revision: 1, kind: 'SUB', due: null, saved_id, ...extra });
const visit = (saved_id, user_id = 'a', simulated = false) => ({ id: 'v' + saved_id + user_id, created_at: '2026-12-20T10:00:00Z',
  user_id, saved_id, memo: '', manual: true, simulated });

const places = [place('dotonbori', 'sight', 135.5013, 34.6687), place('unagi', 'food', 135.5023, 34.664),
  place('harukas', 'sight', 135.5136, 34.6459)];

test('퀘스트 단계: 보류·완료·도착(체크인)·이동 중·예정', () => {
  assert.equal(phaseOf(quest('q', 'dotonbori', 'SKIPPED'), []), 'held');
  assert.equal(phaseOf(quest('q', 'dotonbori', 'COMPLETED'), [visit('dotonbori')]), 'done');
  assert.equal(phaseOf(quest('q', 'dotonbori', 'IN_PROGRESS'), [visit('dotonbori')]), 'arrived');
  assert.equal(phaseOf(quest('q', 'dotonbori', 'NOT_STARTED'), [visit('dotonbori', 'b', true)]), 'arrived', '미리보기 도착도 도착');
  assert.equal(phaseOf(quest('q', 'dotonbori', 'IN_PROGRESS'), []), 'moving');
  assert.equal(phaseOf(quest('q', null), [visit('dotonbori')]), 'planned', '장소 없는 퀘스트는 도착 단계가 없다');
});

test('퀘스트 유형은 저장값 우선, 없으면 장소 분류로 추정', () => {
  assert.equal(typeOf({ category: 'photo' }, places[1]), 'photo');
  assert.equal(typeOf({}, places[1]), 'food');
  assert.equal(typeOf({}, undefined), 'free');
});

test('진행률은 보류를 빼고 계산한다', () => {
  const p = progressOf([quest('a', null, 'COMPLETED'), quest('b', null, 'SKIPPED'), quest('c', null)]);
  assert.deepEqual([p.done, p.total], [1, 2]);
  assert.equal(p.fraction, 0.5);
  assert.equal(progressOf([]).fraction, 0);
});

test('현재 퀘스트는 이동 중 → 도착 순, 다음 목적지는 정한 순서를 따른다', () => {
  const data = { places, visits: [], quests: [quest('far', 'harukas', 'NOT_STARTED', { position: 1 }),
    quest('near', 'dotonbori', 'NOT_STARTED', { position: 2 })] };
  const { current, upcoming } = journey(data, [135.5013, 34.6687]);
  assert.equal(current, undefined);
  assert.deepEqual(upcoming.map(r => r.quest.id), ['far', 'near'], '순서가 있으면 거리보다 순서');
  const legacy = { ...data, quests: data.quests.map(q => ({ ...q, position: undefined })) };
  assert.deepEqual(journey(legacy, [135.5013, 34.6687]).upcoming.map(r => r.quest.id), ['near', 'far'], '예전 DB는 가까운 순');
  const moving = { ...data, quests: [...data.quests, quest('go', 'unagi', 'IN_PROGRESS')] };
  assert.equal(journey(moving, null).current.quest.id, 'go');
});

test('계획선은 열린 퀘스트의 장소를 순서대로 잇고 같은 장소 연속은 합친다', () => {
  const data = { places, visits: [], quests: [quest('a', 'dotonbori'), quest('b', 'dotonbori'), quest('c', 'unagi'),
    quest('d', 'harukas', 'COMPLETED'), quest('e', null)] };
  assert.deepEqual(planLine(data), [[135.5013, 34.6687], [135.5023, 34.664]]);
});

test('순서 바꾸기는 사이에 닫힌 퀘스트가 있어도 두 퀘스트만 맞바꾼다', () => {
  assert.deepEqual(swapped(['a', 'x', 'b'], 'a', 'b'), ['b', 'x', 'a']);
  assert.equal(swapped(['a', 'b'], 'a', undefined), null);
  assert.equal(swapped(['a'], 'a', 'a'), null);
});

test('거리 표시', () => {
  assert.equal(distanceLabel(4), '1m');
  assert.equal(distanceLabel(347), '350m');
  assert.equal(distanceLabel(1234), '1.2km');
  assert.equal(distanceLabel(23456), '23km');
});

test('도전 과제는 실제 기록에서 계산되고 가상 방문은 발자국이 아니다', () => {
  const trip = { city: '오사카', timezone: 'Asia/Tokyo' };
  const empty = { members: [{ user_id: 'a' }, { user_id: 'b' }], quests: [], places, visits: [], experiences: [], photos: [] };
  assert.equal(challenges(empty, trip).filter(c => c.done).length, 0);
  const sim = { ...empty, visits: [visit('dotonbori', 'a', true)] };
  assert.equal(challenges(sim, trip).find(c => c.id === 'first-step').done, false);
  const day = '2026-12-21';
  const rich = { ...empty,
    quests: [quest('야경 보면서 사진 찍기', 'harukas', 'COMPLETED', { due: day }), quest('b', 'unagi', 'COMPLETED', { due: day })],
    visits: [visit('dotonbori'), visit('unagi')],
    photos: Array.from({ length: 10 }, (_, i) => ({ id: 'p' + i })) };
  const done = Object.fromEntries(challenges(rich, trip).map(c => [c.id, c.done]));
  assert.deepEqual(done, { 'first-trip': true, 'first-step': true, foodie: false, photos: true, 'perfect-day': true, 'night-view': true });
  assert.equal(challenges(rich, trip).find(c => c.id === 'first-step').name, '오사카 첫 발자국');
});

test('미리보기: 일시정지 동안 멈추고, 취소하면 취소 콜백만 부른다', () => {
  const stage = new Stage();
  stage.cast([{ id: 'a', name: 'A', avatar: { body: '#000000', accent: '#000000', hat: 'none' }, who: 'boy', me: true }], [0, 0]);
  let arrived = 0, cancelled = 0;
  stage.travel(['a'], straight([0, 0], [0.001, 0], 10), () => arrived++, () => cancelled++);
  stage.pause();
  assert.equal(stage.frame().paused, true);
  stage.stop();
  assert.deepEqual([arrived, cancelled, stage.busy, stage.frame().paused], [0, 1, false, false]);
  stage.guide([[0, 0], [1, 1]]);
  assert.equal(stage.frame().guide.length, 2);
  stage.guide(null);
  assert.equal(stage.frame().guide, null);
});

test('실제 GPS 기록은 내 캐릭터의 정확한 위치만 남긴다', () => {
  const stage = new Stage();
  const look = { body: '#000000', accent: '#000000', hat: 'none' };
  stage.cast([{ id: 'me', name: 'A', avatar: look, who: 'boy', me: true },
    { id: 'you', name: 'B', avatar: look, who: 'girl', me: false }], [135.5, 34.66]);
  stage.gps('me', [135.5, 34.66], 10);
  stage.gps('me', [135.5001, 34.66], 10);
  stage.gps('me', [135.5002, 34.66], 200);
  stage.gps('you', [135.6, 34.7], 5);
  assert.equal(stage.frame().trail.length, 2, '부정확한 위치와 파트너 위치는 기록하지 않는다');
});

test('같이 걷기: 공유하지 않는 파트너는 내 GPS를 따라 옆에서 걷고, 공유하면 각자 위치로 움직인다', async () => {
  const stage = new Stage();
  const look = { body: '#000000', accent: '#000000', hat: 'none' };
  stage.cast([{ id: 'me', name: 'A', avatar: look, who: 'boy', me: true },
    { id: 'you', name: 'B', avatar: look, who: 'girl', me: false }], [135.5, 34.66]);
  const you = () => stage.get('you');
  stage.gps('me', [135.501, 34.66], 10);
  stage.follow();
  assert.equal(you().mode, 'follow');
  const { metres } = await import('../src/features/world/motion.ts');
  // Everyone sets off gently, so this waits for the walk itself and not for a moment on the clock.
  const moved = () => metres(you().point, [135.5, 34.66]);
  for (let i = 0; i < 60 && moved() <= 5; i++) await new Promise(r => setTimeout(r, 50));
  assert.ok(moved() > 5, '파트너도 나를 따라 움직인다');
  // Partner starts sharing: their own fixes win and following stops.
  stage.gps('you', [135.49, 34.65], 10);
  assert.equal(you().mode, 'gps');
  stage.follow();
  assert.equal(you().mode, 'gps', '실시간 공유 중인 파트너는 따라오지 않는다');
  // Their sharing goes quiet: they stay where last seen, faded, and do not start following.
  stage.lost('you');
  stage.follow();
  assert.deepEqual([you().mode, you().stale], ['still', true]);
  // A new live fix brings them back.
  stage.gps('you', [135.49, 34.65], 10);
  assert.deepEqual([you().mode, you().stale], ['gps', false]);
  // My GPS off: followers stop.
  stage.release('you');
  stage.follow();
  stage.unfollow();
  assert.equal(you().mode, 'still');
});

test('장소 설명: 영업시간·음식 종류 한글화, 같은 이름 요소 고르기, 위키 링크, 추천 퀘스트', async () => {
  const { hoursKo, cuisineKo, pickElement, wikiTarget, suggestions } = await import('../src/features/world/place-info.ts');
  assert.equal(hoursKo('Mo-Fr 11:00-22:00; Sa,Su off'), '월-금 11:00-22:00 · 토,일 휴무');
  assert.equal(hoursKo('24/7'), '24시간');
  assert.equal(hoursKo(undefined), null);
  assert.equal(cuisineKo('takoyaki;japanese'), '타코야키 · 일식');
  assert.equal(cuisineKo('mystery_food'), 'mystery food');
  const els = [
    { type: 'node', id: 1, lat: 34.6688, lon: 135.5010, tags: { name: '別の店' } },
    { type: 'node', id: 2, lat: 34.6690, lon: 135.5013, tags: { name: 'グリコサイン', 'name:ko': '글리코 사인' } },
  ];
  assert.equal(pickElement(els, '글리코 사인', 34.6688, 135.5010)?.id, 2, '가까워도 이름이 다르면 고르지 않는다');
  assert.equal(pickElement(els, '없는 가게', 34.6688, 135.5010), null);
  assert.deepEqual(wikiTarget({ wikipedia: 'ja:グリコサイン' }), { lang: 'ja', title: 'グリコサイン' });
  assert.deepEqual(wikiTarget({ wikidata: 'Q5', wikipedia: 'en:X' }), { wikidata: 'Q5' });
  assert.deepEqual(wikiTarget({ 'wikipedia:ko': '도톤보리', wikidata: 'Q5' }), { lang: 'ko', title: '도톤보리' });
  assert.equal(wikiTarget({}), null);
  assert.equal(suggestions('food', '간편식 · 타코야키')[0].name, '타코야키 먹고 별점 남기기');
  assert.equal(suggestions('sight', null)[0].type, 'photo');
});

test('같은 장소의 같은 이름 퀘스트는 띄어쓰기·문장부호가 달라도 중복이다', () => {
  const list = [quest('q1', 'p1', 'NOT_STARTED', { name: '커플 사진 찍기' }), quest('q2', null, 'COMPLETED', { name: '라멘 먹기' })];
  assert.equal(questKey(' 커플사진, 찍기! '), questKey('커플 사진 찍기'));
  assert.equal(duplicateOf(list, '커플사진 찍기!', 'p1')?.id, 'q1');
  assert.equal(duplicateOf(list, '커플 사진 찍기', 'p2'), undefined, '다른 장소면 새 퀘스트');
  assert.equal(duplicateOf(list, '라멘 먹기', null)?.id, 'q2', '완료한 것도 다시 만들지 않는다');
  assert.equal(duplicateOf(list, '커플 사진 찍기', 'p1', 'q1'), undefined, '자기 자신을 고칠 때는 중복 아님');
  assert.equal(duplicateOf(list, '  ', 'p1'), undefined);
});

test('퀘스트 그림은 종류에 맞고 같은 퀘스트는 늘 같은 그림이다', () => {
  assert.equal(questArt('abc', 'photo'), 'camera');
  assert.ok(['bowl', 'skewer', 'melon', 'drink'].includes(questArt('q-1', 'food')));
  assert.equal(questArt('q-1', 'food'), questArt('q-1', 'food'));
  const seen = new Set(Array.from({ length: 20 }, (_, i) => questArt('quest-' + i, 'food')));
  assert.ok(seen.size > 1, '음식 퀘스트끼리도 그림이 섞인다');
});

test('완료 기준: 장소 퀘스트는 GPS 도착, 사진·음식 퀘스트는 사진이 있어야 한다', () => {
  const glico = place('glico', 'sight', 135.5, 34.66);
  const gps = { ...visit('glico'), manual: false };
  const base = { places: [glico], visits: [], experiences: [], photos: [] };
  const visitQuest = quest('v', 'glico', 'IN_PROGRESS', { category: 'visit' });
  const photoQuest = quest('p', 'glico', 'IN_PROGRESS', { category: 'photo' });
  assert.equal(needOf(visitQuest, base), 'arrival');
  assert.equal(needOf(visitQuest, { ...base, visits: [visit('glico')] }), 'arrival', '위치 확인 없는 도장은 도착이 아니다');
  assert.equal(needOf(visitQuest, { ...base, visits: [visit('glico', 'b', true)] }), 'arrival', '미리보기 도착도 아니다');
  assert.equal(needOf(visitQuest, { ...base, visits: [{ ...gps, user_id: 'b' }] }), null, '둘 중 한 명이 실제로 도착하면 된다');
  assert.equal(needOf(photoQuest, { ...base, visits: [gps] }), 'photo');
  const record = { id: 'e1', quest_id: 'p' };
  assert.equal(needOf(photoQuest, { ...base, visits: [gps], experiences: [record], photos: [{ id: 'f', experience_id: 'e1' }] }), null);
  assert.equal(needOf(quest('f', null, 'NOT_STARTED', { category: 'food' }), base), 'photo', '장소 없는 음식 퀘스트도 사진');
  // Every quest needs a proof: a place-free free quest needs a record, not just a press of the button.
  const free = quest('w', null, 'NOT_STARTED', { category: 'free' });
  assert.equal(needOf(free, base), 'record', '장소 없는 자유 퀘스트는 기록이 있어야 한다');
  assert.equal(needOf(free, { ...base, experiences: [{ ...record, id: 'e2', quest_id: 'w' }] }), null, '기록을 남기면 완료');
  assert.equal(needOf({ ...free, proof: 'manual' }, base), 'record', '예전 직접 완료 퀘스트도 기록이 필요하다');
  assert.equal(needOf({ ...free, proof: 'gps' }, base), 'record', '장소 없는 GPS 퀘스트는 기록으로');
  // A photo quest needs a photo whatever proof was picked.
  assert.equal(needOf({ ...photoQuest, proof: 'gps' }, { ...base, visits: [gps] }), 'photo', '사진 퀘스트는 GPS로 골라도 사진이 필요하다');
  assert.equal(needOf({ ...photoQuest, proof: 'record' }, { ...base, experiences: [record] }), 'photo', '사진 퀘스트는 기록만으로 끝나지 않는다');
});
