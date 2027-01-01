// Travel events on the real screens, two people on phones of their own.
// RUN: mates (what a mate does, together quests, missed while away, no repeats) | place (GPS: near, arrive, a wrong jump, meeting) |
//      surprise (a real offer at noon, where the person stands; busy, declined, not again) |
//      queue (typing, moving the map, changing screens, order, swipe, less motion, settings) | load (many events: frames, leaks).
import { readFileSync } from 'node:fs';
import * as t from './lib.mjs';
const { check, tap, sees, shot, api } = t;
const run = process.env.RUN ?? 'mates', HERE = [135.5033, 34.6686];
const geo = ([longitude, latitude], accuracy = 10) => ({ longitude, latitude, accuracy });
const a = await t.phone('A', { permissions: ['geolocation'] }), b = await t.phone('B', { permissions: ['geolocation'] });
await a.context.setGeolocation(geo(HERE)); await b.context.setGeolocation(geo([135.4960, 34.6690]));
const GUIDES = [...readFileSync(new URL('../../../src/features/tutorial/guides.ts', import.meta.url), 'utf8').matchAll(/^\s*(?:export const \w+: Guide = \{ )?id: '(\w+)'/gm)].map(m => m[1]);
// Every card, celebration and bubble that appears, in order, also across reloads.
for (const p of [a, b]) {
  p.seen = [];
  // Through the console: Playwright's exposeBinding crashed the renderers (0xC0000005) after a while, with nothing wrong in the page.
  p.page.on('console', m => { const x = m.text(); if (x.startsWith('@saw')) p.seen.push({ ...JSON.parse(x.slice(4)), at: Date.now() }); });
  await p.context.addInitScript(() => { const last = {}; setInterval(() => {
    const now = { card: document.querySelector('[data-testid=event-card]')?.innerText ?? '', moment: document.querySelector('[aria-label="보상 닫기"]')?.parentElement?.innerText ?? '',
      say: [...document.querySelectorAll('.tqc-say')].map(e => e.textContent).join('|') };
    for (const k in now) if (now[k] !== last[k]) { if (now[k] && now[k].split('\n')[0] !== last[k]?.split('\n')[0]) console.log('@saw' + JSON.stringify({ kind: k, text: now[k] })); last[k] = now[k]; } }, 60); });
}
for (const p of [a, b]) p.page.on('crash', () => console.log('  CRASH', p.name, new Date().toISOString()));
const watch = await a.context.browser().newBrowserCDPSession(); watch.on('Target.targetCrashed', e => { globalThis.dead ??= new Date().toISOString(); console.log('  CRASHED', e.status, e.errorCode); }); await watch.send('Target.setDiscoverTargets', { discover: true });
const saw = (p, text, kind) => p.seen.filter(s => (!kind || s.kind === kind) && s.text.includes(text));
async function comes(p, text, { kind, ms = 12000, from = 0 } = {}) { const at = Date.now(); while (Date.now() - at < ms) { if (p.seen.slice(from).some(s => (!kind || s.kind === kind) && s.text.includes(text))) return Date.now() - at; await t.sleep(80); } return null; }
const came = async (p, text, what, options) => { const ms = await comes(p, text, options); check(ms !== null, `${what} (${ms}ms)`, JSON.stringify(p.seen.slice(-5))); return ms !== null; };
const clear = async (p, ms = 15000) => { const at = Date.now(); while (Date.now() - at < ms && await p.page.locator('[data-testid=event-card],[aria-label="보상 닫기"]').count()) await t.sleep(150); };
const me = p => p.page.evaluate(() => JSON.parse(localStorage.getItem('sb-127-auth-token')).user.id);
let trip, A, B;
const act = async (p, operation, payload) => { const r = await api(p, `/trips/${trip.id}/actions`, 'POST', { operation, payload, request_id: crypto.randomUUID() }); if (r.status >= 300) console.log('  act', operation, r.status, JSON.stringify(r.body).slice(0, 200)); return r.body; };
const snap = async p => (await api(p, `/trips/${trip.id}/snapshot`)).body;
const quest = (name, extra = {}) => ({ name, category: 'free', proof: 'auto', saved_id: null, day: null, description: '', kind: 'SUB', priority: 3, reward: 100, menu: null, activity: null, budget: null, budget_currency: null, target: 'all', assignees: [], together: false, ...extra });
const spot = (name, lng, lat = 34.6687, extra = {}) => ({ name, category: 'sight', lat, lng, osm_ref: null, ...extra });
const find = async (p, name) => (await snap(p)).quests.find(q => q.name === name);
const record = (p, q) => act(p, 'record', { kind: 'other', together: false, title: '한 줄', body: '좋았다', quest_id: q.id });
const home = async p => { await p.page.goto('about:blank'); await p.page.goto(t.BASE + '/'); await sees(p, '이벤트 여행', 30000); await t.sleep(2000); };
const lab = async (p, label) => { await p.page.evaluate(() => history.pushState({}, '', '/dev/events')); await p.page.evaluate(() => dispatchEvent(new PopStateEvent('popstate'))); await tap(p, label, { timeout: 15000, after: 300 }); };
const stats = p => p.page.evaluate(() => ({ nodes: document.querySelectorAll('*').length, sparks: document.querySelectorAll('.tq-spark').length }));
try {
  const stamp = run + Date.now().toString(36);
  await Promise.all([t.signup(a, `a.${stamp}@example.test`, '찬이', '남성'), t.signup(b, `b.${stamp}@example.test`, '혜지', '여성')]);
  [A, B] = [await me(a), await me(b)];
  // Surprises come by day: this trip is wherever it is noon now.
  const noon = 12 - new Date().getUTCHours(), zone = run === 'surprise' ? `Etc/GMT${noon > 0 ? '-' + noon : '+' + -noon}` : 'Asia/Tokyo';
  const day = n => new Date(Date.now() + (run === 'surprise' ? noon : 9) * 3600e3 + n * 86400e3).toISOString().slice(0, 10);
  for (const p of [a, b]) await p.page.evaluate(ids => { const me = JSON.parse(localStorage.getItem('sb-127-auth-token')).user.id, k = 'tripquest:offline:tutorial-' + me, v = JSON.parse(localStorage.getItem(k) ?? '{"v":1,"runs":{}}');
    for (const id of ids) v.runs[id] = { trip: '', status: 'done', step: 'end', page: 0, reached: 'end' }; v.active = null; localStorage.setItem(k, JSON.stringify(v)); }, GUIDES);
  const made = await api(a, '/trips', 'POST', { name: '이벤트 여행', country: '일본', city: '오사카', start_date: day(0), end_date: day(1), timezone: zone, relation: 'couple' });
  if (made.status >= 300) throw Error('trip ' + JSON.stringify(made)); trip = made.body;
  await act(a, 'quest_create', quest('준비 퀘스트'));
  await api(a, '/friends/find', 'POST', { code: b.code }); await api(a, '/friends/requests', 'POST', { user_id: B, relation: 'lover' });
  const asked = (await api(b, '/friends/requests')).body; await api(b, '/friends/requests/' + (asked.incoming ?? asked.received ?? asked)[0].id, 'POST', { accept: true, relation: 'lover' });
  await home(a);
  if (run === 'mates') await came(a, '여행이 시작됐어요', '여행 시작: 가운데 축하 화면', { kind: 'moment' }); await shot(a, 'A-시작');
  const inv = await api(a, `/trips/${trip.id}/invitations`, 'POST', { users: [B] }); if (inv.status >= 300) throw Error('invite ' + JSON.stringify(inv));
  await clear(a);
  await b.page.goto(t.BASE + '/notifications'); await tap(b, '초대했어요', { exact: false, timeout: 20000, after: 1200 }); await tap(b, '참여하기', { timeout: 20000, after: 1500 });
  if (run === 'mates') { await came(a, '혜지님이 합류했어요', '동행자 합류: A 화면에 카드', { kind: 'card' }); await shot(a, 'A-합류'); await came(a, '잘 부탁해', '합류한 캐릭터가 인사', { kind: 'say' }); }
  await home(b); await Promise.all([clear(a), clear(b)]);

  if (run === 'mates') {
    await act(b, 'quest_create', quest('혜지의 퀘스트')); await came(a, '혜지의 퀘스트', '동행자의 새 퀘스트', { kind: 'card' }); check(!saw(b, '혜지의 퀘스트').length, '내가 만든 것은 내 화면에 알리지 않음');
    let q = await find(b, '혜지의 퀘스트'); await act(b, 'quest_status', { id: q.id, revision: q.revision, status: 'IN_PROGRESS' }); await came(a, '퀘스트를 시작했어요', '동행자 퀘스트 수락(시작)', { kind: 'card' });
    await record(b, q); q = await find(b, '혜지의 퀘스트'); await act(b, 'quest_status', { id: q.id, revision: q.revision, status: 'COMPLETED' }); await came(a, '퀘스트를 완료했어요', '동행자 퀘스트 완료', { kind: 'card' }); await shot(a, 'A-완료카드');
    await tap(a, '퀘스트를 완료했어요', { exact: false, after: 900 }); check((await t.text(a)).includes('혜지의 퀘스트'), '카드를 누르면 그 퀘스트가 열림'); await shot(a, 'A-퀘스트로'); await tap(a, '지도', { role: 'tab', after: 800 });
    // Together: a part, then the same moment on both phones.
    await act(a, 'quest_create', quest('둘이 한 줄씩', { together: true, proof: 'record' })); const co = await find(a, '둘이 한 줄씩'); await clear(b); await record(b, co); await act(b, 'quest_done', { id: co.id });
    await came(a, '이제 나만 남았어요', '자기 몫 완료 → 상대에게', { kind: 'card' }); await clear(a); await record(a, co);
    await tap(a, '퀘스트', { role: 'tab', after: 900 }); await tap(a, '둘이 한 줄씩', { exact: false, after: 900 }); const from = b.seen.length; const button = (await t.text(a)).includes('내 몫 완료') ? '내 몫 완료' : '완료'; await tap(a, button, { exact: false, after: 200 });
    await came(b, '함께 해냈어요', '공동 완료: 마지막이 아닌 사람에게 축하 화면', { kind: 'moment', from }); check(await b.page.locator('[data-testid=event-cast] > *').count() === 2, '두 캐릭터가 함께 축하'); await shot(b, 'B-공동완료');
    await came(a, '퀘스트 완료!', '마지막으로 끝낸 사람은 버튼에서 축하', { kind: 'moment' }); await t.sleep(5000); check(!saw(a, '함께 해냈어요').length, 'A에게 같은 축하가 두 번 뜨지 않음'); check(saw(b, '함께 해냈어요', 'moment').length === 1, 'B에게 한 번만');
    // Missed while offline: one card; nothing again after a restart.
    await tap(a, '지도', { role: 'tab', after: 3000 }); await clear(a); await a.context.setOffline(true); await t.sleep(1200); const n = a.seen.length;
    await act(b, 'quest_create', quest('놓친 퀘스트 하나')); await act(b, 'quest_create', quest('놓친 퀘스트 둘')); await act(b, 'spot', spot('놓친 장소', 135.5051)); await act(b, 'quest_create', quest('놓친 돌발', { activity: '돌발 퀘스트', target: 'me' })); await t.sleep(1500); check(a.seen.slice(n).filter(s => s.kind === 'card').length === 0, '끊긴 동안에는 조용함');
    await a.context.setOffline(false); await came(a, '소식이 4개', '재연결 → 놓친 소식을 한 장으로', { kind: 'card', from: n, ms: 25000 }); await shot(a, 'A-밀린소식'); await clear(a);
    const m = a.seen.length; await home(a); await t.sleep(5000); check(!a.seen.slice(m).some(s => s.kind !== 'say'), '재실행해도 이미 본 이벤트는 다시 나오지 않음', JSON.stringify(a.seen.slice(m)));
    // Closed altogether.
    await a.page.goto('about:blank'); await act(b, 'quest_create', quest('꺼진 동안')); await home(a); await came(a, '꺼진 동안', '앱을 껐다 켜도 놓친 이벤트를 받음', { kind: 'card', from: m });
    // On another screen it waits.
    await clear(a); await a.page.evaluate(() => { history.pushState({}, '', '/settings'); dispatchEvent(new PopStateEvent('popstate')); }); await sees(a, '여행 이벤트'); const k = a.seen.length; await act(b, 'quest_create', quest('설정 보는 동안')); await t.sleep(5000);
    check(!a.seen.slice(k).some(s => s.kind === 'card'), '다른 화면을 보는 동안 기다림'); await a.page.goBack(); await came(a, '설정 보는 동안', '지도로 돌아오면 재생', { kind: 'card', from: k });
    // Someone who left knows nothing more.
    await api(b, `/trips/${trip.id}/membership`, 'DELETE'); await t.sleep(1500); const l = b.seen.length; await act(a, 'quest_create', quest('떠난 뒤 비밀')); await t.sleep(5000); check(!b.seen.slice(l).some(s => s.text.includes('비밀')), '나간 사람에게는 이벤트가 가지 않음'); check((await api(b, `/trips/${trip.id}/snapshot`)).status === 403, '나간 사람은 서버에서 읽을 수 없음');
  }

  if (run === 'place') {
    const far = [135.5140, 34.6686], P = [135.5033, 34.6686];
    await act(a, 'spot', spot('도톤보리 간판', P[0], P[1])); const place = (await snap(a)).places[0]; await act(a, 'quest_create', quest('간판 앞에서', { saved_id: place.id, category: 'visit' })); await a.context.setGeolocation(geo(far)); await home(a);
    await tap(a, '현재 위치', { exact: false, after: 2500 }).catch(async () => { console.log('  controls', (await a.page.evaluate(() => [...document.querySelectorAll('[role=button]')].map(e => e.getAttribute('aria-label')).filter(Boolean).join(' / '))).slice(0, 600)); throw Error('no gps button'); });
    const walk = async (p, to, accuracy) => { await p.context.setGeolocation(geo(to, accuracy)); await t.sleep(2600); };
    await t.sleep(2500); await walk(a, [135.5075, 34.6686]); await walk(a, [135.50745, 34.6686]); await came(a, '근처에 진행할 수 있는 퀘스트', '예정 장소 근처 접근', { kind: 'card' }); await shot(a, 'A-근처');
    // An impossible jump right onto the place, taken back at once.
    await walk(a, far); await clear(a); check(/직선 \d/.test(await t.text(a)), '위치를 알 때는 거리를 보임', await t.text(a)); const j = a.seen.length; await a.context.setGeolocation(geo([136.6, 35.2])); await t.sleep(900); await a.context.setGeolocation(geo(far)); await t.sleep(7000); check(!a.seen.slice(j).some(s => s.text.includes('도착')), 'GPS가 잠깐 튀어도 도착 이벤트 없음', JSON.stringify(a.seen.slice(j)));
    await walk(a, [P[0] + 0.0002, P[1]], 900); check(!saw(a, '도착했어요!').length, '오차가 큰 좌표로는 도착하지 않음');
    await walk(a, [P[0] + 0.0060, P[1]]); await walk(a, [P[0] + 0.0030, P[1]]); await walk(a, P); await came(a, '도착했어요!', '목적지 도착', { kind: 'card' }); await shot(a, 'A-도착'); await came(a, '도착!', '도착한 캐릭터가 기뻐함', { kind: 'say' });
    await walk(a, far); await walk(a, P); await t.sleep(3000); check(saw(a, '도착했어요!', 'card').length === 1, '경계를 드나들어도 도착은 한 번', saw(a, '도착했어요!', 'card').length);
    // Two live positions meet.
    for (const p of [a, b]) { await tap(p, '여행 일정', { role: 'tab' }); await tap(p, '위치 공유 켜기'); await tap(p, '동의하고 켜기', { after: 1500 }); await tap(p, '지도', { role: 'tab' }); }
    await clear(a); await clear(b); await t.sleep(5000); await b.context.setGeolocation(geo([P[0] + 0.00005, P[1]])); await came(a, '여기 있었네', '동행자가 가까워지면 인사', { kind: 'say', ms: 25000 }); await shot(a, 'A-인사');
  }

  if (run === 'surprise') {
    const luck = p => p.page.evaluate(() => { Math.random = () => 0.01; }), log = p => p.page.evaluate(id => JSON.parse(localStorage.getItem('tripquest:offline:surprises-' + id) ?? '[]'), A + '-' + trip.id);
    await tap(a, '현재 위치', { exact: false, after: 2500 }); await t.sleep(1500); await luck(a); await came(a, '돌발 퀘스트가 나타났어요', '낮에 가만히 있으면 돌발 퀘스트가 저절로 제안됨', { kind: 'card', ms: 75000 }); await t.sleep(900); await shot(a, 'A-돌발제안');
    const card = saw(a, '돌발 퀘스트가', 'card')[0]?.text ?? ''; console.log('  제안', card.split('\n').slice(1, 3).join(' / ')); await tap(a, '해볼래!', { after: 2500 }); const got = (await snap(a)).quests.find(q => q.activity === '돌발 퀘스트');
    check(got && !got.saved_id && got.due === day(0) && got.audience === 'me', '수락: 이동할 곳이 없는 나의 오늘 퀘스트', JSON.stringify(got ?? null)); check((await log(a)).at(-1)?.answer === 'yes', '답을 기억함', JSON.stringify(await log(a)));
    await came(b, '돌발 퀘스트를 수락', '동행자에게 수락 소식', { kind: 'card' }); await luck(a); const n = a.seen.length; await t.sleep(63000); check(!a.seen.slice(n).some(s => s.text.includes('돌발 퀘스트가')), '진행 중이면 또 제안하지 않음');
  }

  if (run === 'queue') {
    await lab(a, '동시에 5개 (중요한 순서로)'); await came(a, '함께 해냈어요', '동시 발생: 가장 중요한 것 먼저', { kind: 'moment' }); await t.sleep(500); await shot(a, 'A-순서'); await came(a, '도착했어요', '다음은 도착', { kind: 'card', ms: 15000 }); await came(a, '돌발 퀘스트', '그다음 돌발', { kind: 'card', ms: 15000 });
    const order = a.seen.filter(s => s.kind !== 'say').map(s => s.text.split('\n')[0]); check(order.indexOf('함께 해냈어요!') < order.indexOf('도착했어요!') && order.indexOf('도착했어요!') < order.indexOf('돌발 퀘스트가 나타났어요!'), '중요한 순서', order);
    await t.sleep(900); await shot(a, 'A-돌발'); check(await a.page.locator('[data-testid=event-card]').count() === 1, '한 번에 하나만');
    await tap(a, '다음에', { after: 1500 }); check(!(await snap(a)).quests.some(q => q.activity === '돌발 퀘스트'), '거절하면 퀘스트가 생기지 않음'); await clear(a);
    await t.sleep(6500); await lab(a, '숨겨진 퀘스트'); await came(a, '숨겨진 퀘스트를 발견', '숨겨진 퀘스트', { kind: 'card' }); await t.sleep(900); await shot(a, 'A-숨겨진'); await tap(a, '해볼래!', { after: 2500 }); const got = (await snap(a)).quests.find(q => q.activity === '숨겨진 퀘스트'); check(got?.kind === 'HIDDEN' && got.due === day(0), '수락하면 오늘의 퀘스트로 저장', JSON.stringify(got ?? null)); await came(b, '숨겨진 퀘스트를 수락', '수락이 동행자에게 보임', { kind: 'card' });
    // Typing: nothing comes over the keyboard, and what waited comes after.
    await clear(a); await tap(a, '검색', { exact: false, after: 900 }); await a.page.locator('input:visible').first().focus(); let n = a.seen.length; await act(b, 'quest_create', quest('쓰는 동안 온 것')); await t.sleep(5000); check(!a.seen.slice(n).some(s => s.kind === 'card'), '글을 쓰는 동안 기다림'); await a.page.evaluate(() => document.activeElement.blur()); await tap(a, '지도', { role: 'tab' }); await came(a, '쓰는 동안 온 것', '쓰기를 마치면 재생', { kind: 'card', from: n });
    // Moving the map.
    await clear(a); n = a.seen.length; const cdp = await a.context.newCDPSession(a.page), touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    await touch('touchStart', 200, 420); await touch('touchMove', 215, 430); await act(b, 'quest_create', quest('지도 움직이는 동안')); for (let i = 0; i < 25; i++) { await touch('touchMove', 200 + 40 * Math.sin(i / 3), 420 + 30 * Math.cos(i / 3)); await t.sleep(170); } check(!a.seen.slice(n).some(s => s.kind === 'card'), '지도를 움직이는 동안 기다림', JSON.stringify(a.seen.slice(n))); await touch('touchEnd'); await came(a, '지도 움직이는 동안', '손을 떼면 재생', { kind: 'card', from: n });
    // Flick it away.
    await clear(a); n = a.seen.length; await lab(a, '하루 정리 권유'); await came(a, '오늘 하루는', '카드', { kind: 'card', from: n }); await t.sleep(900); await touch('touchStart', 200, 52); for (let i = 1; i <= 9; i++) { await touch('touchMove', 200, 52 - i * 5); await t.sleep(16); } await touch('touchEnd'); const flung = Date.now(); while (Date.now() - flung < 3000 && await a.page.locator('[data-testid=event-card]').count()) await t.sleep(100); check(await a.page.locator('[data-testid=event-card]').count() === 0, '위로 밀어서 닫기');
    // Settings: off means off; calmer means no confetti but the same words.
    await a.page.evaluate(() => { history.pushState({}, '', '/settings'); dispatchEvent(new PopStateEvent('popstate')); }); await tap(a, '화려한 효과'); await tap(a, '움직임 줄이기'); await a.page.locator('text=여행 이벤트').first().scrollIntoViewIfNeeded(); await shot(a, 'A-설정'); await a.page.goBack(); await t.sleep(800); n = a.seen.length; await lab(a, '전체 여행 종료'); await came(a, '무사히 마쳤어요', '움직임 줄이기에서도 내용은 보임', { kind: 'moment', from: n }); await shot(a, 'A-차분하게');
    await home(a); check(await a.page.evaluate(() => JSON.parse(localStorage.getItem('tripquest:offline:effects')).calm === true), '설정이 재실행 뒤에도 유지');
  }

  if (run === 'load') {
    const heap = async () => { const c = await a.context.newCDPSession(a.page); await c.send('HeapProfiler.collectGarbage'); await c.send('Performance.enable'); const { metrics } = await c.send('Performance.getMetrics'); const g = k => metrics.find(m => m.name === k).value; return { heap: Math.round(g('JSHeapUsedSize') / 1e5) / 10, nodes: g('Nodes'), listeners: g('JSEventListeners') }; };
    const frames = ms => a.page.evaluate(ms => new Promise(done => { const at = []; const end = performance.now() + ms; const f = now => { at.push(now); if (now < end) requestAnimationFrame(f); else { const d = at.slice(1).map((x, i) => x - at[i]).sort((x, y) => x - y); done({ fps: Math.round(1000 * d.length / (at.at(-1) - at[0])), p95: Math.round(d[Math.floor(d.length * .95)]), worst: Math.round(d.at(-1)) }); } }; requestAnimationFrame(f); }), ms);
    const point = HERE, fire = (kind, extra = {}) => a.page.evaluate(e => globalThis.__tripquest.emit({ key: 'load:' + Math.random(), at: Date.now(), scope: 'me', ...e }), { kind, title: '부하 ' + kind, point, who: [A, B], ...extra });
    const up = async sel => { const at = Date.now(); while (Date.now() - at < 9000 && !await a.page.locator(sel).count()) await t.sleep(30); };
    await clear(a, 20000); await t.sleep(2500); const plain = await frames(3000);
    await a.page.evaluate(ids => globalThis.__tripquest.stage.perform(ids, 'celebrate', 3200), [A, B]); const dance = await frames(3000); await t.sleep(1000);
    await fire('coop_done', { lines: ['둘이 사진 찍기'] }); await up('[aria-label="보상 닫기"]'); const party = await frames(3000); await shot(a, 'A-축하'); await clear(a);
    await fire('arrive', { body: '도톤보리' }); await up('[data-testid=event-card]'); const card = await frames(3000); await clear(a);
    console.log('  frames 평소', plain, '캐릭터 춤(기존)', dance, '축하', party, '카드', card); check(party.fps >= dance.fps * 0.75 && card.fps >= dance.fps * 0.75, '이벤트 중에도 화면이 부드러움', JSON.stringify([plain, dance, party, card]));
    const trend = []; for (let round = 0; round < 4; round++) { for (let i = 0; i < 4; i++) { await fire(i % 2 ? 'arrive' : 'discover', { target: { type: 'panel', panel: 'quests' } }); await up('[data-testid=event-card]'); await t.sleep(700); const box = a.page.locator('[data-testid=event-card]'); if (await box.count()) await a.page.evaluate(() => { const s = globalThis.__tripquest.stage; s.refresh(); }); const c = await a.context.newCDPSession(a.page); for (const [type, y] of [['touchStart', 50], ['touchMove', 40], ['touchMove', 28], ['touchMove', 12], ['touchEnd', 0]]) { await c.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: 200, y }] }); await t.sleep(16); } await c.detach(); await clear(a, 9000); } for (let w = 0; w < 30 && (await stats(a)).sparks; w++) await t.sleep(300); trend.push({ ...await heap(), ...await stats(a) }); }
    console.log('  trend', JSON.stringify(trend)); const first = trend[0], last = trend.at(-1);
    check(last.sparks === 0, '끝난 이벤트가 지도에 남지 않음'); check(last.heap < first.heap + 4 && last.nodes < first.nodes + 300 && last.listeners < first.listeners + 60, '메모리·노드·리스너가 계속 늘지 않음', JSON.stringify([first, last]));
  }
  for (const p of [a, b]) { const errors = p.errors.filter(e => !/ERR_INTERNET_DISCONNECTED|Failed to load resource|WebSocket|net::|403|409|Failed to fetch|AbortError/.test(e)); check(!errors.length, p.name + ' 콘솔 오류 없음', errors.slice(0, 3).join(' | ')); }
} catch (error) { check(false, '중단', error.stack?.slice(0, 900)); await shot(a, 'A-중단').catch(() => {}); await shot(b, 'B-중단').catch(() => {}); }
await t.finish();
