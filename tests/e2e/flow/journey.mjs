// A whole trip by taps alone, from making it to ending it. RUN: solo (one person, small slips undone, a failing server)
// | group (three people: shared, personal and given quests, everyone's view kept in step, locations, the end).
import * as t from './lib.mjs';
const { check, tap, type, sees, shot, step, api } = t;
const run = process.env.RUN ?? 'solo';
const small = process.env.SMALL ? { width: 320, height: 568 } : {};
const HERE = { longitude: 135.5033, latitude: 34.6686, accuracy: 10 };
const today = n => new Date(Date.now() + 9 * 3600e3 + n * 86400e3).toISOString().slice(0, 10);
const url = '/trips';
const snap = async p => { const trip = (await api(p, url)).body[0]; return { ...(await api(p, `/trips/${trip.id}/snapshot`)).body, trip }; };
/** The words are (not) on that phone within the time a push needs; nobody touches it. */
const shows = async (p, words, gone = false) => { const at = Date.now(); try { await p.page.waitForFunction(([w, g]) => document.body.innerText.includes(w) !== g, [words, gone], { timeout: 8000, polling: 100 }); return Date.now() - at; } catch { return null; } };
const quiet = p => p.page.evaluate(() => { const me = JSON.parse(localStorage.getItem('sb-127-auth-token')).user.id, k = 'tripquest:offline:tutorial-' + me, v = JSON.parse(localStorage.getItem(k) ?? '{"runs":{}}'); for (const id of ['basics', 'arriving']) v.runs[id] = { trip: '', status: 'done', step: 'end', page: 0, reached: 'end' }; localStorage.setItem(k, JSON.stringify(v)); });
const say = p => p.page.locator('[data-testid=toast]').innerText().catch(() => '');
/** A quest without a place, from the quest tab. */
async function make(p, name, who) {
  await tap(p, '퀘스트', { role: 'tab' }); await tap(p, '새 퀘스트'); await tap(p, '직접 만들기'); await type(p, '퀘스트 이름', name);
  if (who) await tap(p, who); await p.page.evaluate(() => document.activeElement?.blur()); await tap(p, '퀘스트 만들기', { after: 700 });
}
const stamp = run + Date.now().toString(36);
const a = await t.phone('A', { permissions: ['geolocation'], ...small }); await a.context.setGeolocation(HERE);
try {
  if (run === 'solo') {
    await t.signup(a, `s.${stamp}@example.test`, '찬이', '남성'); await quiet(a);
    step(a, '여행 생성'); await a.page.goto(t.BASE + '/trip/edit'); await tap(a, '일본', { timeout: 30000 }); await tap(a, '오사카'); await t.pickDates(a, today(0), today(1)); await tap(a, '혼자'); check(await a.page.evaluate(() => [...document.querySelectorAll('[role=button]')].some(e => e.innerText === '혼자' && getComputedStyle(e).backgroundColor !== 'rgb(255, 255, 255)')), '누구와 가는지 선택됨');
    check(await sees(a, '1박 2일'), '기간이 바로 계산되어 보임'); await shot(a, '여행만들기'); await tap(a, '여행 만들기', { after: 1500 });
    check(await sees(a, '여행 준비 0/3', 25000), '혼자 여행: 초대를 빼고 3단계'); await shot(a, '시작');
    step(a, '첫 퀘스트'); await tap(a, '나중에'); await tap(a, '장소 고르기'); await tap(a, '장소 없이 만들기'); await tap(a, '직접 만들기'); await type(a, '퀘스트 이름', '강가에서 쉬기'); await a.page.evaluate(() => document.activeElement?.blur()); await tap(a, '퀘스트 만들기', { after: 500 });
    check(await sees(a, '추적 중인 퀘스트'), '여행 중에는 퀘스트가 앞에 나옴'); check(!/함께|담당/.test((await t.text(a)).split('추적 중인')[1].slice(0, 80)), '혼자면 공동·담당 표시 없음');
    step(a, '실수 되돌리기'); await tap(a, '강가에서 쉬기', { exact: false }); await sees(a, '기록하고 완료'); await shot(a, '퀘스트시트'); await tap(a, '삭제', { after: 300 });
    check(/지웠어요/.test(await say(a)), '삭제 알림', await say(a)); check((await snap(a)).quests.length === 0, '서버에서도 삭제'); await tap(a, '되돌리기', { after: 1200 }); check((await snap(a)).quests[0]?.name === '강가에서 쉬기', '한 번 눌러 되돌림');
    // Refused: said so, and what was written stays to be sent again.
    const answer = status => a.page.route('**/v1/trips/*/actions', r => r.fulfill({ status, contentType: 'application/json', body: '{}' })), heal = () => a.page.unroute('**/v1/trips/*/actions');
    step(a, '서버가 거절'); await answer(422); await make(a, '실패할 퀘스트'); const failed = await t.text(a);
    check(failed.includes('저장하지 못했어요') && !failed.includes('퀘스트를 만들었어요'), '저장 실패를 성공처럼 보이지 않음', failed); await shot(a, '저장실패'); await tap(a, '확인');
    check(await a.page.evaluate(() => [...document.querySelectorAll('input')].some(i => i.value === '실패할 퀘스트')), '실패해도 쓴 내용이 남음'); await heal(); await tap(a, '퀘스트 만들기', { after: 700 }); check((await snap(a)).quests.length === 2, '다시 누르면 저장됨');
    // Down for a moment: kept on the phone, through a relaunch too, and sent once by itself.
    step(a, '서버가 잠시 안 됨'); await answer(503); await make(a, '기다리는 퀘스트'); const kept = await say(a);
    check(/보관했어요/.test(kept) && !/만들었어요|오프라인/.test(kept), '보관했다고 알림', kept); await shot(a, '보관'); check((await snap(a)).quests.length === 2, '서버에는 아직 없음');
    await a.page.reload(); check(await sees(a, '1건이 저장을 기다리고 있어요', 30000), '다시 열어도 기다리는 변경이 남음', await t.text(a)); await heal(); await a.page.reload(); await t.find(a, '퀘스트', { role: 'tab', exact: false, timeout: 30000 });
    let sent = []; for (let n = 0; n < 20 && !sent.length; n++) { await t.sleep(500); sent = (await snap(a)).quests.filter(q => q.name === '기다리는 퀘스트'); } await t.sleep(3500);
    check((await snap(a)).quests.filter(q => q.name === '기다리는 퀘스트').length === 1, '돌아오면 저절로 한 번만 저장됨'); check(!(await t.text(a)).includes('저장을 기다리고 있어요'), '기다림 표시가 사라짐');
    step(a, '완료'); await tap(a, '지도', { role: 'tab' }); await tap(a, '퀘스트', { role: 'tab' }); await tap(a, '강가에서 쉬기'); await tap(a, '기록하고 완료'); await sees(a, '한 줄 기록'); await shot(a, '완료하기'); await tap(a, '기록하고 완료', { after: 1200 });
    check(await sees(a, '퀘스트 완료!'), '완료 축하'); await shot(a, '완료'); check((await snap(a)).quests.some(q => q.status === 'COMPLETED'), '서버에도 완료'); await tap(a, '보상 닫기', { timeout: 1500 }).catch(() => {}); await t.sleep(3500);
    step(a, '내 위치'); await tap(a, '현재 위치 켜기 (실제 여행 모드)', { after: 2500 }); check(await sees(a, '내 위치 표시 중'), '혼자여도 위치 상태가 보임'); await t.panTo(a, 135.51, 34.672); await tap(a, '내 위치로 이동', { after: 1500 });
    const c = await t.camera(a); check(Math.hypot((c.lng - HERE.longitude) * 91500, (c.lat - HERE.latitude) * 111320) < 60, '내 위치 버튼은 끄지 않고 나에게 돌아옴', JSON.stringify(c)); await shot(a, '내위치');
    step(a, '여행 종료'); await tap(a, '여행 일정', { role: 'tab' }); await tap(a, '여행 관리'); await tap(a, '여행 종료'); await tap(a, '종료', { after: 2000 }); check((await snap(a)).trip.status === 'COMPLETED' || (await snap(a)).trip.phase === 'COMPLETED' || await sees(a, '여행 추억 보기'), '여행 종료'); await shot(a, '종료'); await tap(a, '여행 추억 보기'); await t.sleep(800); await shot(a, '추억');
  } else {
    const b = await t.phone('B', { permissions: ['geolocation'], ...small }), c = await t.phone('C', small); await b.context.setGeolocation({ ...HERE, longitude: 135.5050 });
    await Promise.all([t.signup(a, `a.${stamp}@example.test`, '찬이', '남성'), t.signup(b, `b.${stamp}@example.test`, '혜지', '여성'), t.signup(c, `c.${stamp}@example.test`, '민수', '남성')]); await Promise.all([a, b, c].map(quiet));
    step(a, '여행 생성'); await t.makeTrip(a, { name: '셋이 오사카', start: today(0), end: today(1) }); await sees(a, '여행 준비', 25000);
    step(a, '코드 초대'); await tap(a, '여행 일정', { role: 'tab' }); await tap(a, '함께 갈 메이트 초대하기, 아직'); await tap(a, '코드 설정'); await tap(a, '승인 후 참여'); await tap(a, '초대 코드 만들기', { after: 1500 }); await shot(a, '초대');
    const code = (await t.text(a)).match(/[A-Z0-9]{2,6}-[A-Z0-9]{4,8}(?!\*)/)?.[0]; check(!!code, '초대 코드가 바로 보임', code);
    for (const p of [b, c]) { step(p, '참여'); await p.page.goto(t.BASE + '/invite?code=' + encodeURIComponent(code)); await tap(p, '참여하기', { timeout: 20000, after: 1500 }); check(await sees(p, '여행에 참여했어요') && !await p.page.getByRole('button', { name: '확인', exact: true }).count(), `${p.name}: 참여하면 창 없이 바로 지도`); }
    check(await shows(a, '함께하는 사람 3명') !== null || (await tap(a, '여행 일정', { role: 'tab' }), await sees(a, '함께하는 사람 3명', 16000)), 'A 화면에 3명');
    step(a, '담당별 퀘스트'); await make(a, '모두의 건배'); await make(a, '나만의 선물 사기', '나만'); await make(a, '혜지가 길 찾기', '혜지 담당');
    await tap(b, '퀘스트', { role: 'tab' }); check(await shows(b, '혜지가 길 찾기') !== null, '담당 퀘스트가 B에게 실시간으로'); await t.sleep(600); const btext = await t.text(b); check(btext.includes('내 담당') && btext.includes('찬이님이 만듦') && btext.includes('함께'), 'B: 함께·내 담당·만든 사람 구분', btext.slice(0, 700)); await shot(b, 'B-퀘스트');
    await tap(c, '퀘스트', { role: 'tab' }); await t.sleep(600); check((await t.text(c)).includes('혜지 담당'), 'C: 남의 담당으로 보임'); await shot(c, 'C-퀘스트');
    step(b, '완료'); await tap(b, '혜지가 길 찾기'); await tap(b, '기록하고 완료'); await tap(b, '기록하고 완료', { after: 1000 }); check(await sees(b, '퀘스트 완료!'), 'B 완료'); await tap(a, '퀘스트', { role: 'tab' }); await tap(a, '완료', { after: 300 }); check(await shows(a, '혜지가 길 찾기') !== null, 'A의 완료 목록에 실시간 반영'); await shot(a, 'A-완료목록'); await t.sleep(4000);
    step(a, '위치 공유'); for (const p of [a, b]) { await tap(p, '지도', { role: 'tab' }); await tap(p, '메이트와 위치 보기', { exact: false }); await tap(p, '위치 공유 켜기'); await tap(p, '동의하고 켜기', { after: 1500 }); }
    check(await sees(a, '위치 공유 중', 8000), 'A: 공유 중 상태'); check(/실시간 · /.test(await t.text(a)) || await shows(a, '실시간 · ') !== null, 'A가 B의 실시간 상태를 봄'); check((await t.text(a)).includes('위치 공유 안 함'), '공유하지 않는 C는 그렇다고 보임'); await shot(a, '위치패널');
    await tap(a, '지도', { role: 'tab' }); await t.sleep(600); await shot(a, '지도-공유중');
    step(a, '여행 종료'); await tap(a, '여행 일정', { role: 'tab' }); await tap(a, '여행 관리'); await tap(a, '여행 종료'); await tap(a, '종료', { after: 2000 }); check(await sees(a, '여행 추억 보기'), 'A 여행 종료'); await tap(b, '여행 일정', { role: 'tab' }); check(await sees(b, '여행 추억 보기', 20000), 'B에게도 종료 반영'); check(((await api(b, `/trips/${(await api(b, url)).body[0].id}/locations`)).body ?? []).length === 0, '종료하면 저장된 위치 삭제'); await shot(b, 'B-종료');
  }
  check(!a.errors.some(e => /pageerror/.test(e)), '화면 오류 없음', a.errors.filter(e => /pageerror/.test(e)).join('|')); check(!a.dialogs.length, '브라우저 alert/confirm 없음');
} catch (e) { check(false, '시나리오 중단', e.message.slice(0, 400)); await shot(a, 'STOP'); }
await t.finish();
