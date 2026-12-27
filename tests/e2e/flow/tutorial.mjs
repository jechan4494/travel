// The tutorial of a first trip, tapped through on the real web app. RUN picks one so they can run side by side:
// full (overnight trip, every step) | day (day trip, alone, small phone, then the ACTIVE-trip guide) | stop (close, resume,
// replay, second trip) | trouble (killed app, slow map, no network, failing server, deleted trip).
import * as t from './lib.mjs';
const { check, tap, sees, shot, step, api } = t;
const run = process.env.RUN ?? 'full';
const small = run === 'day';
const a = await t.phone('A', small ? { width: 320, height: 568 } : {});
const trips = async () => (await api(a, '/trips')).body;
const snapshot = async () => { const trip = (await trips())[0]; return { ...(await api(a, `/trips/${trip.id}/snapshot`)).body, trip }; };
const stays = async trip => { const r = await api(a, `/trips/${trip.id}/stays`); return Array.isArray(r.body) ? r.body : r.body.stays ?? r.body; };
const book = () => a.page.evaluate(() => { const k = Object.keys(localStorage).find(k => k.startsWith('tripquest:offline:tutorial-')); return k ? JSON.parse(localStorage.getItem(k)) : null; });
const bubble = () => a.page.evaluate(() => document.querySelector('[data-testid="coach-bubble"]')?.innerText ?? '');
const says = async (words, timeout = 15000) => { try { await a.page.waitForFunction(w => document.querySelector('[data-testid="coach-bubble"]')?.innerText.includes(w), words, { timeout, polling: 150 }); return true; } catch { return false; } };
const box = id => a.page.evaluate(id => { const r = document.querySelector(`[data-testid="${id}"]`)?.getBoundingClientRect(); return r ? { x: r.x, y: r.y, r: r.right, b: r.bottom } : null; }, id);
/** The spotlight is on the control of this name, and the bubble covers neither it nor leaves the screen. */
async function lit(label, what = label, exact = true) {
  let last = null;
  for (let i = 0; i < 30; i++) {
    await t.sleep(200);
    const hole = await box('coach-hole'), talk = await box('coach-bubble');
    const target = await a.page.evaluate(([label, exact]) => { const all = [...document.querySelectorAll('[role=button],[role=tab]')].filter(e => ((e.getAttribute('aria-label') ?? '') === label || (e.innerText ?? '').trim() === label || (!exact && (e.innerText ?? '').includes(label))) && e.getClientRects().length);
      return all.map(e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, r: r.right, b: r.bottom }; }); }, [label, exact]);
    const size = a.page.viewportSize();
    last = { hole, talk, target };
    if (!hole || !talk) continue;
    const on = target.some(k => k.x >= hole.x - 2 && k.r <= hole.r + 2 && k.y >= hole.y - 2 && k.b <= hole.b + 2);
    const apart = talk.y >= hole.b - 1 || talk.b <= hole.y + 1;
    if (on && apart && talk.y >= 0 && talk.b <= size.height) return check(true, `강조: ${what}`);
  }
  await shot(a, 'FAIL-lit'); return check(false, `강조: ${what}`, JSON.stringify(last));
}
const unlit = async what => { await t.sleep(700); return check(!(await box('coach-hole')), what); };
async function icon(cls) {
  for (let i = 0; i < 6; i++) {
    await t.still(a); await t.sleep(700);
    const h = a.page.viewportSize();
    const list = (await t.pois(a)).filter(p => p.free && p.name && cls.includes(p.cls)).sort((x, y) => Math.hypot(x.x - h.width / 2, x.y - h.height / 2) - Math.hypot(y.x - h.width / 2, y.y - h.height / 2));
    if (list[0]) { await t.tapAt(a, list[0].x, list[0].y, 1200); return list[0]; }
  }
  throw Error('no icon of ' + cls);
}
const anywhere = ['restaurant', 'cafe', 'fast_food', 'shop', 'attraction', 'bar', 'grocery', 'clothing_store'];
const reopen = async () => { await a.page.goto('about:blank'); await a.page.goto(t.BASE + '/'); await sees(a, '오사카', 25000); await t.sleep(3000); };
const settings = async () => { await a.page.goto(t.BASE + '/settings'); await sees(a, '도움말', 25000); };
const only = async () => { const s = await t.text(a); return !/이번 여행은 어디에서 묵을까요|이제 어디로 떠나볼까요|새로운 퀘스트가 등록됐어요/.test(s); };
const trip = (name, start = '2027-01-16', end = '2027-01-17') => t.makeTrip(a, { name, start, end });
const placeByTap = async () => { const p = await icon(anywhere); return p; };
try {
  await t.signup(a, `tut.${run}.${Date.now().toString(36)}@example.test`, '찬이', '남성', { tutorial: true });
  check(!(await box('coach')), '여행이 없으면 튜토리얼이 시작되지 않음');
  if (run === 'full') {
    await trip('오사카 첫 여행'); step(a, '1 지도');
    check(await says('우리의 여행 지도야', 30000), '첫 여행 생성 → 튜토리얼 자동 시작'); check(/1\/8/.test(await bubble()), '진행 단계 1/8', await bubble());
    check(await only(), '기존 안내 팝업과 동시에 뜨지 않음'); await shot(a, '1-지도');
    await t.panTo(a, 135.5033945, 34.6685765); check(await says('여행 지도야'), '안내 중에도 지도를 자유롭게 움직임');
    await tap(a, '다음'); step(a, '2 묵을곳'); check(await says('묵을곳을 등록해 보자'), '2단계 문구'); await lit('묵을곳 정하기'); await shot(a, '2-묵을곳');
    await tap(a, '묵을곳 정하기'); check(await says('묵을 건물을 눌러 봐'), '버튼만 눌러서는 넘어가지 않고 다음 행동을 안내'); await unlit('지도를 고르는 동안 어둡게 하지 않음'); await shot(a, '2-고르기');
    await icon(['lodging']); await sees(a, '여기에서 묵을까요?'); await lit('이곳을 묵을곳으로'); await shot(a, '2-저장');
    check((await stays((await trips())[0])).length === 0, '저장 전에는 데이터 없음');
    await tap(a, '이곳을 묵을곳으로', { after: 300 }); step(a, '3 장소'); check(await says('가보고 싶은 장소를 지도에서'), '실제 저장된 뒤 3단계로 자동 전환'); check(await only(), '첫 퀘스트 팝업과 겹치지 않음');
    check((await stays((await trips())[0])).length === 1, '묵을곳이 실제로 저장됨'); await t.sleep(900); await shot(a, '3-장소');
    await placeByTap(); step(a, '4 여기가자'); check(await says('‘여기가자!’를 눌러 봐'), '장소를 고르면 4단계'); await lit('여기가자!'); await shot(a, '4-여기가자');
    await tap(a, '여기가자!', { after: 1500 }); step(a, '5 퀘스트'); check(await says('퀘스트를 만들어 보자'), '장소 저장과 목적지 지정 후 5단계');
    check((await snapshot()).places.length === 2, '방문할 장소가 실제로 저장됨'); await t.sleep(500); await lit('첫 퀘스트 만들기'); await shot(a, '5-퀘스트');
    await tap(a, '이전'); check(await says('4/8'), '이전: 지난 단계 다시 보기'); await tap(a, '다음'); check(await says('5/8'), '다음: 하던 단계로');
    await tap(a, '첫 퀘스트 만들기'); check(await says('지도에서 눌러 봐'), '장소 고르기 안내'); await placeByTap();
    await lit('퀘스트 만들기', '장소의 퀘스트 만들기'); await tap(a, '퀘스트 만들기'); check(await says('무엇을 할지 고르고'), '퀘스트 작성 안내'); await t.sleep(600); await shot(a, '5-작성');
    await tap(a, '퀘스트 만들기', { after: 300 }); step(a, '6 완료 연습'); check(await says('연습용이니까'), '퀘스트 저장 후 6단계'); check(await only(), '등록 팝업과 겹치지 않음');
    const before = await snapshot(); check(before.quests.length === 1, '첫 퀘스트가 실제로 저장됨'); await t.sleep(400); await shot(a, '6-연습');
    const calls = []; const spy = r => { if (r.method() !== 'GET' && r.url().includes(':8100')) calls.push(r.method() + ' ' + r.url()); }; a.page.on('request', spy);
    await tap(a, '도착했어요'); await tap(a, '사진 남기기'); await tap(a, '퀘스트 완료'); check(await says('바로 그거야'), '연습 완료'); await shot(a, '6-연습완료');
    const after = await snapshot(); a.page.off('request', spy);
    check(!calls.length, '연습은 서버에 아무것도 보내지 않음', calls); check(JSON.stringify([before.quests, before.visits, before.xp, before.experiences, before.photos]) === JSON.stringify([after.quests, after.visits, after.xp, after.experiences, after.photos]), '연습 후 퀘스트·방문·경험치·기록·사진 그대로');
    await tap(a, '다음'); step(a, '7 초대'); check(await says('초대해 봐'), '7단계'); await lit('여행 일정'); await shot(a, '7-초대');
    await tap(a, '여행 일정'); await lit('초대 코드 만들기'); await shot(a, '7-코드만들기'); await tap(a, '초대 코드 만들기', { after: 1200 }); check(await says('자동으로 보내지는 않아'), '코드 확인 안내'); await t.sleep(1200); await shot(a, '7-코드');
    check((await api(a, '/notifications')).status === 200 && !(await snapshot()).members[1], '초대가 자동으로 발송되지 않음');
    await tap(a, '다음'); step(a, '8 캐릭터·위치'); check(await says('네가 동의할 때만'), '8단계: 위치 공유 설명'); await t.sleep(1500); await shot(a, '8-위치');
    check(!(await snapshot()).me?.sharing, '위치 공유가 저절로 켜지지 않음'); await tap(a, '다음'); await lit('마이'); await tap(a, '마이'); check(await says('꾸밀 수 있어'), '캐릭터 안내'); await t.sleep(900); await shot(a, '8-캐릭터');
    await tap(a, '다음'); check(await sees(a, '이제 여행을 떠날 준비가 끝났어!'), '마무리 문구'); await t.sleep(600); await shot(a, '9-끝'); await tap(a, '좋아, 출발!');
    check((await book()).runs.basics.status === 'done', '완료 상태 저장'); await reopen(); check(!(await box('coach')) && await only(), '재실행해도 반복 없음');
    await trip('오사카 두 번째', '2027-02-10', '2027-02-11'); check(await sees(a, '이번 여행은 어디에서 묵을까요?', 25000), '두 번째 여행은 기존 안내만'); check(!(await box('coach')), '두 번째 여행에 튜토리얼 없음');
  }
  if (run === 'day') {
    const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
    await trip('오사카 당일', today, today); check(await says('여행 지도야', 30000), '작은 화면(320×568)에서 시작'); check(/1\/7/.test(await bubble()), '당일치기는 7단계(묵을곳 없음)', await bubble());
    await shot(a, '작은화면-1'); await tap(a, '다음'); check(await says('가보고 싶은 장소'), '묵을곳을 건너뛰고 장소로'); await lit('장소 검색 열기'); await shot(a, '작은화면-장소');
    await tap(a, '장소 검색 열기'); await t.type(a, '장소 검색', '도톤보리'); await tap(a, '검색', { after: 2500 }); check(await says('목록에서 골라', 30000), '검색으로 장소 찾기'); await shot(a, '작은화면-검색');
    await a.page.locator('[aria-label*="도톤보리"], [aria-label*="道頓堀"], [aria-label*="Dotonbori"]').filter({ visible: true }).last().tap(); check(await says('여기가자'), '검색 결과 선택 → 4단계'); await lit('여기가자!'); await shot(a, '작은화면-여기가자');
    await tap(a, '여기가자!', { after: 1500 }); await lit('첫 퀘스트를 만들어요', '검색창이 열려 있어도 첫 퀘스트 카드', false); await shot(a, '작은화면-퀘스트'); await tap(a, '첫 퀘스트를 만들어요', { exact: false }); await tap(a, '장소 없이 만들기'); await t.sleep(900); await shot(a, '작은화면-작성');
    check(/퀘스트 만들기/.test(await bubble()), '가려진 버튼은 위치를 말로 안내', await bubble()); await t.type(a, '퀘스트 이름', '야경 보기'); await a.page.evaluate(() => document.activeElement?.blur()); await tap(a, '퀘스트 만들기', { after: 400 });
    check(await says('연습용이니까'), '퀘스트 저장 → 완료 연습'); await t.sleep(500); await shot(a, '작은화면-연습');
    const p = await box('coach-practice'), b = await box('coach-bubble'); check(p.y >= 0 && b.b <= 568 && p.b <= b.y, '작은 화면에 연습 카드와 말풍선이 모두 들어감', JSON.stringify([p, b]));
    await tap(a, '건너뛰기'); check(await says('초대해 봐'), '연습 건너뛰기'); await tap(a, '혼자 가는 여행이야'); check(await says('내 캐릭터'), '혼자 여행: 초대와 위치 공유를 건너뛰고 캐릭터로', await bubble());
    await tap(a, '마이'); await t.sleep(1500); await shot(a, '작은화면-캐릭터'); await tap(a, '다음'); await tap(a, '좋아, 출발!'); check(!(await box('coach')), '끝난 직후 다른 안내가 이어 뜨지 않음');
    await reopen(); check(await says('현재 위치를 켜면', 12000), '여행 중 재실행: 필요한 때에 도착 안내'); await lit('현재 위치 켜기 (실제 여행 모드)'); await shot(a, '작은화면-도착안내');
    // The browser refuses the location: the app's own help shows, never together with the tutorial.
    await tap(a, '현재 위치 켜기 (실제 여행 모드)', { after: 2500 }); await shot(a, '작은화면-권한거부'); check(!(await box('coach')) && (await t.text(a)).includes('위치'), '위치 권한 거부: 권한 안내만 보임');
    check(!(await snapshot()).me?.sharing, '위치 공유는 꺼진 채');
  }
  if (run === 'stop') {
    await trip('오사카 중단'); await says('여행 지도야', 30000); await tap(a, '다음'); await tap(a, '건너뛰기'); check(await says('가보고 싶은 장소'), '단계 건너뛰기');
    await reopen(); check(await says('가보고 싶은 장소', 12000), '강제 종료 후 재실행: 같은 단계부터'); await tap(a, '앱 사용법 그만 보기'); await t.sleep(600);
    check(!(await box('coach')) && await only(), '전체 종료: 바로 사라지고 다른 팝업도 없음'); check((await book()).runs.basics.step === 'place', '멈춘 단계 저장'); await shot(a, '종료후');
    await reopen(); check(!(await box('coach')) && await only(), '종료 후 재실행: 다시 뜨지 않음');
    await settings(); await a.page.getByText('도움말').scrollIntoViewIfNeeded(); await shot(a, '설정'); await tap(a, '앱 사용법 이어서 보기', { after: 1500 }); check(await says('3/8', 20000), '설정에서 이어서 보기'); await tap(a, '앱 사용법 그만 보기');
    await settings(); await tap(a, '앱 사용법 다시 보기', { after: 1500 }); check(await says('1/8', 20000), '설정에서 처음부터 다시 보기'); await tap(a, '다음'); check(await says('2/8'), '다시 보기: 저장을 강요하지 않고 다음'); await lit('묵을곳 정하기'); await tap(a, '앱 사용법 그만 보기');
    await trip('오사카 새 여행', '2027-02-10', '2027-02-11'); check(await sees(a, '이번 여행은 어디에서 묵을까요?', 25000) && !(await box('coach')), '종료한 사람의 새 여행에 자동 실행 없음'); await tap(a, '나중에 정하기'); await tap(a, '지도 둘러보기');
    // Someone who used the app before the tutorial existed: trips of their own, nothing stored about it.
    await a.page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.includes('tutorial-')) localStorage.removeItem(k); }); await reopen(); check(!(await box('coach')), '기존 사용자: 앱을 열어도 튜토리얼 없음');
    await trip('오사카 기존 사용자', '2027-03-10', '2027-03-11'); await sees(a, '이번 여행은 어디에서 묵을까요?', 25000); check(!(await box('coach')), '기존 사용자: 새 여행에도 자동 실행 없음');
  }
  if (run === 'trouble') {
    // The map's tiles and style never arrive at first.
    await a.page.route(/openfreemap/, () => {}); await trip('오사카 문제'); check(await says('지도를 펼치는 중', 30000), '지도 로딩 지연: 기다린다고 말하고 다음을 막음'); check(!/다음/.test(await bubble()) && /건너뛰기/.test(await bubble()), '지도가 없어도 건너뛰기는 가능', await bubble()); await shot(a, '지도지연');
    await a.page.unroute(/openfreemap/); await reopen(); check(await says('우리의 여행 지도야', 15000), '지도가 뜨면 이어짐'); await tap(a, '다음'); await tap(a, '건너뛰기');
    await placeByTap(); await lit('여기가자!');
    await a.page.route('**/v1/trips/*/actions', r => r.fulfill({ status: 503, body: '{}' })); await tap(a, '여기가자!', { after: 1500 }); await shot(a, '저장실패-팝업');
    await tap(a, '확인'); check(await says('한 번 더 눌러 보거나'), '저장 실패: 넘어가지 않고 재시도 안내'); check(/4\/8/.test(await bubble()), '저장 실패: 단계 유지', await bubble()); check((await snapshot()).places.length === 0, '저장 실패: 데이터 없음'); await t.sleep(400); await shot(a, '저장실패');
    await a.page.unroute('**/v1/trips/*/actions'); await tap(a, '여기가자!', { after: 1500 }); check(await says('5/8'), '다시 눌러 성공하면 다음 단계');
    await a.context.setOffline(true); check(await says('연결이 끊겼어', 20000), '오프라인 안내'); await shot(a, '오프라인'); await tap(a, '건너뛰기'); check(await says('연습용이니까'), '오프라인에서도 건너뛰기'); await a.context.setOffline(false);
    // Another screen on top, then back.
    await tap(a, '건너뛰기'); await a.page.evaluate(() => globalThis.scrollTo(0, 0)); await lit('여행 일정'); await tap(a, '오사카 문제', { exact: false, after: 1500 }); await shot(a, '다른화면');
    const mine = (await trips())[0]; await a.page.goto(t.BASE + '/'); check(await says('초대해 봐', 25000), '다른 화면에서 돌아와도 이어짐');
    const gone = await api(a, `/trips/${mine.id}?revision=${mine.revision}`, 'DELETE'); check(gone.status < 300, '여행 삭제', JSON.stringify(gone)); await a.page.goto('about:blank'); await a.page.goto(t.BASE + '/'); await t.sleep(5000); check(!(await box('coach')), '여행 삭제: 튜토리얼이 남아 있지 않음'); await shot(a, '삭제후');
    await trip('오사카 다시'); check(await says('1/8', 30000), '삭제 후 다시 만든 첫 여행에서 처음부터');
  }
  check(!a.errors.some(e => /pageerror/.test(e)), '화면 오류 없음', a.errors.filter(e => /pageerror/.test(e)).join(' | ')); check(!a.dialogs.length, '브라우저 alert/confirm 없음', a.dialogs);
} catch (e) { check(false, '시나리오 중단', e.message); await shot(a, 'STOP'); }
await t.finish();
