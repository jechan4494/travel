// Other kinds of trips: day trip, one night, 묵을곳 undecided, several 묵을곳; plus back, close, drafts and 일정에 추가.
// RUN picks one so they can run side by side: day | one | later | many
import * as t from './lib.mjs';
const { check, tap, type, sees, shot, step, api } = t;
const run = process.env.RUN ?? 'day';
const a = await t.phone('A');
const url = '/trips';
const snapshot = async () => { const trip = (await api(a, url)).body[0]; return { ...(await api(a, `/trips/${trip.id}/snapshot`)).body, trip }; };
const stays = async trip => { const r = await api(a, `/trips/${trip.id}/stays`); return Array.isArray(r.body) ? r.body : r.body.stays ?? r.body; };
const no = async (words, wait = 2500) => { await t.sleep(wait); return !(await t.text(a)).includes(words); };
/** Tap the nearest free icon of a kind to the middle of the visible map. */
async function icon(cls) {
  await t.still(a); await t.sleep(700);
  const list = (await t.pois(a)).filter(p => p.free && p.name && cls.includes(p.cls)).sort((x, y) => Math.hypot(x.x - 195, x.y - 380) - Math.hypot(y.x - 195, y.y - 380));
  if (!list[0]) throw Error('no icon of ' + cls);
  await t.tapAt(a, list[0].x, list[0].y, 1200); return list[0];
}
const reopen = async () => { await a.page.goto('about:blank'); await a.page.goto(t.BASE + '/'); await sees(a, '오사카', 25000); await t.sleep(3500); };
try {
  await t.signup(a, `${run}.${Date.now().toString(36)}@example.test`, '찬이', '남성');
  if (run === 'day') {
    await t.makeTrip(a, { name: '오사카 당일치기', start: '2027-01-16', end: '2027-01-16' });
    check(await sees(a, '여행 준비 0/3', 20000) && await sees(a, '가고 싶은 곳 고르기'), '당일치기: 묵을곳 없이 장소부터');
    check(!(await t.text(a)).includes('묵을곳'), '당일치기: 묵을곳을 묻지 않음'); await t.sleep(600); await shot(a, '당일치기-첫퀘스트');
    step(a, '첫 퀘스트'); await tap(a, '장소 고르기'); await sees(a, '가고 싶은 장소를 눌러 주세요');
    await t.sleep(1500); await reopen();
    check(await sees(a, '가고 싶은 곳 고르기', 10000), '재실행: 하던 준비 단계가 그대로'); await tap(a, '장소 고르기'); await shot(a, '재실행-이어하기');
    const place = await icon(['restaurant', 'cafe', 'fast_food', 'shop', 'attraction']); await sees(a, '퀘스트 만들기'); await shot(a, '장소-' + place.cls);
    await tap(a, '퀘스트 만들기'); await tap(a, '직접 만들기'); await shot(a, '직접만들기');
    await type(a, '퀘스트', '둘이서 야경 보며 건배하기');
    await a.page.goBack(); await t.sleep(900); check(await sees(a, '들를 곳에 추가', 4000), '뒤로가기: 퀘스트 작성에서 장소로'); await shot(a, '뒤로가기');
    await tap(a, '퀘스트 만들기'); await t.sleep(500);
    check(await a.page.evaluate(() => [...document.querySelectorAll('input')].some(i => i.value === '둘이서 야경 보며 건배하기')), '뒤로 갔다 와도 입력 유지');
    await tap(a, '퀘스트 만들기', { after: 300 }); check(await sees(a, '퀘스트를 만들었어요'), '직접 만든 퀘스트 등록'); await t.sleep(500); await shot(a, '등록완료');
    check(await no('퀘스트를 만들었어요', 8000), '알림은 저절로 사라짐');
    const s = await snapshot(); check(s.quests.length === 1 && s.quests[0].name.includes('건배'), '저장된 퀘스트 1개', JSON.stringify(s.quests));
    check(!(await t.text(a)).includes('묵을곳'), '당일치기: 묵을곳 작은 안내도 없음');
    await reopen(); check(await sees(a, '함께 갈 메이트 초대하기'), '재실행: 끝난 단계는 지나고 다음 단계'); await tap(a, '나중에'); check(await sees(a, '추적 중인 퀘스트'), '나중에: 준비를 미루면 퀘스트가 보임'); await reopen(); check(!(await t.text(a)).includes('여행 준비 '), '재실행: 미룬 단계를 다시 묻지 않음');
  }
  if (run === 'one') {
    await t.makeTrip(a, { name: '오사카 1박 2일', start: '2027-01-16', end: '2027-01-17' });
    check(await sees(a, '묵을곳 정하기', 20000), '1박 2일: 묵을곳부터'); await t.sleep(700); await shot(a, '1박2일-묵을곳팝업');
    await reopen(); check(await sees(a, '묵을곳 정하기', 10000), '답하기 전 재실행: 같은 단계부터 이어짐');
    step(a, '묵을곳을 지도에서'); await tap(a, '묵을곳 정하기'); check(await sees(a, '묵을 건물을 눌러 주세요'), '설정 메뉴 없이 바로 지도에서 고르기');
    await t.panTo(a, 135.5033945, 34.6685765); await t.still(a); await shot(a, '지도에서-묵을곳고르기');
    const hotel = await icon(['lodging']); check(await sees(a, '여기에서 묵을까요?'), `지도에서 건물 선택: ${hotel.name}`); await t.sleep(2500); await shot(a, '지도에서-확인');
    await tap(a, '이곳을 묵을곳으로', { after: 300 }); check(await sees(a, '가고 싶은 곳 고르기'), '1박 2일: 이어서 장소 고르기'); await t.sleep(700); await shot(a, '1박2일-첫퀘스트');
    const s = await snapshot(), l = await stays(s.trip); check(l.length === 1 && l[0].check_in === '2027-01-16' && l[0].check_out === '2027-01-17', '1박 날짜 자동 입력', JSON.stringify(l));
    // Any place on the plain map, without being asked: the itinerary button.
    step(a, '일정에 추가'); const spot = await icon(['restaurant', 'cafe', 'fast_food', 'shop']); check(await sees(a, '일정에 추가'), '안내가 없어도 장소를 누르면 바로 선택지');
    await tap(a, '날짜·시간 정해서 추가'); await sees(a, '며칠째에 갈까요?'); await a.page.locator('[data-testid="field-시간"]').click(); await t.sleep(600); await tap(a, '13시', { role: 'radio', after: 800 }); await tap(a, '13시로 정하기', { after: 600 }); await shot(a, '일정에추가'); await tap(a, '일정에 추가하기', { after: 1500 });
    const after = await snapshot(); check(after.items.length === 1 && after.items[0].starts.startsWith('13:00'), `일정표에 저장: ${spot.name}`, JSON.stringify(after.items));
    await a.page.goto(t.BASE + '/?place=' + after.items[0].saved_id); await sees(a, '걸어가는 길 보기', 20000); await t.sleep(2500); await tap(a, '걸어가는 길 보기', { after: 1500 }); await shot(a, '길보기'); check(await sees(a, '도보', 6000), '걸어가는 길 보기: 바로 가는 길 안내');
  }
  if (run === 'later') {
    await t.makeTrip(a, { name: '오사카 미정', start: '2027-01-16', end: '2027-01-19' }); await sees(a, '묵을곳 정하기', 20000);
    step(a, '나중에'); await tap(a, '나중에', { after: 900 }); check(await sees(a, '가고 싶은 곳 고르기'), '묵을곳을 미뤄도 다음 단계로 이어짐'); await shot(a, '미정-첫퀘스트');
    await reopen(); check(await sees(a, '가고 싶은 곳 고르기', 8000), '재실행: 미룬 단계를 다시 묻지 않음');
    await tap(a, '여행 일정', { role: 'tab' }); check(await sees(a, '묵을곳 정하기') && await sees(a, '여행을 마치고 돌아올 곳이에요'), '미룬 묵을곳은 여행 탭의 준비 목록에 남음'); await shot(a, '미정-준비목록');
    await tap(a, '묵을곳 정하기, 아직'); check(await sees(a, '묵을 건물을 눌러 주세요'), '준비 목록에서 다시 등록 시작');
    await a.page.goBack(); check(await no('묵을 건물을 눌러 주세요', 900), '뒤로가기로 고르기 취소');
    await tap(a, '여행 일정', { role: 'tab' }); await tap(a, '묵을곳 정하기, 아직'); await t.panTo(a, 135.5033945, 34.6685765); await icon(['lodging']); await sees(a, '여기에서 묵을까요?'); await t.sleep(2500);
    await tap(a, '이곳을 묵을곳으로', { after: 2500 }); await shot(a, '미정-나중에등록');
    const s = await snapshot(); check((await stays(s.trip)).length === 1, '나중에 등록한 묵을곳 저장'); await tap(a, '여행 일정', { role: 'tab' }); check(await sees(a, '3박 모두 정했어요'), '준비 목록에 완료로 표시'); await tap(a, '지도', { role: 'tab' });
  }
  if (run === 'many') {
    await t.makeTrip(a, { name: '오사카 두 곳', start: '2027-01-16', end: '2027-01-19' }); await sees(a, '묵을곳 정하기', 20000);
    step(a, '첫 묵을곳'); await tap(a, '묵을곳 정하기'); await t.panTo(a, 135.5033945, 34.6685765); const h1 = await icon(['lodging']); await sees(a, '여기에서 묵을까요?'); await t.sleep(2500);
    await tap(a, '체크아웃 Day 2'); await tap(a, '이곳을 묵을곳으로', { after: 1200 });
    check(await sees(a, '묵을곳이 없는 밤 2박'), '남은 밤이 있으면 다음 할 일로 알림'); await shot(a, '여러묵을곳-안내');
    step(a, '둘째 묵을곳'); await tap(a, '묵을곳 정하기', { after: 1200 }); await shot(a, '여러묵을곳-목록'); await tap(a, '지도에서 선택하기');
    await t.panTo(a, 135.4985, 34.6655); const h2 = await icon(['lodging']); await sees(a, '여기에서 묵을까요?'); await t.sleep(2500); await shot(a, '여러묵을곳-둘째확인');
    await tap(a, '이곳을 묵을곳으로', { after: 2500 }); await shot(a, '여러묵을곳-완료');
    const s = await snapshot(), l = (await stays(s.trip)).sort((x, y) => x.check_in < y.check_in ? -1 : 1);
    check(l.length === 2 && l[0].check_out === '2027-01-17' && l[1].check_in === '2027-01-17' && l[1].check_out === '2027-01-19' && l[0].saved_id !== l[1].saved_id, `날짜별로 다른 묵을곳: ${h1.name} → ${h2.name}`, JSON.stringify(l));
    await reopen(); await t.panTo(a, 135.5005, 34.6672); await t.still(a); await shot(a, '여러묵을곳-지도');
  }
  const said = await t.text(a); check(!said.includes('숙소') && !said.includes('숙박'), "'묵을곳'으로만 표기");
  check(!a.dialogs.length, '브라우저 alert/confirm 없음', a.dialogs);
} catch (e) { check(false, '시나리오 중단', e.message); await shot(a, 'STOP'); }
await t.finish();
