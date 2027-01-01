// Two people on one trip: whoever joins is shown an expedition of their own, and ending one leaves the other alone.
import * as t from './lib.mjs';
const { check, tap, sees, shot, api } = t;
const size = process.env.SMALL ? { width: 320, height: 568 } : {};
const a = await t.phone('A', size), b = await t.phone('B', { ...size, reveal: true });
const day = n => new Date(Date.now() + 9 * 3600e3 + n * 86400e3).toISOString().slice(0, 10), stamp = Date.now().toString(36);
const ok = async (p, ...x) => { const r = await api(p, ...x); if (r.status >= 300) throw Error(x[0] + ' ' + r.status + ' ' + JSON.stringify(r.body)); return r.body; };
try {
  // B skips everything after the nickname.
  t.step(b, '건너뛰기');
  const skip = async () => { await b.page.goto(t.BASE + '/account/signup', { waitUntil: 'domcontentloaded', timeout: 90000 }); await b.page.locator('input').first().waitFor({ timeout: 90000 });
    await t.type(b, '이메일', `mb.${stamp}@example.test`); await t.type(b, '비밀번호', 'travel-pass-1'); await tap(b, '회원가입'); await b.page.waitForURL(/onboarding/, { timeout: 30000 });
    await t.type(b, '닉네임', '혜지'); await tap(b, '다음'); await tap(b, '모두 건너뛰기', { after: 1500 }); };
  await Promise.all([t.signup(a, `ma.${stamp}@example.test`, '찬이', '남성'), skip()]);
  check(!!await t.find(b, '지도', { role: 'tab', timeout: 30000 }), '건너뛰면 바로 지도');
  const [seoul] = await ok(a, '/cities?q=' + encodeURIComponent('서울')), [fukuoka] = await ok(b, '/cities?q=' + encodeURIComponent('후쿠오카'));
  await ok(a, '/me/home', 'PUT', { city: seoul.id });
  const trip = await ok(a, '/trips', 'POST', { name: '둘이 오사카', country: '일본', city: '오사카', start_date: day(-1), end_date: day(0), timezone: 'Asia/Tokyo', relation: 'couple' });
  const B = await b.page.evaluate(() => JSON.parse(localStorage.getItem('sb-127-auth-token')).user.id);
  await ok(a, '/friends/find', 'POST', { code: (await ok(b, '/me')).code }); await ok(a, '/friends/requests', 'POST', { user_id: B, relation: 'lover' });
  const asked = await ok(b, '/friends/requests'); await ok(b, '/friends/requests/' + (asked.incoming ?? asked.received ?? asked)[0].id, 'POST', { accept: true, relation: 'lover' });
  await ok(a, `/trips/${trip.id}/invitations`, 'POST', { users: [B] });
  t.step(b, '합류'); await b.page.goto(t.BASE + '/notifications'); await tap(b, '초대했어요', { exact: false, timeout: 20000, after: 1200 }); await tap(b, '참여하기', { timeout: 20000, after: 1500 });
  check(await sees(b, '당신도 이번 원정에 참여합니다', 20000), '합류한 사람에게 원정 공개', await t.text(b)); await shot(b, '합류');
  const words = await t.text(b); check(!words.includes('서울') && !words.includes('829'), '상대의 출발지와 거리는 보이지 않음', words);
  await tap(b, '출발지 정하기', { after: 1000 }); await t.type(b, '도시 이름', '후쿠오카'); await tap(b, '후쿠오카', { exact: false }); await tap(b, '저장', { after: 1200 });
  check(await sees(b, '후쿠오카 → 오사카'), '내 출발지로 다시 계산', await t.text(b)); await shot(b, '출발'); await tap(b, '모험 시작하기', { after: 1800 });
  const mine = p => ok(p, `/trips/${trip.id}/expedition`);
  check((await mine(b)).state === 'started' && (await mine(a)).state === 'startable', '시작은 각자');
  const act = (p, operation, payload) => ok(p, `/trips/${trip.id}/actions`, 'POST', { operation, payload, request_id: crypto.randomUUID() });
  const place = (await act(a, 'spot', { name: '도톤보리', category: 'sight', lat: 34.6687, lng: 135.5013 })).id;
  await act(a, 'visit', { saved_id: place, manual: false, gps: { lat: 34.6687, lng: 135.5013, accuracy: 5 } }); await act(a, 'note', { body: '둘이서 천천히 걸으며 골목과 가게를 하나씩 구경한 날, 오래 기억하고 싶다.' });
  const done = await ok(a, `/trips/${trip.id}/expedition/finish`, 'POST', {}); check(done.state === 'settled' && done.earned === 100 + 75 + 300 + 50 + 100, 'A 정산', done.earned);
  const other = await mine(b); check(other.state === 'started' && other.earned === 0 && other.ahead_xp !== 300, 'B의 원정은 그대로', { state: other.state, earned: other.earned, xp: other.ahead_xp });
  await b.page.goto(t.BASE + '/'); await t.find(b, '지도', { role: 'tab', timeout: 30000 }); await t.sleep(3500); check(!(await t.text(b)).includes('당신도 이번 원정'), '원정 공개는 한 번만');
  for (const p of [a, b]) check(!p.errors.filter(e => e.startsWith('pageerror')).length, p.name + ' 화면 오류 없음', p.errors);
} catch (e) { check(false, '중단', e.stack); for (const p of [a, b]) await shot(p, 'FAIL').catch(() => {}); }
await t.finish();
