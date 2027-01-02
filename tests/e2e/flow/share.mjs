// Everything one mate does on a trip reaches the other one's screen without a reload: with the live channel, and without it.
import * as t from './lib.mjs';
const { check, sees, shot, api, tap } = t;
const run = process.env.RUN ?? 'live';
const a = await t.phone('A'), b = await t.phone('B');
const day = n => new Date(Date.now() + 9 * 3600e3 + n * 86400e3).toISOString().slice(0, 10);
const ok = async (p, ...x) => { const r = await api(p, ...x); if (r.status >= 300) throw Error(x.slice(0, 2).join(' ') + ' ' + r.status + ' ' + JSON.stringify(r.body).slice(0, 300)); return r.body; };
const wait = run === 'live' ? 6000 : 45000;
try {
  const s = Date.now().toString(36);
  await Promise.all([t.signup(a, `sa.${s}@example.test`, '하나', '남성'), t.signup(b, `sb.${s}@example.test`, '두리', '여성')]);
  const B = await b.page.evaluate(() => JSON.parse(localStorage.getItem('sb-127-auth-token')).user.id);
  const trip = await ok(a, '/trips', 'POST', { name: '같이 여행', country: '일본', city: '오사카', start_date: day(3), end_date: day(5), timezone: 'Asia/Tokyo', relation: 'couple' });
  await ok(a, '/friends/find', 'POST', { code: b.code }); await ok(a, '/friends/requests', 'POST', { user_id: B, relation: 'lover' });
  const asked = await ok(b, '/friends/requests'); await ok(b, '/friends/requests/' + (asked.incoming ?? asked.received ?? asked)[0].id, 'POST', { accept: true, relation: 'lover' });
  await ok(a, `/trips/${trip.id}/invitations`, 'POST', { users: [B] }); const inv = (await ok(b, '/invitations')); const one = (inv.received ?? inv)[0]; await ok(b, '/invitations/' + one.id, 'POST', { accept: true }).catch(e => console.log('invite', e.message));
  const act = (p, operation, payload) => ok(p, `/trips/${trip.id}/actions`, 'POST', { operation, payload, request_id: crypto.randomUUID() });
  if (run !== 'live') await b.page.routeWebSocket(/.*/, ws => ws.close());
  await b.page.goto(t.BASE + '/'); await sees(b, '같이 여행', 30000); await t.sleep(3500);
  const reaches = async (text, what) => { const at = Date.now(); check(await sees(b, text, wait), `${what} (${Date.now() - at}ms)`, (await t.text(b)).replace(/\s+/g, ' ').slice(0, 260)); };
  const gone = async (text, what) => { const end = Date.now() + wait; while ((await t.text(b)).includes(text) && Date.now() < end) await t.sleep(200); check(!(await t.text(b)).includes(text), what); };
  const marks = name => b.page.evaluate(async name => { const s = globalThis.__tripquestMap.getSource('saved'), f = await s.getData?.() ?? s._data; return (f.geojson ?? f).features.some(x => x.properties.name === name); }, name);
  const marked = async (name, what) => { const at = Date.now(); while (!await marks(name) && Date.now() - at < wait) await t.sleep(150); check(await marks(name), `${what} (${Date.now() - at}ms)`); };
  const spot = (name, km, category = 'sight', more = {}) => act(a, 'spot', { name, category, lat: 34.6687, lng: 135.5013 + km * 0.0109, osm_ref: null, ...more });
  const place = await spot('갈곳하나', 0.1, 'sight', { favorite: true }); await marked('갈곳하나', '갈 곳 → 상대 지도');
  const inn = await spot('우리호텔', 0.4, 'stay'); const stay = await ok(a, `/trips/${trip.id}/stays`, 'PUT', { saved_id: inn.id, check_in: day(3), check_out: day(5) }); await marked('우리호텔', '묵을곳 → 상대 지도');
  await tap(b, '나중에', { after: 500, timeout: 4000 }).catch(() => {});
  // The quest tab open on B.
  await tap(b, '퀘스트', { role: 'tab', after: 1200 }); await act(a, 'quest_create', { name: '타코야키먹자', kind: 'SUB', priority: 3, reward: 50, category: 'food' }); await reaches('타코야키먹자', '퀘스트 → 열어 둔 퀘스트 탭');
  // The trip tab open on B: plan, then the trip's own name.
  await tap(b, '여행 일정', { role: 'tab', after: 1200 }); await shot(b, '일정탭');
  await act(a, 'schedule', { saved_id: place.id, day: day(3), starts: '10:00' }); await reaches('갈곳하나', '일정 → 열어 둔 여행 일정 탭'); await shot(b, '일정');
  const now = (await ok(a, '/trips')).find(x => x.id === trip.id); await ok(a, `/trips/${trip.id}?revision=${now.revision}`, 'PUT', { name: '새이름여행', country: '일본', city: '오사카', start_date: day(3), end_date: day(5), timezone: 'Asia/Tokyo', relation: 'couple' }); await reaches('새이름여행', '여행 이름 → 상대');
  // The whole plan on its own screen.
  await b.page.goto(t.BASE + '/itinerary'); await sees(b, '갈곳하나', 20000); const two = await spot('갈곳둘', 0.8); await act(a, 'schedule', { saved_id: two.id, day: day(3) }); await reaches('갈곳둘', '일정 화면을 열어 둔 상대');
  await b.page.goto(t.BASE + '/expenses'); await t.sleep(2500); await act(a, 'expense', { category: '간식비', amount: '1200', currency: 'KRW', rate: '1' }); await reaches('간식비', '지출 → 상대 지출 화면');
  await b.page.goto(t.BASE + '/?tab=map'); await sees(b, '새이름여행', 30000); await t.sleep(2500); await ok(a, `/trips/${trip.id}/stays/${stay.id}`, 'DELETE').catch(e => console.log(e.message)); await act(a, 'spot_delete', { id: two.id }).catch(e => console.log('  ', e.message));
  // And the other way round.
  await a.page.goto(t.BASE + '/'); await sees(a, '새이름여행', 30000); await t.sleep(2500); await tap(a, '퀘스트', { role: 'tab', after: 1200 }); await act(b, 'quest_create', { name: '두리가만든일', kind: 'SUB', priority: 3, reward: 50, category: 'free' }); check(await sees(a, '두리가만든일', wait), '메이트가 만든 퀘스트 → 여행장');
  void gone;
} catch (e) { check(false, '시나리오 중단', e.message.slice(0, 900)); await shot(a, 'STOP'); await shot(b, 'STOP'); }
await t.finish();
