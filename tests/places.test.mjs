import assert from 'node:assert/strict';
import { test } from 'node:test';
import { langs, languages, namesIn, pieces, sentences } from '../src/features/places/lang.ts';
import * as words from '../src/features/places/words.ts';
import { hoursIn, openNow, week } from '../src/features/places/hours.ts';
import { cuisineIn, describe, factsOf, factWords, kindIn } from '../src/features/places/describe.ts';

test('이름: 공식 현지화 → 로마자 → 원문 순서, 원문은 항상 남는다', () => {
  const castle = { name: '大阪城', 'name:ko': '오사카성', 'name:en': 'Osaka Castle' };
  assert.deepEqual(namesIn('ko', castle, {}, 'jp'), { shown: '오사카성', how: 'official', original: '大阪城', english: 'Osaka Castle' });
  assert.deepEqual(namesIn('ja', castle, {}, 'jp'), { shown: '大阪城', how: 'official', original: null, english: 'Osaka Castle' });
  // Never word for word: a shop without a Korean name keeps its sign, with English beside it.
  const shop = { name: 'らーめん亀王', 'name:en': 'Ramen Kio' };
  assert.deepEqual(namesIn('ko', shop, {}, 'jp'), { shown: 'らーめん亀王', how: 'original', original: null, english: 'Ramen Kio' });
  assert.deepEqual(namesIn('fr', shop, {}, 'jp'), { shown: 'Ramen Kio', how: 'romanized', original: 'らーめん亀王', english: null });
  assert.equal(namesIn('de', { name: '黒門市場', 'name:ja-Latn': 'Kuromon Ichiba' }, {}, 'jp').shown, 'Kuromon Ichiba');
  assert.equal(namesIn('ko', { name: '道頓堀' }, { ko: '도톤보리' }, 'jp').shown, '도톤보리', '지도에 없으면 위키데이터');
  assert.equal(namesIn('zh-Hant', { name: 'X', 'name:zh': '大阪城' }, {}, 'jp').shown, '大阪城');
  assert.equal(namesIn('ko', { name: '경복궁' }, {}, 'kr').how, 'official');
  assert.equal(namesIn('en', { name: '경복궁', 'name:en': 'Gyeongbokgung Palace' }, {}, 'kr').original, '경복궁');
  assert.equal(namesIn('ko', { name: 'X', 'name:ko': '오사카성;오사카 성' }, {}, 'jp').shown, '오사카성');
  assert.equal(namesIn('ko', {}, {}, null, '저장한 이름').shown, '저장한 이름');
});

test('낱말표: 열 언어 모두 빈칸 없이 채워져 있다', () => {
  assert.equal(langs.length, 10);
  for (const [name, table] of Object.entries(words)) if (typeof table === 'object' && name !== 'placeLine') for (const [key, row] of Object.entries(table))
    for (const l of langs) assert.ok(row[l]?.trim(), `${name}.${key}.${l}`);
  for (const l of langs) { assert.ok(words.placeLine[l]('x', 'y')); assert.ok(languages[l].label); for (const k of ['menu', 'more', 'serves']) assert.ok(words.line(k, l, 'z')); }
  assert.ok(Object.values(words).every(t => typeof t !== 'object' || Object.values(t).every(r => typeof r !== 'object' || Object.keys(r).length === 10)));
});

test('영업시간: 언어별 요일, 지금 영업 중인지는 확실할 때만', () => {
  assert.equal(hoursIn('Mo-Fr 11:00-22:00; Sa,Su off', 'ko'), '월-금 11:00-22:00 · 토,일 휴무');
  assert.equal(hoursIn('Mo-Fr 11:00-22:00; PH off', 'en'), 'Mon-Fri 11:00-22:00 · public holidays closed');
  assert.equal(hoursIn('24/7', 'ko'), '24시간'); assert.equal(hoursIn(undefined, 'ko'), null);
  const at = iso => new Date(iso), tz = 'Asia/Tokyo';
  assert.equal(openNow('Mo-Su 11:00-23:30', tz, at('2027-01-04T03:00:00Z')), true); // Mon 12:00
  assert.equal(openNow('Mo-Su 11:00-23:30', tz, at('2027-01-04T01:00:00Z')), false);
  assert.equal(openNow('Mo-Sa 18:00-02:00; Su off', tz, at('2027-01-02T16:00:00Z')), true, '일요일 새벽 1시는 토요일 밤 영업');
  assert.equal(openNow('Mo-Sa 18:00-02:00; Su off', tz, at('2027-01-03T10:00:00Z')), false);
  assert.equal(openNow('Mo-Fr 11:00-14:00,17:00-22:00', tz, at('2027-01-04T06:00:00Z')), false);
  for (const odd of ['sunrise-sunset', 'Mo[1] 10:00-12:00', 'Dec 25 off; Mo 10:00-12:00', '10:00+', 'by appointment', '']) assert.equal(openNow(odd, tz), null, odd);
  assert.equal(week('Sa-Mo 10:00-12:00').map(d => d.length).join(''), '1000011');
});

test('소개: 지도에 적힌 것만 말하고, 모르면 모른다고 한다', () => {
  const ramen = { amenity: 'restaurant', cuisine: 'ramen' };
  assert.equal(describe(ramen, 'food', '오사카시', 'ko'), '오사카시에 있는 음식점이에요. 확인된 음식 종류: 라멘. 상세 메뉴 정보는 아직 확인되지 않았어요.');
  assert.equal(describe({ amenity: 'restaurant' }, 'food', 'Osaka', 'en'), 'Restaurant in Osaka. Menu details are not confirmed yet.');
  assert.equal(describe({ tourism: 'museum', start_date: '1906' }, 'sight', null, 'ko'), '박물관이에요. 1906년부터 있던 곳이에요. 자세한 소개 정보는 아직 확인되지 않았어요.');
  assert.ok(!/메뉴/.test(describe({ shop: 'clothes' }, 'shop', '서울', 'ko')));
  for (const l of langs) for (const c of Object.keys(words.categoryWords)) { const s = describe({}, c, 'X', l); assert.ok(s.length > 5 && !s.includes('undefined') && !s.includes('{}')); }
  assert.equal(kindIn({ amenity: 'place_of_worship', religion: 'shinto' }, 'ko'), '신사');
  assert.equal(cuisineIn('takoyaki;japanese', 'ko'), '타코야키 · 일식'); assert.equal(cuisineIn('mystery_food', 'ko'), 'mystery food');
  assert.deepEqual(factWords(factsOf({ internet_access: 'wlan', takeaway: 'no', reservation: 'required', wheelchair: 'limited' }), 'ko'), ['예약 필수', '와이파이']);
});

test('문장: 소개는 세 문장까지, 번역은 한 번에 보낼 수 있는 길이로', () => {
  const { lead, rest } = sentences('하나는 3.5km이다. 둘이다. 셋이다. 넷이다.');
  assert.equal(lead, '하나는 3.5km이다. 둘이다. 셋이다.'); assert.equal(rest, '넷이다.');
  assert.equal(sentences('道頓堀は地名。繁華街。', 1).lead, '道頓堀は地名。');
  const long = 'あ'.repeat(700) + '。' + '文。'.repeat(20), parts = pieces(long);
  assert.ok(parts.every(p => new TextEncoder().encode(p).length <= 450)); assert.equal(parts.join(''), long);
});
