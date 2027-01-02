// The two hidden characters and plans that only look forward. RUN: meet (shapes only, refused, three places together, the meeting, worn) |
// day (what they celebrate; the made-up day is today) | when (a trip under way: days that are over cannot be picked, times are rolled).
import pg from 'pg';
import * as t from './lib.mjs';
const { check, tap, sees, shot, step, api } = t, run = process.env.RUN ?? 'meet', small = process.env.SMALL ? { width: 320, height: 568 } : {};
const day = n => new Date(Date.now() + 9 * 3600e3 + n * 864e5).toISOString().slice(0, 10), label = n => day(n).slice(5).replace('-', '/');
const ok = async (...args) => { const r = await api(...args); if (r.status >= 300) throw new Error(JSON.stringify([args.slice(1), r])); return r.body; };
const quiet = p => p.page.evaluate(() => { const me = JSON.parse(localStorage.getItem('sb-127-auth-token')).user.id, k = 'tripquest:offline:tutorial-' + me, v = JSON.parse(localStorage.getItem(k) ?? '{"runs":{}}');
  for (const id of ['basics', 'day', 'firstquest', 'arrival', 'arriving']) v.runs[id] = { trip: '', status: 'done', step: 'end', page: 0, reached: 'end' }; localStorage.setItem(k, JSON.stringify(v)); });
const fits = p => p.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
const a = await t.phone('A', { ...small, permissions: ['geolocation'] }), b = await t.phone('B', small), s = Date.now().toString(36);
await a.context.setGeolocation({ longitude: 135.5013, latitude: 34.6687, accuracy: 5 });
try {
  await Promise.all([t.signup(a, `ca.${s}@example.test`, '민수', '남성'), t.signup(b, `cb.${s}@example.test`, '지아', '여성')]);
  const trip = await ok(a, '/trips', 'POST', { name: '둘이 오사카', country: '일본', city: '오사카', start_date: day(-2), end_date: day(2), timezone: 'Asia/Tokyo', relation: 'couple' });
  const B = await b.page.evaluate(() => JSON.parse(localStorage.getItem('sb-127-auth-token')).user.id);
  await ok(a, '/friends/find', 'POST', { code: (await ok(b, '/me')).code }); await ok(a, '/friends/requests', 'POST', { user_id: B, relation: 'lover' });
  const asked = await ok(b, '/friends/requests'); await ok(b, '/friends/requests/' + (asked.incoming ?? asked.received ?? asked)[0].id, 'POST', { accept: true, relation: 'lover' });
  await ok(a, `/trips/${trip.id}/invitations`, 'POST', { users: [B] });
  await b.page.goto(t.BASE + '/notifications'); await tap(b, '초대했어요', { exact: false, timeout: 20000, after: 1200 }); await tap(b, '참여하기', { timeout: 20000, after: 1500 });
  await ok(b, `/trips/${trip.id}/expedition/met`, 'POST').catch(() => {});
  await Promise.all([quiet(a), quiet(b)]);
  const act = (p, operation, payload) => ok(p, `/trips/${trip.id}/actions`, 'POST', { operation, payload, request_id: crypto.randomUUID() });
  const spots = []; for (let i = 0; i < 3; i++) spots.push({ lat: 34.6687 + i * 0.002, lng: 135.5013, id: (await act(a, 'spot', { name: '들른 곳 ' + (i + 1), category: 'sight', lat: 34.6687 + i * 0.002, lng: 135.5013 })).id });
  const visit = (p, i) => act(p, 'visit', { saved_id: spots[i].id, manual: false, gps: { lat: spots[i].lat, lng: spots[i].lng, accuracy: 5 } });
  if (run === 'meet') {
    step(a, '만나기 전'); await a.page.goto(t.BASE + '/character'); await sees(a, '숨은 여행자', 30000); await t.sleep(1500);
    const before = await t.text(a); check((before.match(/\?\?\?/g) ?? []).length === 2 && !/찌스/.test(before) && before.includes('둘이서 걷다 보면 만날지도 몰라요'), '실루엣 둘과 힌트만 보임', before);
    await a.page.locator('[data-testid=hidden-couple]').scrollIntoViewIfNeeded(); await shot(a, '실루엣'); check(await fits(a), '옆으로 넘치지 않음');
    const refused = await api(a, '/me', 'PUT', { look: { base: 'boy' } }); check(refused.status === 422, '만나기 전에는 서버가 저장을 거절', refused);
    await a.page.goto(t.BASE + '/couple'); check(await sees(a, '아직 만나지 못했어요', 20000), '주소로 바로 열어도 만날 수 없음');
    await Promise.all([a, b].map(async p => { await p.page.goto(t.BASE + '/'); await p.page.waitForSelector('.tqc-sprite', { timeout: 40000 }); await t.sleep(2500); }));
    step(a, '함께 세 곳'); for (const i of [0, 1]) { await visit(a, i); await visit(b, i); }
    await visit(a, 2); await t.sleep(2500); check(!(await ok(a, '/me/couple')).met && !(await ok(b, '/me/couple')).met, '두 곳까지는 아직');
    await visit(b, 2); const met = await ok(a, '/me/couple'); check(met.met && met.via === 'together' && met.fresh, '같은 날 세 곳에 함께 도착하면 만남', met);
    const watched = await Promise.all([a, b].map(p => sees(p, '걸어오고 있어요', 60000))); check(watched.every(Boolean), '두 사람의 지도에 모두 저절로 나타남', watched);
    await shot(a, '걸어옴'); check(await sees(a, '너희도 둘이서 걷고 있네', 10000), '찬이 말함'); await shot(a, '찬'); check(await sees(a, '우리도 이렇게 여행을 시작했어!', 10000), '찌스가 대답함'); await shot(a, '찌스');
    check(await sees(a, '찬과 찌스를 만났어요!', 10000), '이름이 나옴'); await t.sleep(800); await shot(a, '함께'); check(await fits(a), '만남 화면도 넘치지 않음');
    await tap(a, '찬으로 여행하기', { after: 1500 }); check((await ok(a, '/me')).look.base === 'boy', 'A는 찬'); await tap(a, '확인', { timeout: 4000 }).catch(() => {});
    await sees(b, '찬과 찌스를 만났어요!', 10000); await tap(b, '찌스로 여행하기', { after: 1500 }); check((await ok(b, '/me')).look.base === 'girl', 'B는 찌스'); await tap(b, '확인', { timeout: 4000 }).catch(() => {});
    await t.sleep(3000); await shot(a, '지도'); check(!(await ok(a, '/me/couple')).fresh, '한 번만 알려 줌');
    await a.page.reload(); await a.page.waitForSelector('.tqc-sprite', { timeout: 40000 }); await t.sleep(5000); check(!/걸어오고 있어요|만났어요!/.test(await t.text(a)), '다시 열어도 또 나오지 않음');
    await a.page.goto(t.BASE + '/character'); check(await sees(a, '길에서 만난 두 사람', 30000) && await sees(a, '찌스'), '고르기 화면에 이름으로 나옴'); await a.page.getByText('처음 만난 순간 다시 보기').scrollIntoViewIfNeeded(); await shot(a, '고르기');
    await tap(a, '처음 만난 순간 다시 보기'); check(await sees(a, '찬과 찌스를 만났어요!', 15000), '처음 만난 순간을 다시 볼 수 있음');
  } else if (run === 'day') {
    const db = new pg.Client({ host: '127.0.0.1', port: +(process.env.PGPORT ?? 55498), user: 'postgres', database: 'postgres' }); await db.connect();
    const A = await a.page.evaluate(() => JSON.parse(localStorage.getItem('sb-127-auth-token')).user.id), now = await a.page.evaluate(() => [new Date().getFullYear(), new Date().getMonth() + 1, new Date().getDate()]);
    const today = (kind, year = null) => db.query('with gone as (delete from couple_days) select 1').then(() => db.query('insert into couple_days values($1,$2,$3,$4)', [kind, now[1], now[2], year]));
    const open = async p => { await p.page.goto(t.BASE + '/'); await p.page.waitForSelector('.tqc-sprite', { timeout: 40000 }); };
    try {
      await db.query("insert into couple_meetings(user_id,via,seen_at) values($1,'gift',now()),($2,'together',now())", [A, B]);
      await today('met', now[0] - 3); await Promise.all([open(a), open(b)]);
      const got = await Promise.all([a, b].map(p => sees(p, '찬과 찌스가 처음 만난 날', 60000))); check(got.every(Boolean), '기념일에 앱을 열면 저절로 나옴', got); await shot(a, '기념일');
      check(await sees(a, '함께한 지 3년이 되었어요'), '두 사람 계정에는 몇 년째인지'); check(!/\d년/.test(await t.text(b)), '다른 사람에게는 연도가 보이지 않음', await t.text(b)); check(await fits(a), '넘치지 않음');
      await tap(a, '축하하고 여행 계속하기', { after: 1500 }); await open(a); await t.sleep(6000); check(!/처음 만난 날/.test(await t.text(a)), '하루에 한 번만');
      for (const [kind, name] of [['boy', '찬'], ['girl', '찌스']]) { await today(kind); await db.query('update couple_meetings set day_seen=null where user_id=$1', [A]); await open(a);
        check(await sees(a, `오늘은 ${name}의 생일이에요!`, 60000) && await sees(a, `${name}, 생일 축하해!`), `${name} 생일`); await t.sleep(700); await shot(a, name + '생일'); }
    } finally { await db.query('delete from couple_days'); await db.end(); }
  } else {
    const chip = (text) => a.page.evaluate(w => { const e = [...document.querySelectorAll('[role=button]')].filter(x => x.getClientRects().length && (x.innerText ?? '').trim().includes(w)).at(-1); return e ? { off: e.getAttribute('aria-disabled') === 'true' || e.disabled === true, dim: getComputedStyle(e).opacity } : null; }, text);
    const days = async what => { const seen = []; for (const n of [-2, -1, 0, 1, 2]) seen.push((await chip(label(n)))?.off); check(JSON.stringify(seen) === '[true,true,false,false,false]', `${what}: 지난 이틀은 못 고르고 오늘부터 고름`, seen); };
    await a.page.goto(t.BASE + '/?place=' + spots[0].id); await a.page.waitForSelector('.tqc-sprite', { timeout: 40000 }); await t.sleep(2500);
    step(a, '여기 어때'); await tap(a, '여기 어때?', { exact: false, timeout: 20000, after: 1000 }); await sees(a, '날짜는 나중에'); await days('여기 어때?'); await shot(a, '여기어때');
    await a.page.goto(t.BASE + '/?place=' + spots[1].id); await a.page.waitForSelector('.tqc-sprite', { timeout: 40000 }); await t.sleep(2500);
    step(a, '일정에 추가'); await tap(a, '날짜·시간 정해서 추가', { timeout: 20000, after: 1000 }); await sees(a, '며칠째에 갈까요?'); await days('일정에 추가');
    await tap(a, label(1), { exact: false }); await shot(a, '일정'); await a.page.locator('[data-testid="field-시간"]').click(); await t.sleep(700); check(await sees(a, '10시로 정하기'), '휠이 열림'); await shot(a, '휠'); check(await fits(a), '휠이 넘치지 않음');
    check(await a.page.locator('[data-testid="wheel-분"] [role=radio]').count() === 2, '분은 00과 30만');
    { const at = await a.page.locator('[data-testid="wheel-시"]').boundingBox(); await a.page.mouse.move(at.x + at.width / 2, at.y + 110); await a.page.mouse.wheel(0, 5 * 44); await t.sleep(900); } check(await sees(a, '15시로 정하기', 4000), '굴려서 15시'); await tap(a, '30분', { role: 'radio', after: 700 }); check(await sees(a, '15시 30분으로 정하기', 4000), '눌러서 30분'); await shot(a, '휠-15시반');
    await tap(a, '15시 30분으로 정하기', { after: 600 }); await tap(a, '일정에 추가하기', { after: 1500 });
    const items = (await ok(a, `/trips/${trip.id}/snapshot`).catch(() => null))?.items; check(items?.[0]?.starts?.startsWith('15:30') && items[0].day === day(1), '내일 15:30으로 저장', items);
    step(a, '여행 일정'); await a.page.goto(t.BASE + '/itinerary'); await sees(a, '일정 추가', 30000); await tap(a, `DAY 1 · ${day(-2)}`, { role: 'tab', after: 600 });
    check(await sees(a, '지난 날에는 일정을 추가할 수 없어요') && !(await t.text(a)).includes('방문 시간'), '지난 날은 볼 수만 있음'); await shot(a, '지난날');
    await tap(a, `DAY 3 · ${day(0)}`, { role: 'tab', after: 600 }); await a.page.locator('[data-testid="field-방문 시간"]').click(); await t.sleep(700);
    const first = await a.page.locator('[data-testid="wheel-시"] [role=radio]').first().innerText(), now = new Date(Date.now() + 9 * 3600e3); check(parseInt(first) >= now.getUTCHours(), `오늘은 지난 시간이 휠에 없음(${first}부터)`); await shot(a, '오늘휠');
  }
} catch (error) { check(false, '끝까지 진행', error.stack); await shot(a, 'FAIL').catch(() => {}); await shot(b, 'FAIL').catch(() => {}); }
await t.finish();
