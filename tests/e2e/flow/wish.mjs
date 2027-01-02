// 가고 싶은 곳 between two phones: what one marks, in every way there is to mark it, is on the other's map and list without a reload.
import * as t from './lib.mjs';
import { readFileSync } from 'node:fs';
const { check, tap, sees, shot, api } = t;
const small = process.env.SMALL ? { width: 320, height: 568 } : {};
const a = await t.phone('A', small), b = await t.phone('B', small);
const GUIDES = [...readFileSync(new URL('../../../src/features/tutorial/guides.ts', import.meta.url), 'utf8').matchAll(/^\s*(?:export const \w+: Guide = \{ )?id: '(\w+)'/gm)].map(m => m[1]);
const day = n => new Date(Date.now() + 9 * 3600e3 + n * 86400e3).toISOString().slice(0, 10);
let trip;
const act = async (p, operation, payload) => { const r = await api(p, `/trips/${trip.id}/actions`, 'POST', { operation, payload, request_id: crypto.randomUUID() }); if (r.status >= 300) console.log('  act', operation, r.status, JSON.stringify(r.body)); return r.body; };
const snap = async p => (await api(p, `/trips/${trip.id}/snapshot`)).body;
const home = async (p, q = '') => { await p.page.goto(t.BASE + '/' + q); await p.page.waitForFunction(() => globalThis.__tripquestMap?.getSource('saved'), null, { timeout: 40000 }); await t.sleep(900); };
/** The places with a star on this phone's map. */
const stars = p => p.page.evaluate(async () => { const s = globalThis.__tripquestMap.getSource('saved'), f = await s.getData?.() ?? s._data; return (f.geojson ?? f).features.filter(x => x.properties.favorite).map(x => x.properties.name).sort().join(' '); });
const shown = async (p, want, what, ms = 5000) => { const at = Date.now(); let last; do { last = await stars(p); if (last === want) return check(true, `${what} (${Date.now() - at}ms)`); await t.sleep(100); } while (Date.now() - at < ms); return check(false, what, `지도의 별: "${last}", 기대: "${want}"`); };
const list = async p => { await p.page.evaluate(() => 0); return (await t.text(p)).match(/가고 싶은 곳 (\d+)/g)?.join(' / '); };
const spot = (p, name, km, extra = {}) => act(p, 'spot', { name, category: 'sight', lat: 34.6687, lng: 135.5013 + km * 0.0109, osm_ref: null, ...extra });
try {
  const stamp = Date.now().toString(36);
  await Promise.all([t.signup(a, `wa.${stamp}@example.test`, '하나', '남성'), t.signup(b, `wb.${stamp}@example.test`, '두리', '여성')]);
  const B = await b.page.evaluate(() => JSON.parse(localStorage.getItem('sb-127-auth-token')).user.id);
  // B is looking at a trip of their own when A's invitation comes.
  await api(b, '/trips', 'POST', { name: '두리 혼자', country: '일본', city: '오사카', start_date: day(20), end_date: day(21), timezone: 'Asia/Tokyo', relation: 'couple' });
  await home(b);
  trip = (await api(a, '/trips', 'POST', { name: '같이 여행', country: '일본', city: '오사카', start_date: day(10), end_date: day(12), timezone: 'Asia/Tokyo', relation: 'couple' })).body;
  await api(a, '/friends/find', 'POST', { code: b.code }); await api(a, '/friends/requests', 'POST', { user_id: B, relation: 'lover' }); const asked = (await api(b, '/friends/requests')).body;
  await api(b, '/friends/requests/' + (asked.incoming ?? asked.received ?? asked)[0].id, 'POST', { accept: true, relation: 'lover' }); await api(a, `/trips/${trip.id}/invitations`, 'POST', { users: [B] });
  await b.page.goto(t.BASE + '/notifications'); await tap(b, '초대했어요', { exact: false, timeout: 20000, after: 1000 }); await tap(b, '참여하기', { timeout: 20000, after: 1500 });
  for (const p of [a, b]) await p.page.evaluate(ids => { const me = JSON.parse(localStorage.getItem('sb-127-auth-token')).user.id, k = 'tripquest:offline:tutorial-' + me, v = JSON.parse(localStorage.getItem(k)); for (const id of ids) v.runs[id] = { trip: '', status: 'done', step: 'end', page: 0, reached: 'end' }; localStorage.setItem(k, JSON.stringify(v)); }, GUIDES);
  await Promise.all([home(a), home(b)]); check((await t.text(b)).includes('같이 여행'), '초대를 받아들이면 그 여행이 바로 열림', (await t.text(b)).slice(0, 200));
  // 1. "가고 싶은 곳 고르기": the first thing a new trip asks for.
  await tap(a, '나중에', { after: 1000 });
  await tap(a, '장소 고르기', { timeout: 6000, after: 900 }); await t.still(a);
  const poi = (await t.pois(a)).filter(p => p.free && p.name && ['restaurant', 'cafe', 'fast_food', 'shop'].includes(p.cls)).sort((x, y) => Math.hypot(x.x - 195, x.y - 400) - Math.hypot(y.x - 195, y.y - 400))[2];
  await t.tapAt(a, poi.x, poi.y, 1500); await shot(a, '고른-장소'); console.log('  poi', poi.name);
  await tap(a, '여기 어때?', { exact: false, after: 1200 }); await sees(a, '알림이 가요');
  const first = (await snap(b)).places[0]; check(first?.favorite === true, '고르기로 고른 곳은 가고 싶은 곳이 됨', first); await shown(b, first.name, '고른 곳이 상대 지도에 별과 함께');
  await t.sleep(700); await shot(b, '고른-곳-안내'); check(await sees(b, '하나님이 가고 싶은 곳을 골랐어요', 4000), '상대에게 안내', (await t.text(b)).slice(0, 200)); await act(a, 'spot_delete', { id: first.id }); await shown(b, '', '지우면 상대에게서도 사라짐');
  const one = (await spot(a, '가', 0)).id, two = (await spot(b, '나', 1)).id; await t.sleep(1500);

  // 2. The star on a place's page: my own place, then one my mate saved.
  await home(a, '?place=' + one); await tap(a, '가고 싶은 곳에 추가', { timeout: 20000, after: 300 }); await shown(b, '가', '내 장소에 별표 → 상대 지도'); await shown(a, '가', '별표 → 내 지도');
  await home(b, '?place=' + one); check(await sees(b, '가고 싶은 곳에서 빼기', 20000), '상대 장소 화면에도 담긴 상태');
  await home(b); await home(a, '?place=' + two); await tap(a, '가고 싶은 곳에 추가', { timeout: 20000, after: 300 }); await shown(b, '가 나', '상대가 저장한 곳에 별표 → 상대 지도'); await t.sleep(600); await shot(b, '상대-별표-안내'); check(await sees(b, '하나님이 가고 싶은 곳을 골랐어요', 4000), '내가 저장한 곳에 메이트가 별표를 달아도 안내', (await t.text(b)).slice(0, 200));
  // 3. The list open on one phone while the other adds: places saved without a star are there as well, one tap from the list.
  const open = async p => { await home(p); await p.page.evaluate(() => [...document.querySelectorAll('[role=button]')].find(e => /^가고 싶은 곳 \d/.test((e.innerText ?? '').trim()))?.click()); await sees(p, '목록으로 한 번에 추가', 8000); };
  await open(a); check(await sees(a, '가고 싶은 곳 2'), 'A 목록: 2곳'); const third = (await spot(b, '다', 2)).id; check(await sees(a, '저장만 해 둔 곳 1', 5000), '열어 둔 목록에 상대가 저장한 곳이 바로 나타남'); await shot(a, '목록');
  await act(b, 'place', { id: third, label: '', favorite: true }); check(await sees(a, '가고 싶은 곳 3', 5000), '상대가 담으면 열어 둔 목록이 바로 늘어남'); await act(b, 'place', { id: third, label: '', favorite: false }); await sees(a, '저장만 해 둔 곳 1', 5000);
  await home(b); await tap(a, '다 가고 싶은 곳에 담기', { after: 300 }); await shown(b, '가 나 다', '목록에서 담기 → 상대 지도');
  check(await a.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), '목록이 넘치지 않음');
  // 4. No push channel at all: it still comes, a little later.
  await b.page.routeWebSocket(/.*/, ws => ws.close()); await home(b); await act(a, 'place', { id: third, label: '', favorite: false }); await shown(b, '가 나', '실시간 연결이 막혀도 늦게라도 반영', 20000);
} catch (e) { check(false, '시나리오 중단', e.message.slice(0, 900)); await shot(a, 'STOP'); await shot(b, 'STOP'); }
await t.finish();
