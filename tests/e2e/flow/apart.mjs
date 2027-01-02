// Two mates who each made a trip of their own: the app says so, leads to the shared one, and brings along what was saved alone.
import * as t from './lib.mjs';
const { check, sees, shot, api, tap } = t;
const a = await t.phone('A'), b = await t.phone('B');
const day = n => new Date(Date.now() + 9 * 3600e3 + n * 86400e3).toISOString().slice(0, 10);
const ok = async (p, ...x) => { const r = await api(p, ...x); if (r.status >= 300) throw Error(x.slice(0, 2).join(' ') + ' ' + r.status + ' ' + JSON.stringify(r.body).slice(0, 300)); return r.body; };
const act = (p, trip, operation, payload) => ok(p, `/trips/${trip}/actions`, 'POST', { operation, payload, request_id: crypto.randomUUID() });
const make = (p, name) => ok(p, '/trips', 'POST', { name, country: '일본', city: '오사카', start_date: day(3), end_date: day(5), timezone: 'Asia/Tokyo', relation: 'couple' });
try {
  const s = Date.now().toString(36);
  await Promise.all([t.signup(a, `pa.${s}@example.test`, '하나', '남성'), t.signup(b, `pb.${s}@example.test`, '두리', '여성')]);
  const B = await b.page.evaluate(() => JSON.parse(localStorage.getItem('sb-127-auth-token')).user.id);
  await ok(a, '/friends/find', 'POST', { code: b.code }); await ok(a, '/friends/requests', 'POST', { user_id: B, relation: 'lover' });
  const asked = await ok(b, '/friends/requests'); await ok(b, '/friends/requests/' + asked.received[0].id, 'POST', { accept: true, relation: 'lover' });
  const ours = await make(a, '하나의 오사카'), solo = await make(b, '두리의 오사카');
  const inn = await act(b, solo.id, 'spot', { name: '두리호텔', category: 'stay', lat: 34.67, lng: 135.502 }), cafe = await act(b, solo.id, 'spot', { name: '두리카페', category: 'cafe', lat: 34.672, lng: 135.503, favorite: true });
  await ok(b, `/trips/${solo.id}/stays`, 'PUT', { saved_id: inn.id, check_in: day(3), check_out: day(5) }); await act(b, solo.id, 'schedule', { saved_id: cafe.id, day: day(4), starts: '11:00' });
  const quiet = async p => { await tap(p, '나중에', { after: 500, timeout: 4000 }).catch(() => {}); };
  await b.page.goto(t.BASE + '/'); await sees(b, '두리의 오사카', 30000);
  check(await sees(b, '이 여행에는 아직 나 혼자예요', 15000), '혼자 있는 여행이라고 알려 준다', (await t.text(b)).replace(/\s+/g, ' ').slice(0, 300)); await shot(b, '혼자');
  await ok(a, `/trips/${ours.id}/invitations`, 'POST', { users: [B] });
  check(await sees(b, '하나님이 ‘하나의 오사카’에 초대했어요', 40000), '초대가 새로고침 없이 지도에 뜬다'); await shot(b, '초대');
  await tap(b, '참여하기', { after: 2500 }); check(await sees(b, '하나의 오사카', 15000) && !(await t.text(b)).includes('초대했어요'), '참여하면 그 여행이 열린다');
  // Back on the trip of one's own: the way to the shared one.
  await b.page.evaluate(([u, id]) => { for (const k of Object.keys(localStorage)) if (k.includes('active-' + u)) localStorage.setItem(k, JSON.stringify(id)); }, [B, solo.id]);
  await b.page.goto(t.BASE + '/'); await quiet(b); check(await sees(b, '하나님은 다른 여행에 있어요', 30000), '다른 여행을 보고 있으면 알려 준다'); await shot(b, '다른여행');
  await tap(b, '그 여행 열기', { after: 2500 }); await quiet(b);
  await tap(b, '여행 일정', { role: 'tab', after: 1500 }); check(await sees(b, '장소 2곳 가져오기', 15000), '혼자 담은 장소를 가져오라고 한다'); await shot(b, '가져오기');
  await tap(b, '‘두리의 오사카’에서 장소 2곳 가져오기', { after: 900 }); await shot(b, '확인'); await tap(b, '가져오기', { after: 4000 });
  const snap = await ok(a, `/trips/${ours.id}/snapshot`), stays = await ok(a, `/trips/${ours.id}/stays`);
  check(['두리호텔', '두리카페'].every(n => snap.places.filter(p => p.name === n).length === 1), '장소가 상대 여행에 한 번씩 있다', snap.places.map(p => p.name).join());
  check(stays.length === 1 && snap.items.length === 1 && snap.items[0].starts?.startsWith('11:00'), '묵을곳과 일정도 함께 왔다', JSON.stringify([stays.length, snap.items]).slice(0, 200));
  check((await ok(b, `/trips/${solo.id}/snapshot`)).places.length === 2, '혼자 만든 여행은 그대로다');
  check(!(await t.text(b)).includes('곳 가져오기'), '다 가져오면 안내가 사라진다'); await shot(b, '가져온뒤');
} catch (e) { check(false, '시나리오 중단', e.message.slice(0, 900)); await shot(a, 'STOP'); await shot(b, 'STOP'); }
await t.finish();
