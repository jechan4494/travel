// The shared itinerary on two phones: dragging, booked stops, another day, a refused change, and the numbers on the map.
import { readFileSync } from 'node:fs';
import * as t from './lib.mjs';
const { check, tap, sees, shot, api } = t;
const small = process.env.SMALL ? { width: 320, height: 568 } : {};
const a = await t.phone('A', small), b = await t.phone('B', small);
const rid = () => crypto.randomUUID();
const GUIDES = [...readFileSync(new URL('../../../src/features/tutorial/guides.ts', import.meta.url), 'utf8').matchAll(/^\s*(?:export const \w+: Guide = \{ )?id: '(\w+)'/gm)].map(m => m[1]);
let trip;
const act = async (p, operation, payload) => { const r = await api(p, `/trips/${trip.id}/actions`, 'POST', { operation, payload, request_id: rid() }); if (r.status >= 300) console.log('  act', operation, r.status, JSON.stringify(r.body)); return r.body; };
const snap = async () => (await api(a, `/trips/${trip.id}/snapshot`)).body;
const day = n => new Date(Date.now() + 9 * 3600e3 + n * 86400e3).toISOString().slice(0, 10);
const names = async d => { const s = await snap(); return s.items.filter(i => i.day === d).map(i => s.places.find(p => p.id === i.saved_id).name).join(''); };
/** The stops as they stand on that screen, top to bottom. */
const shown = p => p.page.evaluate(() => [...document.querySelectorAll('[aria-label]')].filter(e => /^[가-힣], \d\d:\d\d$/.test(e.getAttribute('aria-label')) && e.getClientRects().length)
  .sort((x, y) => x.getBoundingClientRect().y - y.getBoundingClientRect().y).map(e => e.getAttribute('aria-label')[0]).join(''));
const until = async (get, want, ms = 6000) => { const at = Date.now(); let last; while (Date.now() - at < ms) { last = await get(); if (last === want) return Date.now() - at; await t.sleep(100); } console.log('  last', last, 'wanted', want); return null; };
const grip = (p, name) => p.page.locator(`[aria-label="${name} 끌어서 순서 변경"]`).boundingBox();
/** One finger, in small steps, as a hand does it. `hold`: look before letting go. */
async function drag(p, from, to, hold) {
  // In the middle of the screen: near an edge the page scrolls along, which is right but lands elsewhere.
  await p.page.evaluate(([x, y]) => { const e = n => document.querySelector(`[aria-label="${n} 끌어서 순서 변경"]`), a = e(x), mid = (a.getBoundingClientRect().y + e(y).getBoundingClientRect().y) / 2; let s = a; while (s && !(s.scrollHeight > s.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(s).overflowY))) s = s.parentElement; s?.scrollBy(0, mid - innerHeight / 2); }, [from, to]); await t.sleep(500);
  const f = await grip(p, from), g = await grip(p, to), c = await p.context.newCDPSession(p.page), x = f.x + f.width / 2; let y = f.y + f.height / 2; const end = g.y + g.height / 2 + (g.y > f.y ? 14 : -14);
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await t.sleep(320);
  for (let i = 1; i <= 16; i++) { await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + (end - y) * i / 16 }] }); await t.sleep(25); }
  await t.sleep(250); await hold?.(); await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await t.sleep(200);
}
const numbers = p => p.page.evaluate(async () => { const f = await globalThis.__tripquestMap.getSource('saved').getData?.() ?? globalThis.__tripquestMap.getSource('saved')._data; return (f.geojson ?? f).features.filter(x => x.properties.order).map(x => x.properties.name + x.properties.order).sort().join(' '); });
try {
  const stamp = Date.now().toString(36);
  await Promise.all([t.signup(a, `pa.${stamp}@example.test`, '찬이', '남성'), t.signup(b, `pb.${stamp}@example.test`, '혜지', '여성')]);
  trip = (await api(a, '/trips', 'POST', { name: '일정 여행', country: '일본', city: '오사카', start_date: day(0), end_date: day(1), timezone: 'Asia/Tokyo', relation: 'couple' })).body;
  const B = await b.page.evaluate(() => JSON.parse(localStorage.getItem('sb-127-auth-token')).user.id);
  await api(a, '/friends/find', 'POST', { code: b.code }); await api(a, '/friends/requests', 'POST', { user_id: B, relation: 'lover' }); const asked = (await api(b, '/friends/requests')).body;
  await api(b, '/friends/requests/' + (asked.incoming ?? asked.received ?? asked)[0].id, 'POST', { accept: true, relation: 'lover' }); await api(a, `/trips/${trip.id}/invitations`, 'POST', { users: [B] });
  await b.page.goto(t.BASE + '/notifications'); await tap(b, '초대했어요', { exact: false, timeout: 20000, after: 1000 }); await tap(b, '참여하기', { timeout: 20000, after: 1500 });
  // The day guide (tutorial.mjs tests it) would cover the map.
  for (const p of [a, b]) await p.page.evaluate(ids => { const me = JSON.parse(localStorage.getItem('sb-127-auth-token')).user.id, k = 'tripquest:offline:tutorial-' + me, v = JSON.parse(localStorage.getItem(k)); for (const id of ids) v.runs[id] = { trip: '', status: 'done', step: 'end', page: 0, reached: 'end' }; localStorage.setItem(k, JSON.stringify(v)); }, GUIDES);
  // Along one street, planned in a zigzag, so a shorter way exists.
  const ids = {}; for (const [n, km] of [['가', 0], ['다', 3], ['나', 1], ['라', 4], ['마', 2]]) { const place = await act(a, 'spot', { name: n, category: 'sight', lat: 34.67, lng: 135.5 + km * 0.0109, osm_ref: null });
    if (n !== '마') ids[n] = (await act(a, 'schedule', { day: day(0), starts: `1${km}:00`, minutes: 60, memo: '', saved_id: place.id })).id; if (n === '다') await act(a, 'quest_create', { name: '다에서 사진', category: 'free', proof: 'auto', saved_id: place.id, day: null, description: '', kind: 'SUB', priority: 3, reward: 100, menu: null, activity: null, budget: null, budget_currency: null, target: 'all', assignees: [], together: false }); }
  for (const p of [a, b]) { await p.page.goto(t.BASE + '/itinerary'); await sees(p, '아직 일정에 없는 곳', 30000); } await t.sleep(1200);
  check(await shown(a) === '가다나라', '처음 순서', await shown(a)); check((await t.text(a)).includes('퀘스트 다에서 사진'), '장소에 연결된 퀘스트 표시'); check(/아직 일정에 없는 곳 1/.test(await t.text(a)), '일정에 없는 장소 표시'); check((await t.text(a)).includes('앞 일정보다 이른 시간'), '시간과 순서가 다르면 안내'); await shot(a, '일정');
  await drag(a, '가', '나', () => shot(a, '끄는-중')); check(await until(() => shown(a), '다나가라') !== null, '끌어서 순서 변경'); check(await until(() => names(day(0)), '다나가라') !== null, '서버에 저장'); const ms = await until(() => shown(b), '다나가라'); check(ms !== null && ms < 6000, `상대 화면에 반영 (${ms}ms)`); await shot(b, '상대');
  // Refused by the server: the order from before comes back and it is said.
  await a.page.route('**/actions', r => r.fulfill({ status: 500, contentType: 'application/json', body: '{"detail":"x"}' })); await drag(a, '라', '가'); await t.sleep(1200); check((await t.text(a)).includes('저장하지 못했어요'), '저장 실패 안내'); await shot(a, '저장-실패'); await tap(a, '확인'); check(await until(() => shown(a), '다나가라') !== null, '저장 실패 → 이전 순서로 복구'); await a.page.unroute('**/actions');
  await tap(a, '라, 14:00', { after: 700 }); await tap(a, '위로', { after: 900 }); check(await until(() => shown(a), '다나라가') !== null, '위로 버튼으로도 이동'); await tap(a, '라, 14:00');
  // Someone else changed the order in the meantime: nobody's change is lost silently.
  const s = await snap(), now = s.items.filter(i => i.day === day(0)).map(i => i.id); await b.context.setOffline(true); await act(a, 'reorder', { day: day(0), before: now, ids: [...now].reverse() }); await b.context.setOffline(false); check(await until(() => shown(b), '가라나다', 9000) !== null, '끊겼던 상대도 최신 순서로');
  await tap(a, '나, 11:00', { after: 700 }); await tap(a, '예약한 시간', { after: 900 }); check((await snap()).items.find(i => i.id === ids['나']).fixed === true, '예약한 일정으로 표시'); await tap(a, '나, 11:00'); await shot(a, '예약'); check(!await grip(a, '나').catch(() => null), '예약한 일정은 끌 수 없음');
  const was = await names(day(0)), others = [...was].filter(x => x !== '나'); await drag(a, others[0], others[2]); await t.sleep(1200); const is = await names(day(0)); check(is !== was && is.indexOf('나') === was.indexOf('나'), '다른 일정을 옮겨도 예약은 제자리', [was, is]);
  await tap(a, '라, 14:00', { after: 700 }); await tap(a, 'DAY 2로 옮기기', { after: 1200 }); check(await names(day(1)) === '라' && !(await names(day(0))).includes('라'), '다른 날로 옮기기', [await names(day(0)), await names(day(1))]);
  await a.page.goto(t.BASE + '/'); await sees(a, '일정 여행', 25000); await t.still(a); await t.sleep(1500); const order = await names(day(0)); check(await until(() => numbers(a), [...order].map((n, i) => n + (i + 1)).sort().join(' ')) !== null, '지도 번호 = 일정 순서', [order, await numbers(a)]); await a.page.evaluate(() => globalThis.__tripquestMap.jumpTo({ center: [135.513, 34.67], zoom: 13.4 })); await t.still(a); await shot(a, '지도-번호');
  for (const p of [a, b]) check(!p.errors.some(e => /pageerror/.test(e)), p.name + ' 화면 오류 없음', p.errors.filter(e => /pageerror/.test(e)).join('|'));
} catch (e) { check(false, '시나리오 중단', e.message.slice(0, 700)); await shot(a, 'STOP'); await shot(b, 'STOP'); }
await t.finish();
