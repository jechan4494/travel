// The user's own scenario, tapped through on two phones: make the trip, 묵을곳, three quests from the map, the partner's
// phone, and a relaunch. Run against the local stand-in backend: see tests/e2e/README.md.
import * as t from './lib.mjs';
const { check, tap, type, sees, shot, step, api } = t;
const stamp = Date.now().toString(36);
const a = await t.phone('A'), b = await t.phone('B');
const same = (x, y) => Math.abs(x.zoom - y.zoom) < 0.01 && Math.abs(x.lng - y.lng) < 1e-5 && Math.abs(x.lat - y.lat) < 1e-5;

async function quest(kind, name) {
  await tap(a, '퀘스트 만들기'); await sees(a, '직접 만들기'); await shot(a, `퀘스트종류-${name}`);
  await tap(a, kind, { role: 'radio' });
  await t.still(a); const before = await t.camera(a);
  await tap(a, '퀘스트 만들기', { after: 300 });
  check(await sees(a, '퀘스트를 만들었어요'), `${name}: 등록 직후 알림(지도를 가리지 않음)`);
  await t.sleep(500); await shot(a, `등록완료-${name}`);
  check(same(before, await t.camera(a)), `${name}: 등록 후 지도 위치·확대 유지`, JSON.stringify([before, await t.camera(a)]));
}
/** Pan the real map to a named place and tap its icon. */
async function pickPoi(match, lng, lat) {
  await t.panTo(a, lng, lat); await t.still(a); await t.sleep(600);
  const found = (await t.pois(a)).filter(p => p.free && match(p)).sort((x, y) => Math.abs(x.y - 420) - Math.abs(y.y - 420))[0];
  if (!found) { await shot(a, 'FAIL-poi'); throw Error('place not drawn on the map: ' + JSON.stringify((await t.pois(a)).filter(p => p.free).map(p => p.name)).slice(0, 700)); }
  await t.tapAt(a, found.x, found.y, 900);
  return found;
}
try {
  await Promise.all([t.signup(a, `a.${stamp}@example.test`, '찬이', '남성'), t.signup(b, `b.${stamp}@example.test`, '혜지', '여성')]);
  // Friends beforehand (through the API: not part of what is measured here).
  const found = await api(a, '/friends/find', 'POST', { code: b.code });
  if (found.status !== 200) throw Error('find ' + JSON.stringify(found));
  const sent = await api(a, '/friends/requests', 'POST', { user_id: JSON.stringify(found.body).match(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/)[0], relation: 'lover' });
  if (sent.status >= 300) throw Error('ask ' + JSON.stringify([found, sent]));
  const asked = (await api(b, '/friends/requests')).body;
  const request = (asked.incoming ?? asked.received ?? asked)[0];
  await api(b, '/friends/requests/' + request.id, 'POST', { accept: true, relation: 'lover' });

  await t.makeTrip(a, { name: '오사카 여행', start: '2027-01-16', end: '2027-01-19', friend: '혜지' });
  check(await sees(a, '묵을곳 정하기', 20000) && await sees(a, '여행 준비 0/4'), '1–2. 여행 생성 직후 다음 할 일(묵을곳)이 지도에 바로 보임');
  await t.sleep(700); await shot(a, '준비-묵을곳');
  const trip = (await api(a, '/trips')).body.find(x => x.name === '오사카 여행');

  step(a, '묵을곳 등록');
  await tap(a, '묵을곳 정하기'); await tap(a, '장소 검색하기'); await type(a, '호텔', '호텔 포르자 오사카 난바 도톤보리'); await shot(a, '묵을곳-검색');
  await tap(a, '검색'); await tap(a, 'Hotel Forza', { exact: false, timeout: 30000, after: 1800 });
  check(await sees(a, 'Hotel Forza Osaka Namba Dotonbori') && await sees(a, '道頓堀'), '3. 검색한 묵을곳의 이름과 주소 확인'); await shot(a, '묵을곳-확인');
  await tap(a, '이곳을 묵을곳으로', { after: 300 });
  check(await sees(a, '가고 싶은 곳 고르기'), '4–5. 묵을곳 등록 직후 다음 할 일이 이어짐'); await t.sleep(1200); await shot(a, '준비-장소');

  step(a, '첫 퀘스트: 도톤보리 사진');
  await tap(a, '장소 고르기'); check(await sees(a, '가고 싶은 장소를 눌러 주세요'), '지도에서 장소 고르기 상태로 전환');
  await shot(a, '장소고르기'); 
  check((await t.pois(a, ['stay-mark'])).length > 0, '지도에 묵을곳 전용 건물 아이콘');
  const glico = await pickPoi(p => /글리코/.test(p.name), 135.50124, 34.66896);
  const place = await t.text(a);
  check(['들를 곳에 추가', '퀘스트 만들기', '일정에 추가', '길찾기'].every(w => place.includes(w)), `6. 지도에서 '${glico.name}'을 누르면 바로 네 가지 선택`, place); await shot(a, '장소팝업-도톤보리');
  await quest('사진 찍기', '도톤보리');

  step(a, '둘째: 빅카메라 쇼핑'); await tap(a, '하나 더');
  await pickPoi(p => /ビックカメラ|Bic/.test(p.local), 135.5026, 34.6667); await shot(a, '장소팝업-빅카메라');
  await quest('쇼핑하기', '빅카메라');
  step(a, '셋째: 음식점 음식'); await tap(a, '하나 더');
  const food = await pickPoi(p => ['restaurant', 'fast_food'].includes(p.cls), 135.5031, 34.6679); await shot(a, '장소팝업-음식점');
  await quest('음식 먹기', '음식점'); console.log('restaurant:', food.name);
  await t.sleep(1200); check(await sees(a, '함께 갈 메이트 초대하기'), '퀘스트까지 만들면 메이트 초대가 다음 할 일'); await shot(a, '지도-퀘스트마커');

  step(a, '확인');
  const snap = (await api(a, `/trips/${trip.id}/snapshot`)).body;
  check(snap.quests.length === 3 && snap.quests.every(q => q.saved_id) && ['photo', 'shop', 'food'].every(k => snap.quests.some(q => q.category === k)), '7·9·11. 사진·쇼핑·음식 퀘스트가 장소와 함께 저장됨', JSON.stringify(snap.quests));
  check(snap.places.every(p => p.lat && p.lng && p.name) && snap.places.length === 4, '장소명·좌표 자동 입력', JSON.stringify(snap.places));
  const drawn = await a.page.evaluate(() => globalThis.__tripquestMap.querySourceFeatures('saved').filter(f => f.properties.marker || f.properties.stay).map(f => f.properties.id));
  check(new Set(drawn).size >= 4, '12. 지도에 퀘스트 마커 3개와 묵을곳', JSON.stringify(drawn));

  step(b, '수락'); await b.page.goto(t.BASE + '/notifications'); await tap(b, '초대했어요', { exact: false, timeout: 20000, after: 1500 }); await shot(b, '상대방-초대'); await tap(b, '참여하기', { timeout: 20000, after: 2500 }); check(await sees(b, '오사카 여행', 25000), '13. 상대방 계정에 여행이 열림');
  await t.sleep(4000); await shot(b, '상대방-지도');
  const theirs = await b.page.evaluate(() => new Set(globalThis.__tripquestMap.querySourceFeatures('saved').filter(f => f.properties.marker || f.properties.stay).map(f => f.properties.id)).size);
  check(theirs >= 4, '13. 상대방 지도에 같은 묵을곳과 퀘스트', theirs); check(!(await text0(b)).includes('여행 준비 '), '초대받은 사람에게 팝업을 강요하지 않음');
  // Live: a fourth quest made by A appears on B's phone with nobody touching it.
  step(a, '넷째: 길게 누르기'); await t.still(a); await t.sleep(500);
  await t.longPress(a, 120, 330); await t.sleep(2500); await shot(a, '길게누르기-새장소');
  const at = Date.now(); await quest('방문하기', '길게누른곳'); await t.sleep(700); await shot(a, '추적하기');
  const fourth = (await api(a, `/trips/${trip.id}/snapshot`)).body.quests.find(q => !snap.quests.some(o => o.id === q.id));
  check(fourth?.name && fourth.saved_id, '지도를 길게 눌러 장소와 퀘스트를 자유롭게 생성', JSON.stringify(fourth));
  const live = await b.page.waitForFunction(() => new Set(globalThis.__tripquestMap.getSource('saved') && globalThis.__tripquestMap.querySourceFeatures('saved').filter(f => f.properties.marker || f.properties.stay).map(f => f.properties.id)).size >= 5, null, { timeout: 12000, polling: 250 }).then(() => Date.now() - at, () => null);
  check(live !== null, `상대방 화면에 새 퀘스트가 실시간으로 나타남 (${live}ms 이내)`); await shot(b, '상대방-실시간');

  check(!/직선 \d/.test(await text0(a)), '위치를 모를 때 지어낸 거리를 보이지 않음', await text0(a));
  // Another quest than the one that leads by itself, and by its name: the line under it tells a distance, which may change.
  const leading = async () => (await text0(a)).split('추적 중인 퀘스트')[1]?.split('\n').filter(Boolean)[0]?.trim() ?? '';
  const first = await leading(); await tap(a, '다음 퀘스트 보기', { after: 1500 }); const following = await leading();
  check(!!following && following !== first, '다른 퀘스트를 추적', [first, following]); step(a, '재실행'); // A killed and relaunched app: a new page in the same storage.
  await a.page.goto('about:blank'); await a.page.goto(t.BASE + '/'); await sees(a, '오사카 여행', 25000); await t.sleep(5000); await shot(a, '재실행');
  const again = await text0(a);
  check(!/여행 준비 \d/.test(again), '14. 재실행 후 완료한 가이드를 반복하지 않음', again);
  check(await leading() === following, '14. 재실행 후 추적하던 퀘스트 유지', [following, await leading()]);
  check((await a.page.evaluate(() => new Set(globalThis.__tripquestMap.querySourceFeatures('saved').map(f => f.properties.id)).size)) >= 5, '14. 재실행 후 묵을곳과 퀘스트 유지');
  check(!a.dialogs.length && !b.dialogs.length, '브라우저 alert/confirm 없음', a.dialogs.concat(b.dialogs));
} catch (e) { check(false, '시나리오 중단', e.message); await shot(a, 'STOP'); }
function text0(p) { return t.text(p); }
await t.finish();
