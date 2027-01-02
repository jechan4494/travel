// A travel day on two phones: the numbers that count down on the map, each person's own clears and skips, filters, a second visit,
// quick adding, no connection, late stops, the two ways to travel, the briefing and the end of the day.
import * as t from './lib.mjs';
import { readFileSync } from 'node:fs';
const { check, tap, sees, shot, api } = t;
const run = process.env.RUN ?? 'main';
const small = process.env.SMALL ? { width: 320, height: 568 } : {};
const a = await t.phone('A', small), b = await t.phone('B', small);
const GUIDES = [...readFileSync(new URL('../../../src/features/tutorial/guides.ts', import.meta.url), 'utf8').matchAll(/^\s*(?:export const \w+: Guide = \{ )?id: '(\w+)'/gm)].map(m => m[1]);
let trip;
const act = async (p, operation, payload, request_id = crypto.randomUUID()) => { const r = await api(p, `/trips/${trip.id}/actions`, 'POST', { operation, payload, request_id }); if (r.status >= 300) console.log('  act', operation, r.status, JSON.stringify(r.body)); return r.body; };
const snap = async p => (await api(p, `/trips/${trip.id}/snapshot`)).body;
const day = n => new Date(Date.now() + 9 * 3600e3 + n * 86400e3).toISOString().slice(0, 10);
const clock = min => new Date(Date.now() + 9 * 3600e3 + min * 60e3).toISOString().slice(11, 16);
/** What the map's one marker for each place says: "가✓ 나1! 다2" (! is the next destination, - skipped, ~ not sent yet). */
const marks = p => p.page.evaluate(async () => { const s = globalThis.__tripquestMap.getSource('saved'), f = await s.getData?.() ?? s._data;
  return (f.geojson ?? f).features.filter(x => x.properties.mark).map(x => { const [, state, n, next, d, wait] = x.properties.mark.split('|'); return x.properties.name + (d ? `(${d})` : '') + (state === 'open' ? n : state === 'done' ? '✓' : '-') + (next === '1' ? '!' : '') + (wait === '1' ? '~' : ''); }).sort().join(' '); }).catch(e => e.message.slice(0, 80));
const until = async (get, want, ms = 8000) => { const at = Date.now(); let last; while (Date.now() - at < ms) { last = await get(); if (last === want) return true; await t.sleep(120); } console.log('  last', last, '| wanted', want); return false; };
const on = (p, want, what, ms) => until(() => marks(p), want, ms).then(ok => check(ok, what));
const home = async (p, q = '') => { await p.page.goto(t.BASE + '/' + q); await p.page.waitForFunction(() => globalThis.__tripquestMap?.getSource('saved'), null, { timeout: 40000 }); await t.sleep(900); };
const fits = p => p.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
const xp = async p => { const r = await api(p, '/me/traveler'); return r.body?.xp; };
try {
  const stamp = Date.now().toString(36);
  await Promise.all([t.signup(a, `ca.${stamp}@example.test`, '하나', '남성'), t.signup(b, `cb.${stamp}@example.test`, '두리', '여성')]);
  trip = (await api(a, '/trips', 'POST', { name: '브리핑 여행', country: '일본', city: '오사카', start_date: day(0), end_date: day(1), timezone: 'Asia/Tokyo', relation: 'couple' })).body;
  const B = await b.page.evaluate(() => JSON.parse(localStorage.getItem('sb-127-auth-token')).user.id);
  await api(a, '/friends/find', 'POST', { code: b.code }); await api(a, '/friends/requests', 'POST', { user_id: B, relation: 'lover' }); const asked = (await api(b, '/friends/requests')).body;
  await api(b, '/friends/requests/' + (asked.incoming ?? asked.received ?? asked)[0].id, 'POST', { accept: true, relation: 'lover' }); await api(a, `/trips/${trip.id}/invitations`, 'POST', { users: [B] });
  await b.page.goto(t.BASE + '/notifications'); await tap(b, '초대했어요', { exact: false, timeout: 20000, after: 1000 }); await tap(b, '참여하기', { timeout: 20000, after: 1500 });
  for (const p of [a, b]) await p.page.evaluate(ids => { const me = JSON.parse(localStorage.getItem('sb-127-auth-token')).user.id, k = 'tripquest:offline:tutorial-' + me, v = JSON.parse(localStorage.getItem(k)); for (const id of ids) v.runs[id] = { trip: '', status: 'done', step: 'end', page: 0, reached: 'end' }; localStorage.setItem(k, JSON.stringify(v)); }, GUIDES);
  const P = {}; for (const [n, km] of [['가', 0], ['나', 1], ['다', 2], ['라', 3], ['마', 4]]) P[n] = (await act(a, 'spot', { name: n, category: 'sight', lat: 34.67, lng: 135.5 + km * 0.0109, osm_ref: null })).id;
  if (run === 'old') {
    // A database without per-person stops: the app keeps to what it had before, and nothing new is offered.
    const made = await act(a, 'schedule', { day: day(0), saved_id: P['가'], starts: '10:00', minutes: 60 }); await home(a); await t.sleep(2500); let x = await t.text(a);
    check(!x.includes('오늘의 여행 브리핑') && !(await t.find(a, '날짜와 시간대 고르기', { exact: false, timeout: 1500 })), '이전 DB: 새 기능은 보이지 않음'); check(!!made.id || (await snap(a)).items.length === 1, '이전 DB: 일정 추가'); await shot(a, '이전-지도');
    await home(a, '?place=' + P['나']); await tap(a, '일정에 추가', { timeout: 20000, after: 900 }); check(await sees(a, '며칠째에 갈까요?'), '이전 DB: 예전 방식의 일정 추가'); await tap(a, 'Day 2 ·', { exact: false }); await a.page.locator('[data-testid="field-시간"]').click(); await t.sleep(600); await tap(a, '13시', { role: 'radio', after: 800 }); await tap(a, '13시로 정하기', { after: 600 }); await tap(a, '일정에 추가하기', { after: 1500 }); check((await snap(a)).items.length === 2, '이전 DB: 화면에서도 저장', (await t.text(a)).slice(0, 300));
    await a.page.goto(t.BASE + '/itinerary'); check(await sees(a, '우리 순서', 20000) || await sees(a, '가', 2000), '이전 DB: 일정표'); await shot(a, '이전-일정표');
    throw Object.assign(Error('done'), { done: true });
  }
  if (run === 'end') {
    // O: the same request twice, both of us at once, and two edits of one stop.
    const one = (await act(a, 'schedule', { day: day(0), saved_id: P['가'] })).id, two = (await act(a, 'schedule', { day: day(0), saved_id: P['나'] })).id, id = crypto.randomUUID();
    await Promise.all([1, 2, 3, 4, 5].map(() => act(a, 'stop', { id: one, status: 'done' }, id)).concat([1, 2, 3].map(() => act(a, 'stop', { id: one, status: 'done' })), act(b, 'stop', { id: one, status: 'done' })));
    const won = [await xp(a), await xp(b)], again = crypto.randomUUID(); for (const status of ['open', 'done', 'skipped', 'done']) await act(a, 'stop', { id: one, status }); await act(a, 'stop', { id: one, status: 'done' }, again);
    let sa = await snap(a); check(sa.items.find(i => i.id === one).state === 'done' && (await snap(b)).items.find(i => i.id === one).state === 'done' && sa.items.find(i => i.id === one).done_by.length === 1, 'O. 동시에 여러 번 눌러도 사람마다 완료 한 번');
    check(JSON.stringify(won) === JSON.stringify([await xp(a), await xp(b)]), 'O. 경험치는 한 번만', [won, await xp(a), await xp(b)]);
    const rev = sa.items.find(i => i.id === two).revision, edit = (p, starts) => api(p, `/trips/${trip.id}/actions`, 'POST', { operation: 'item_edit', payload: { id: two, revision: rev, starts }, request_id: crypto.randomUUID() }), got = await Promise.all([edit(a, '10:00'), edit(b, '11:00')]);
    check(got.filter(r => r.status < 300).length === 1 && got.some(r => r.status === 409), 'O. 같은 일정을 동시에 고치면 한쪽만 저장하고 알려 줌', got.map(r => r.status));
    // A mate takes the stop I have cleared out of the plan: my visit and what I earned stay.
    await act(b, 'stop', { id: two, status: 'done' }); await act(a, 'item_delete', { id: one }); const left = await snap(b); check(!left.items.some(i => i.id === one) && await xp(b) === won[1] && left.visits.some(v => v.saved_id === P['가']), '일정을 지워도 방문 기록과 경험치는 남음', left.visits?.length);
    await act(a, 'schedule', { day: day(0), saved_id: P['다'] });
    // N: the end of the trip, with one stop never visited.
    const had = (await snap(a)).items.length; await home(a); if (await sees(a, '오늘의 여행 브리핑', 9000)) await tap(a, '건너뛰기', { after: 900 }); await tap(a, '접기', { timeout: 1500 }).catch(() => {});
    const ended = await api(a, `/trips/${trip.id}/status`, 'PUT', { status: 'COMPLETED' }); console.log('  end', ended.status, JSON.stringify(ended.body).slice(0, 160)); await home(a); await t.sleep(1500); await shot(a, 'N-여행-종료');
    sa = await snap(a); check(sa.items.length === had && sa.items.filter(i => i.state !== 'done').length >= 1, 'N. 종료 뒤에도 일정은 그대로, 미방문은 미방문', [sa.items, sa.trip.phase]); check(!(await t.text(a)).includes('오늘의 여행 브리핑'), '끝난 여행에는 브리핑이 없음');
    throw Object.assign(Error('done'), { done: true });
  }
  // The briefing with nothing planned: a day can begin all the same, and it comes once.
  check(await sees(a, '오늘의 여행 브리핑', 20000), '여행일 첫 실행: 브리핑'); let x = await t.text(a);
  check(/DAY 1 · 오사카/.test(x) && /현지 시각 \d\d:\d\d/.test(x) && x.includes('자유 탐험') && !x.includes('0%'), '브리핑: 지역·날짜·시각, 일정이 없어도 실패 아님', x.slice(0, 400)); check(await sees(a, 'Open-Meteo', 8000), '날씨'); check(await fits(a), '브리핑이 넘치지 않음'); await shot(a, '브리핑');
  await tap(a, '계획형으로 시작', { after: 900 }); check((await snap(a)).mine.style === 'plan' && (await snap(b)).mine.style === null, '여행 방식은 사람마다');
  await tap(a, '건너뛰기', { after: 900 }); await home(a); await t.sleep(2500); check(!(await t.text(a)).includes('오늘의 여행 브리핑'), '같은 날 다시 켜도 브리핑은 한 번');

  // Quick adding: one tap each.
  for (const n of ['가', '나', '다', '라']) { await home(a, '?place=' + P[n]); await tap(a, '일정에 추가', { timeout: 20000, after: 700 }); if (n === '가') { check(await sees(a, '오늘의 여행 일정에 추가했어요.', 5000), '한 번 눌러 일정에 추가'); check(['수정', '실행 취소'].every(async w => (await t.text(a)).includes(w)), '수정·실행 취소'); await shot(a, '빠른-추가'); } }
  await on(a, '가1! 나2 다3 라4', 'A. 지도 번호 1 2 3 4'); let s = await snap(a); check(s.items.length === 4 && s.items.every(i => i.starts === null && i.minutes === null && i.day === day(0)), '시간과 머무는 시간은 미정'); await shot(a, 'A-지도');
  const ids = Object.fromEntries(s.items.map(i => [s.places.find(p => p.id === i.saved_id).name, i.id])), plan = s.items.map(i => i.id).join();
  await home(a, '?place=' + P['나']); await tap(a, '일정에 추가', { timeout: 20000, after: 900 }); check(await sees(a, '이미 일정에 있는 곳이에요', 5000) && (await snap(a)).items.length === 4, '같은 날 같은 곳: 기존 일정인지 재방문인지 물음'); await shot(a, '이미-있음');
  await home(b); await on(b, '가1! 나2 다3 라4', '메이트도 같은 계획');

  // B and I: mine only.
  await home(a); const before = await xp(a), mate = await xp(b); check(await sees(a, '방문 완료 0/4 · 다음 목적지'), '목적지 카드'); await shot(a, '목적지-카드');
  await tap(a, '방문 완료', { after: 400 }); await on(a, '가✓ 나1! 다2 라3', 'B. 첫 장소 클리어 → 나머지가 1번부터'); check(await sees(a, '장소 클리어!', 4000) && (await t.text(a)).includes('다음 목적지는 나예요.'), '클리어 안내와 다음 목적지', (await t.text(a)).slice(0, 300)); await shot(a, 'B-클리어'); check(await sees(a, '\n+100 XP', 6000), '받은 경험치가 끝까지 올라감');
  check((await snap(a)).items.map(i => i.id).join() === plan, '계획 순서와 ID는 그대로'); await t.sleep(2500); await on(b, '가1! 나2 다3 라4', 'I. 메이트의 지도와 번호는 그대로'); const after = await xp(a); check(await xp(b) === mate, '메이트의 경험치도 그대로'); console.log('  xp', before, after);
  // D: undo and clear again pays nothing more.
  await tap(a, '실행 취소', { after: 600 }); await on(a, '가1! 나2 다3 라4', 'D. 완료 취소 → 원래 자리로'); await tap(a, '방문 완료', { after: 800 }); await on(a, '가✓ 나1! 다2 라3', '다시 완료'); await t.sleep(800); check(await xp(a) === after, '취소하고 다시 완료해도 경험치는 한 번', [after, await xp(a)]);
  // C: another one first, chosen by me.
  await tap(a, '목적지 메뉴', { after: 800 }); await shot(a, '목적지-메뉴'); check(await fits(a), '메뉴가 넘치지 않음'); await tap(a, '다른 목적지 선택', { after: 800 }); await tap(a, '다, 2번', { after: 900 }); await on(a, '가✓ 나1 다2! 라3', '목적지를 골라도 번호는 그대로'); check(await sees(a, '현재 목적지', 4000), '현재 목적지로 표시');
  await tap(a, '방문 완료', { after: 800 }); await on(a, '가✓ 나1! 다✓ 라2', 'C. 순서와 다르게 방문');
  // E
  await t.sleep(600); await tap(a, '목적지 메뉴', { after: 800 }); await tap(a, '오늘은 건너뛰기', { after: 900 }); await on(a, '가✓ 나- 다✓ 라1!', 'E. 건너뛰기 → 회색, 번호에서 빠짐'); check(await sees(a, '방문 완료 2/4'), '건너뛴 곳은 완료로 세지 않음'); await shot(a, 'E-건너뜀');
  await tap(a, '실행 취소', { after: 800 }); await on(a, '가✓ 나1! 다✓ 라2', '되돌리면 다시 번호');

  // J: no connection.
  await a.context.setOffline(true); await t.sleep(700); await tap(a, '방문 완료', { after: 800 }); await on(a, '가✓ 나✓~ 다✓ 라1!', 'J. 연결이 끊겨도 클리어, 기다리는 중 표시'); await shot(a, 'J-오프라인'); const held = await snap(b); check(held.items.length === 4, '상대 데이터는 그대로');
  await a.context.setOffline(false); await on(a, '가✓ 나✓ 다✓ 라1!', '다시 연결되면 저장', 40000); check((await snap(a)).items.find(i => i.id === ids['나']).state === 'done', '서버에도 저장');

  // L and K: times, filter, a second visit.
  const late = clock(-30) < clock(0) ? clock(-30) : '00:00'; s = await snap(a); const la = s.items.find(i => i.id === ids['라']); await act(a, 'item_edit', { id: la.id, revision: la.revision, starts: late, minutes: 60 });
  check(await sees(a, '예정 시간이 지났어요', 20000), 'F. 늦은 일정 표시, 자동 완료 없음'); await tap(a, '목적지 메뉴', { after: 800 }); x = await t.text(a); check(['예정 시간이 지났어요.', '지금 방문하기', '일정 변경', '오늘은 건너뛰기'].every(w => x.includes(w)), '늦었을 때의 선택지', x.slice(0, 500)); await shot(a, 'F-지연');
  await act(a, 'schedule', { day: day(0), saved_id: P['가'] }); await act(a, 'schedule', { day: day(1), saved_id: P['마'], starts: '19:00', minutes: 60 }); await home(a); await on(a, '가2 나✓ 다✓ 라1!', 'K. 같은 곳 두 번째 방문: 마커는 하나, 남은 방문을 보여줌');
  await tap(a, '날짜와 시간대 고르기', { exact: false, after: 800 }); await shot(a, 'L-필터'); check(await fits(a), '필터가 넘치지 않음'); await tap(a, '시간 미정', { exact: false, after: 700 }); await on(a, '가2 나✓ 다✓', 'L. 시간대로 가려도 번호는 그대로'); await tap(a, '전체 일정', { after: 500 }); await tap(a, '종일', { exact: false, after: 700 }); await on(a, '가(1)2 나(1)✓ 다(1)✓ 라(1)1 마(2)1', '전체 일정: 날짜마다 1번부터'); await shot(a, '전체-일정');
  // The list says the same as the map.
  await a.page.goto(t.BASE + '/itinerary'); await sees(a, '우리 순서', 30000); await tap(a, `DAY 1 · ${day(0)}`, { role: 'tab', after: 800 }); const list = await a.page.evaluate(() => [...document.querySelectorAll('[aria-label]')].filter(e => /^(남은 순서 \d+번|방문 완료|건너뜀)$/.test(e.getAttribute('aria-label')) && e.getClientRects().length).map(e => e.getAttribute('aria-label').replace(/[^\d]/g, '') || '✓').join(' ')); check(list === '✓ ✓ ✓ 1 2', '일정표 번호 = 지도 번호', list); await shot(a, '일정표');

  // M, G and the end of the day.
  await home(a); for (const _ of [1, 2]) { await tap(a, '방문 완료', { after: 1600 }); } await on(a, '가✓ 나✓ 다✓ 라✓', 'M. 모두 클리어: 번호 없음'); check(await sees(a, '오늘의 여행 일정을 클리어했어요!'), '일정 클리어 안내'); await shot(a, 'M-모두-클리어');
  const kept = await xp(a); await tap(a, '주변 탐험', { after: 900 }); check(await sees(a, '새로운 장소', 15000) && await sees(a, '직선', 20000), 'G. 실제 주변 장소 추천'); await t.sleep(2500); await shot(a, 'G-탐험'); check(await fits(a), '탐험이 넘치지 않음');
  await act(a, 'mine', { style: 'free' }); s = await snap(a); check(s.mine.style === 'free' && s.items.filter(i => i.done).length === 5 && await xp(a) === kept, 'G. 자유형으로 바꿔도 일정·완료·경험치는 그대로');
  await home(a); await tap(a, '하루 마무리', { after: 1500 }); check(await sees(a, '오늘의 일정 · 방문 완료 5/5'), '하루 마무리: 다녀온 일정'); await shot(a, '하루-마무리'); await tap(a, '오늘의 여행 마무리', { after: 1500 }); check((await snap(a)).mine.days[day(0)].ended === true && (await snap(b)).mine.days[day(0)]?.ended !== true, '마무리는 나만');
  await on(b, '가1! 나2 다3 라4', '끝까지 메이트의 번호는 그대로');
  await home(b); await tap(b, '방문 완료', { after: 800 }); await home(b); s = await snap(b); check(s.items[0].done_by?.length === 1 && s.items[0].state === 'done', '메이트가 다녀온 것도 보임', s.items[0]);
  for (const p of [a, b]) check(!p.errors.some(e => /pageerror/.test(e)), p.name + ' 화면 오류 없음', p.errors.filter(e => /pageerror/.test(e)).join('|'));
} catch (e) { if (!e.done) { check(false, '시나리오 중단', e.message.slice(0, 700)); await shot(a, 'STOP'); await shot(b, 'STOP'); } }
await t.finish();
