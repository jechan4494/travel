// A traveller's own level: home town, the forecast of a new trip, and the first expedition to Osaka: 0, 150, 225, 300, 800 XP.
import * as t from './lib.mjs';
const { check, tap, sees, shot, api } = t;
const size = process.env.SMALL ? { width: 320, height: 568 } : {};
const p = await t.phone('A', { ...size, reveal: true });
const day = n => new Date(Date.now() + 9 * 3600e3 + n * 86400e3).toISOString().slice(0, 10);
let trip;
const act = async (operation, payload) => { const r = await api(p, `/trips/${trip}/actions`, 'POST', { operation, payload, request_id: crypto.randomUUID() });
  if (r.status >= 300) throw Error(operation + ' ' + r.status + ' ' + JSON.stringify(r.body)); return r.body; };
const open = async path => { await p.page.goto(t.BASE + path, { waitUntil: 'domcontentloaded' }); };
/** A tab on a freshly opened app. A badge earned meanwhile may pop up first and take the touch: close it, as a person would. */
const tab = async name => { await t.find(p, name, { exact: false, role: 'tab', timeout: 30000 }); await t.sleep(1800);
  if (await t.find(p, '보상 닫기', { timeout: 300 })) await tap(p, '보상 닫기');
  await tap(p, name, { exact: false, role: 'tab', after: 1500 }); };
try {
  // Sign up, and the five steps: closed half way it comes back to the same one.
  t.step(p, '온보딩');
  await open('/account/signup'); await p.page.locator('input').first().waitFor({ timeout: 90000 });
  await t.type(p, '이메일', `tr.${Date.now().toString(36)}@example.test`); await t.type(p, '비밀번호', 'travel-pass-1'); await tap(p, '회원가입');
  await p.page.waitForURL(/onboarding/, { timeout: 30000 });
  check(!(await t.text(p)).includes('건너뛰기'), '닉네임은 건너뛸 수 없음');
  await t.type(p, '닉네임', '찬이'); await tap(p, '남성'); await tap(p, '다음'); await tap(p, '혼자', { exact: false }); await tap(p, '다음');
  await sees(p, '3/5'); await open('/'); check(await sees(p, '3/5', 30000), '닫아도 하던 단계로', await t.text(p));
  await tap(p, '이 캐릭터로 할게요'); check(await sees(p, '당신의 모험은 어디에서 시작되나요?'), '출발지 단계'); check(!!await t.find(p, '나중에 설정하기'), '거주지만 건너뛰기');
  await t.type(p, '도시 이름', '서울'); check(await sees(p, '대한민국'), '도시 검색'); await shot(p, '출발지');
  await tap(p, '서울', { exact: false }); await tap(p, '저장'); check(await sees(p, '대한민국 서울에서 출발해요'), '사는 도시 저장', await t.text(p));
  await tap(p, '다음'); check(await sees(p, '모험 준비가 끝났어요!'), '안내 단계'); await shot(p, '안내');
  // Someone who has seen the tutorial.
  await p.page.evaluate(() => { const me = JSON.parse(localStorage.getItem('sb-127-auth-token')).user.id;
    localStorage.setItem('tripquest:offline:tutorial-' + me, JSON.stringify({ v: 1, active: null, runs: { basics: { trip: '', status: 'done', step: 'end', page: 0, reached: 'end' } } })); });
  await tap(p, '첫 여행 만들기', { after: 1500 }); check(p.page.url().includes('/trip/edit'), '첫 여행 만들기로'); await p.page.reload();
  t.step(p, '새 여행'); await p.page.locator('[placeholder*="오사카"], [placeholder*="비워"]').first().waitFor({ timeout: 30000 });
  await tap(p, '일본'); await tap(p, '오사카'); await t.pickDates(p, day(20), day(21));
  check(await sees(p, '이번 원정에서 최대 +800 XP'), '예상 보상', await t.text(p)); check(await sees(p, '미식과 네온의 도시'), '도시 테마'); check(await sees(p, '처음 가는 나라예요!'), '첫 방문');
  await p.page.getByText('이번 원정에서 최대').scrollIntoViewIfNeeded(); await shot(p, '예상-보상');
  await tap(p, '여행 만들기', { after: 1500 });
  check(await sees(p, '새 원정이 생겼어요'), '원정 공개', await t.text(p)); check(await sees(p, '네온의 도시') && await sees(p, '쿠이다오레'), '오사카 퀘스트');
  check(await sees(p, '서울에서 829km'), '내 출발지와 거리', await t.text(p)); await shot(p, '원정-공개');
  await tap(p, '원정 퀘스트 확인하기', { after: 1500 }); check(await sees(p, '내 원정 퀘스트 0/4'), '퀘스트 탭으로', await t.text(p));
  // The trip itself through the API, in the past two days so that it can be ended here.
  const made = await api(p, '/trips', 'POST', { name: '원정 시험', country: '일본', city: '오사카', start_date: day(-1), end_date: day(0), timezone: 'Asia/Tokyo', relation: 'solo' });
  // The one made on screen goes again: nothing was done on it, so it costs nothing.
  for (const old of (await api(p, '/trips')).body.filter(x => x.id !== trip && x.id !== made.body.id)) await api(p, `/trips/${old.id}?revision=${old.revision}`, 'DELETE');
  trip = made.body.id;
  const expedition = async () => (await api(p, `/trips/${trip}/expedition`)).body;
  const xp = async () => (await api(p, '/me/traveler')).body.xp;
  const at = { lat: 34.69, lng: 135.5 };
  // Every category, so that whichever quest was recommended has its place.
  const places = {}; for (const category of ['sight', 'food', 'shop', 'cafe']) places[category] = (await act('spot', { name: '장소 ' + category, category, ...at })).id;
  check(await xp() === 0, '여행 만들기만으로는 0');
  t.step(p, '시작'); await open('/'); await tab('퀘스트');
  check(await sees(p, '내 원정 퀘스트 0/4'), '퀘스트 4개', await t.text(p)); await shot(p, '퀘스트');
  await tap(p, '내 원정 시작하기', { after: 1500 }); check(await sees(p, '떠날 준비가 되었나요?') && await sees(p, '서울 → 오사카 · 829km'), '출발 확인', await t.text(p)); await shot(p, '출발-확인');
  await tap(p, '모험 시작하기', { after: 1800 }); check((await expedition()).state === 'started', '내 원정 시작'); check(await p.page.evaluate(() => document.querySelectorAll('.maplibregl-canvas').length) === 1, '지도는 하나만');
  await tap(p, '다른 퀘스트', { after: 800 }); check(await sees(p, '나에게만 적용되고'), '후보 보기'); await shot(p, '교체');
  const before = (await expedition()).quests[0]; await tap(p, before.options[0].name, { after: 1500 });
  check((await expedition()).quests[0].template === before.options[0].id, '고른 퀘스트로 바뀜');
  // Whatever it asks for is there now, except a day plan.
  if (!(await expedition()).quests[0].ready) await api(p, `/trips/${trip}/expedition/quests/prep`, 'PUT', { template: [before, ...before.options].map(o => o.template ?? o.id).find(id => id !== 'prep-route') });
  await open('/'); await tab('퀘스트');
  await tap(p, '내 계획 확인 완료', { after: 1500 }); check(await sees(p, '완료 · 첫 활동 때 지급'), '준비 보상은 대기', await t.text(p)); check(await xp() === 0, '준비만으로는 0');
  t.step(p, '활동');
  const choose = async (slot, template) => { const q = (await expedition()).quests.find(q => q.slot === slot); if (q.template !== template && q.options.some(o => o.id === template)) await api(p, `/trips/${trip}/expedition/quests/${slot}`, 'PUT', { template }); return (await expedition()).quests.find(q => q.slot === slot).template; };
  const explore = await choose('explore', 'explore-any'), where = { 'explore-rest': 'cafe', 'explore-walk': 'shop' }[explore] ?? 'sight';
  await act('visit', { saved_id: places[where], manual: false, gps: { ...at, accuracy: 5 } });
  check(await xp() === 150, '첫 도착 + 준비 = 150', await xp());
  check(await sees(p, '원정 퀘스트 완료!'), '저장하면 바로 보상 연출', await t.text(p)); check((await t.text(p)).includes('Lv.1 → Lv.2'), '레벨 업'); await shot(p, '보상');
  await tap(p, '일기도 남기기 +75 XP', { timeout: 3000 }); check(await sees(p, '일기 저장'), '팝업에서 일기로');
  await t.type(p, '멤버에게 공유할 여행 일기', '아침 일찍 나와서 천천히 걸으며 골목과 가게를 하나씩 구경한 날, 오래 기억하고 싶다.'); await tap(p, '일기 저장', { after: 1500 });
  check(await xp() === 225, '일기 = 225', await xp());
  const local = await choose('local', 'local-culture');
  await act('record', { kind: local === 'local-culture' ? 'shop' : 'food', together: false, saved_id: places[where], title: '골목 가게 구경' });
  check(await xp() === 300, '현지 경험 = 300', await xp()); await t.sleep(1500);
  t.step(p, '정산'); await open('/'); await tab('퀘스트');
  check(await sees(p, '내 원정 퀘스트 4/4'), '4개 완료', await t.text(p));
  await tap(p, '내 원정 마치기', { after: 900 }); check(await sees(p, '보상을 확인하세요') && await sees(p, '추가로 받을 경험치 500 XP'), '정산 미리보기', await t.text(p));
  check(await sees(p, '총 800 XP 중 300 XP는 이미 받았어요.'), '합계'); await shot(p, '미리보기');
  await tap(p, '보상 정산하기', { after: 600 }); await tap(p, '마치기', { after: 1200 });
  check(await sees(p, '원정을 완료했어요!'), '결과 화면', await t.text(p)); check(await sees(p, 'Lv.3 → Lv.5 방랑자'), 'Lv.5 방랑자', await t.text(p)); check(await sees(p, '+800 XP'), '이번 원정 합계'); await shot(p, '결과');
  check(await xp() === 800, '누적 800', await xp());
  await p.page.reload(); check(await sees(p, '원정을 완료했어요!', 30000), '결과 다시 열기'); check(!(await t.text(p)).includes('Lv.3 →'), '레벨 업은 한 번만'); check(await xp() === 800, '다시 열어도 800');
  await tap(p, '홈으로', { after: 1500 }); await t.sleep(1500); check(!await t.find(p, '보상 닫기', { timeout: 500 }), '지도에서 또 축하하지 않음');
  await open('/'); await tab('마이'); await shot(p, '마이-뒤');
  check(await sees(p, '누적 800 XP'), '누적 경험치 표시', await t.text(p)); check(await sees(p, '방랑자'), '등급');
  await tap(p, '여행자 가이드', { exact: false, after: 900 }); check(await sees(p, '경험치는 언제 받나요?'), '가이드'); await shot(p, '가이드');
  // The map home.
  await open('/'); await t.find(p, '지도', { role: 'tab', timeout: 30000 }); await t.sleep(1800); await tap(p, '시트 펼치기', { after: 1200 });
  check(await sees(p, 'Lv.5 방랑자') && await sees(p, '오사카 원정 · 퀘스트 4/4 · +800 XP'), '지도 홈의 여행자 카드', await t.text(p)); await shot(p, '홈');
  await tap(p, '원정 결과 보기', { after: 1200 }); check(await sees(p, '원정을 완료했어요!'), '홈에서 결과로');
  check(!p.errors.filter(e => e.startsWith('pageerror')).length, '화면 오류 없음', p.errors);
} catch (e) { check(false, '중단', e.stack); await shot(p, 'FAIL').catch(() => {}); }
await t.finish();
