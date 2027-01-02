// The same screens before and after a redesign, with numbers: how much of the map is free, how many controls compete on
// it, how many are too small for a thumb, and whether a form's main button is in view without scrolling.
//   LABEL=after OUT=e2e-output/ux node tests/e2e/flow/measure.mjs          SMALL=1 for a 320 × 568 phone
import * as t from './lib.mjs';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
const { check, sees, shot, api } = t;
const small = process.env.SMALL === '1', size = small ? { width: 320, height: 568 } : {};
const a = await t.phone('A', size), b = await t.phone('B', size);
const out = {}, day = n => new Date(Date.now() + 9 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
const look = (p, main) => p.page.evaluate(main => {
  const W = innerWidth, H = innerHeight, all = [...document.querySelectorAll('[role=button],[role=tab],[role=radio],[role=switch],[role=checkbox],button,a[href]')];
  const seen = all.filter(el => { const r = el.getBoundingClientRect(); if (r.width < 4 || r.height < 4) return false;
    const x = r.x + r.width / 2, y = r.y + r.height / 2; if (x < 0 || y < 0 || x > W || y > H) return false;
    const top = document.elementFromPoint(x, y); return top && (el.contains(top) || top.contains(el)); });
  let free = 0, n = 0; for (let x = 5; x < W; x += 10) for (let y = 5; y < H; y += 10) { n++; if (document.elementFromPoint(x, y)?.tagName === 'CANVAS') free++; }
  const name = el => (el.getAttribute('aria-label') || el.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 40);
  const tiny = seen.filter(el => { const r = el.getBoundingClientRect(); return Math.min(r.width, r.height) < 40; }).map(name);
  return { mapFree: Math.round(100 * free / n), controls: seen.length, tiny: tiny.length, tinyNames: tiny.slice(0, 12),
    main: main ? seen.some(el => main.includes(name(el)) && el.getBoundingClientRect().bottom <= H) : undefined };
}, main ?? null);
const note = async (p, name, main) => { await t.sleep(900); out[name] = await look(p, main); await shot(p, name); };
const tab = async (p, names) => { for (const n of names) if (await t.find(p, n, { role: 'tab', timeout: 700 })) return t.tap(p, n, { role: 'tab', after: 900 }); throw Error('tab ' + names); };
const quiet = async p => { for (const l of ['지도 둘러보기', '나중에 정하기', '지도 둘러보기', '확인', '지도 돌아가기']) if (await t.find(p, l, { timeout: 400 })) await t.tap(p, l); };
try {
  const s = Date.now().toString(36);
  await Promise.all([t.signup(a, `ma.${s}@example.test`, '찬이', '남성'), t.signup(b, `mb.${s}@example.test`, '혜지', '여성')]);
  const me = p => p.page.evaluate(() => JSON.parse(localStorage.getItem('sb-127-auth-token')).user.id), A = await me(a), B = await me(b);
  await api(a, '/friends/find', 'POST', { code: b.code });
  await api(a, '/friends/requests', 'POST', { user_id: B, relation: 'lover' });
  const asked = (await api(b, '/friends/requests')).body; await api(b, '/friends/requests/' + (asked.incoming ?? asked.received ?? asked)[0].id, 'POST', { accept: true, relation: 'lover' });
  const trip = (await api(a, '/trips', 'POST', { name: '오사카 두 사람', country: '일본', city: '오사카', start_date: day(0), end_date: day(2), timezone: 'Asia/Tokyo', relation: 'couple' })).body;
  const inv = await api(a, `/trips/${trip.id}/invitations`, 'POST', { users: [B] }); if (inv.status >= 300) throw Error('invite ' + JSON.stringify(inv));
  const act = (p, operation, payload) => api(p, `/trips/${trip.id}/actions`, 'POST', { operation, payload, request_id: crypto.randomUUID() });
  const spot = async (name, category, lat, lng) => (await act(a, 'spot', { name, category, lat, lng, osm_ref: null })).body.id;
  const glico = await spot('도톤보리 글리코 사인', 'sight', 34.66896, 135.50124), cafe = await spot('강가 카페', 'cafe', 34.6695, 135.5035), hotel = await spot('난바 호텔', 'stay', 34.6671, 135.5022);
  const quest = (name, saved_id, category, target = 'all', due = day(0)) => act(a, 'quest_create', { name, description: '', kind: 'SUB', priority: 3, reward: 100, saved_id, day: due, category, target, assignees: [], proof: 'auto', together: false });
  await quest('글리코 앞에서 같이 사진 찍기', glico, 'photo'); await quest('푸딩 하나씩 먹기', cafe, 'food'); await quest('엄마 선물 고르기', null, 'shop', 'me'); await quest('밤 산책하기', null, 'free');
  await api(a, `/trips/${trip.id}/stays`, 'PUT', { saved_id: hotel, check_in: day(0), check_out: day(2), check_in_time: '15:00', check_out_time: '11:00', booking: null, memo: null });
  await b.page.goto(t.BASE + '/notifications'); await t.tap(b, '초대했어요', { exact: false, timeout: 20000, after: 1200 }); await t.tap(b, '참여하기', { timeout: 20000, after: 2500 });
  // The day guide's bubble (tutorial.mjs tests it) would hide what is measured here.
  for (const p of [a, b]) await p.page.evaluate(() => { const me = JSON.parse(localStorage.getItem('sb-127-auth-token')).user.id, k = 'tripquest:offline:tutorial-' + me, v = JSON.parse(localStorage.getItem(k)); v.active = null; v.runs.arriving = { trip: '', status: 'done', step: 'end', page: 0, reached: 'end' }; localStorage.setItem(k, JSON.stringify(v)); });
  await a.page.goto('about:blank'); await a.page.goto(t.BASE + '/'); await sees(a, '오사카 두 사람', 30000); await t.sleep(4000); await quiet(a); await quiet(b);
  await note(a, '지도');
  await tab(a, ['퀘스트']); await note(a, '퀘스트탭');
  await tab(a, ['여행', '여행 일정']); await note(a, '여행탭');
  await tab(a, ['친구']); await note(a, '친구탭'); await tab(a, ['마이']); await note(a, '마이탭'); await tab(a, ['지도']);
  await a.page.goto(t.BASE + `/?place=${glico}`); await sees(a, '들를 곳에 추가', 25000); await t.sleep(2500); await note(a, '장소시트', ['들를 곳에 추가']);
  await t.tap(a, '퀘스트 만들기', { after: 900 }); await note(a, '퀘스트작성', ['퀘스트 만들기', '만들기']);
  await a.page.goto(t.BASE + '/trip/edit'); await a.page.locator('input,[role=button]').first().waitFor(); await t.sleep(1500); await note(a, '여행만들기', ['저장', '여행 만들기']);
  await a.page.goto(t.BASE + '/'); await sees(a, '오사카 두 사람', 30000); await t.sleep(3000);
  await b.page.goto(t.BASE + '/'); await sees(b, '오사카 두 사람', 30000); await t.sleep(3500); await quiet(b); await note(b, '상대방-지도');
} catch (e) { check(false, '중단', e.message); await shot(a, 'STOP'); }
writeFileSync(join(t.OUT, `measure-${t.LABEL}${small ? '-small' : ''}.json`), JSON.stringify(out, null, 1));
for (const [k, v] of Object.entries(out)) console.log(k.padEnd(10), `지도 ${v.mapFree}%  버튼 ${v.controls}  <40px ${v.tiny}`, v.main === undefined ? '' : `주버튼 보임 ${v.main}`, v.tinyNames.join(' | '));
await t.finish({ measured: out });
