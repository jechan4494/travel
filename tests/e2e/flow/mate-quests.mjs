// Whatever a mate adds shows up in my quest list by itself, whether it has a date or not. SMALL=1 for 320 × 568.
import * as t from './lib.mjs';
const { check, tap, sees, shot, api } = t, small = process.env.SMALL ? { width: 320, height: 568 } : {};
const a = await t.phone('A', small), b = await t.phone('B', small);
const day = n => new Date(Date.now() + 9 * 3600e3 + n * 86400e3).toISOString().slice(0, 10);
try {
  const s = Date.now().toString(36); await Promise.all([t.signup(a, `qa.${s}@example.test`, '찬이', '남성'), t.signup(b, `qb.${s}@example.test`, '혜지', '여성')]);
  const trip = (await api(a, '/trips', 'POST', { name: '퀘스트 여행', country: '일본', city: '오사카', start_date: day(0), end_date: day(2), timezone: 'Asia/Tokyo', relation: 'couple' })).body;
  const B = await b.page.evaluate(() => JSON.parse(localStorage.getItem('sb-127-auth-token')).user.id);
  await api(a, '/friends/requests', 'POST', { user_id: B, relation: 'lover' }); await api(a, '/friends/find', 'POST', { code: b.code }); await api(a, '/friends/requests', 'POST', { user_id: B, relation: 'lover' });
  const asked = (await api(b, '/friends/requests')).body; await api(b, '/friends/requests/' + (asked.received ?? asked.incoming)[0].id, 'POST', { accept: true, relation: 'lover' }); await api(a, `/trips/${trip.id}/invitations`, 'POST', { users: [B] });
  await b.page.goto(t.BASE + '/notifications'); await tap(b, '초대했어요', { exact: false, timeout: 20000, after: 1000 }); await tap(b, '참여하기', { timeout: 20000, after: 1500 });
  const quest = (p, name, due, more = {}) => api(p, `/trips/${trip.id}/actions`, 'POST', { request_id: crypto.randomUUID(), operation: 'quest_create', payload: { name, category: 'free', proof: 'auto', saved_id: null, day: due, description: '', kind: 'SUB', priority: 3, reward: 100, menu: null, activity: null, budget: null, budget_currency: null, target: 'all', assignees: [], together: false, ...more } });
  check((await quest(a, '내 오늘 퀘스트', day(0))).status < 300, '내 오늘 퀘스트 준비');
  await a.page.evaluate(() => { const me = JSON.parse(localStorage.getItem('sb-127-auth-token')).user.id, k = 'tripquest:offline:tutorial-' + me, v = JSON.parse(localStorage.getItem(k)); v.runs.day = v.runs.arrival = { trip: '', status: 'done', step: 'end', page: 0, reached: 'end' }; localStorage.setItem(k, JSON.stringify(v)); });
  await a.page.goto(t.BASE + '/'); await sees(a, '퀘스트 여행', 25000); await t.sleep(2000); for (const l of ['지도 둘러보기', '나중에 정하기', '앱 사용법 그만 보기']) if (await t.find(a, l, { timeout: 400 })) await tap(a, l, { after: 500 });
  await tap(a, '퀘스트', { role: 'tab', after: 1200, exact: false }); check(await sees(a, '내 오늘 퀘스트', 8000), '퀘스트 목록이 열려 있음');
  // Nothing is pressed on A from here on.
  for (const [name, due, more, what] of [['상대 언제든', null, {}, '날짜 없는 퀘스트'], ['상대 내일', day(1), {}, '내일 퀘스트'], ['상대 혼자', null, { target: 'me' }, '상대 혼자 하는 퀘스트']]) {
    const made = await quest(b, name, due, more), at = Date.now(), card = a.page.locator(`[aria-label="${name}"]`);
    const seen = await card.first().waitFor({ state: 'attached', timeout: 9000 }).then(() => true, () => false); check(made.status < 300 && seen, `상대의 ${what}가 저절로 보임 (${Date.now() - at}ms)`); }
  await shot(a, '목록'); const text = await t.text(a); check(/언제든/.test(text) && /다른 날/.test(text), '언제 하는 퀘스트인지 나뉘어 보임'); check(/혜지의 새 퀘스트/.test(text), '상대가 새로 만든 것 표시');
  await a.page.reload(); await sees(a, '퀘스트 여행', 25000); await t.sleep(1500); await tap(a, '퀘스트', { role: 'tab', after: 1200, exact: false }); check(!/혜지의 새 퀘스트/.test(await t.text(a)), '한 번 본 뒤에는 새 표시가 사라짐');
  check(![a, b].some(p => p.errors.some(e => /pageerror/.test(e))), '화면 오류 없음');
} catch (e) { check(false, '시나리오 중단', e.message.slice(0, 500)); await shot(a, 'STOP'); }
await t.finish();
