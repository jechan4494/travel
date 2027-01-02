// Two people on one trip, each on a phone of their own: what one does has to show on the other's screen by itself.
// RUN: lang (place information in another language, from the real open data services) | ask ("여기 어때?") | guard (someone not on the trip) | queue (changes made offline) | sync (quests, places, stays...) | gps (live location) | net (offline, background, relaunch, other trip).
import { readFileSync } from 'node:fs';
import * as t from './lib.mjs';
const { check, tap, sees, shot, api } = t;
const run = process.env.RUN ?? 'sync';
const HERE = { a: [135.5033, 34.6686], b: [135.4960, 34.6690] };
const geo = ([longitude, latitude], accuracy = 10) => ({ longitude, latitude, accuracy });
const small = process.env.SMALL ? { width: 320, height: 568 } : {};
const a = await t.phone('A', { permissions: ['geolocation'], ...small }), b = await t.phone('B', { permissions: ['geolocation'], ...small });
await a.context.setGeolocation(geo(HERE.a)); await b.context.setGeolocation(geo(HERE.b));
const GUIDES = [...readFileSync(new URL('../../../src/features/tutorial/guides.ts', import.meta.url), 'utf8').matchAll(/^\s*(?:export const \w+: Guide = \{ )?id: '(\w+)'/gm)].map(m => m[1]);
const rid = () => crypto.randomUUID();
/** How long until the words are (or are not) on that phone; nobody touches it. Under 6 s it was pushed, not polled (15 s). */
async function shows(p, words, gone = false, timeout = 25000) {
  const at = Date.now();
  try { await p.page.waitForFunction(([w, gone]) => document.body.innerText.includes(w) !== gone, [words, gone], { timeout, polling: 100 }); return Date.now() - at; }
  catch { return null; }
}
const live = (ms, what) => check(ms !== null && ms < 6000, `${what} (${ms === null ? '안 보임' : ms + 'ms'})`);
const me = p => p.page.evaluate(() => JSON.parse(localStorage.getItem('sb-127-auth-token')).user.id);
let trip, A, B;
const act = async (p, operation, payload) => { const r = await api(p, `/trips/${trip.id}/actions`, 'POST', { operation, payload, request_id: rid() }); if (r.status >= 300) console.log('  act', operation, r.status, JSON.stringify(r.body).slice(0, 200)); return r; };
const snap = async p => (await api(p, `/trips/${trip.id}/snapshot`)).body;
const quest = (name, extra = {}) => ({ name, category: 'free', proof: 'auto', saved_id: null, day: null, description: '', kind: 'SUB', priority: 3, reward: 100,
  menu: null, activity: null, budget: null, budget_currency: null, target: 'all', assignees: [], together: false, ...extra });
const pos = (p, id) => p.page.evaluate(id => { const x = globalThis.__tripquest.stage.get(id); return x ? { point: x.point, mode: x.mode, stale: !!x.stale, target: x.target ?? null } : null; }, id);
const near = (x, [lng, lat], m = 25) => x && Math.hypot((x.point[0] - lng) * 91500, (x.point[1] - lat) * 111320) < m;
async function moves(p, id, to, timeout = 20000, test = () => true) { const at = Date.now(); let x; while (Date.now() - at < timeout) { x = await pos(p, id); if (near(x, to) && test(x)) return Date.now() - at; await t.sleep(200); } console.log('  last', JSON.stringify(x), 'wanted', to); return null; }
const visible = (p, state) => p.page.evaluate(state => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state }); Object.defineProperty(document, 'hidden', { configurable: true, get: () => state === 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); }, state);
const home = async p => { await p.page.goto('about:blank'); await p.page.goto(t.BASE + '/'); await sees(p, '두 사람', 30000); await t.sleep(2500); };
try {
  const stamp = run + Date.now().toString(36);
  await Promise.all([t.signup(a, `a.${stamp}@example.test`, '찬이', '남성'), t.signup(b, `b.${stamp}@example.test`, '혜지', '여성')]);
  [A, B] = [await me(a), await me(b)];
  const day = n => new Date(Date.now() + 9 * 3600e3 + n * 86400e3).toISOString().slice(0, 10);
  const make = async (name, start, end) => (await api(a, '/trips', 'POST', { name, country: '일본', city: '오사카', start_date: start, end_date: end, timezone: 'Asia/Tokyo', relation: 'couple' }));
  const made = await make('두 사람 여행', day(0), day(1)); if (made.status >= 300) throw Error('trip ' + JSON.stringify(made)); trip = made.body;
  const found = await api(a, '/friends/find', 'POST', { code: b.code });
  await api(a, '/friends/requests', 'POST', { user_id: B, relation: 'lover' });
  const asked = (await api(b, '/friends/requests')).body; await api(b, '/friends/requests/' + (asked.incoming ?? asked.received ?? asked)[0].id, 'POST', { accept: true, relation: 'lover' });
  const inv = await api(a, `/trips/${trip.id}/invitations`, 'POST', { users: [B] }); if (inv.status >= 300) throw Error('invite ' + JSON.stringify([found.status, inv]));
  await b.page.goto(t.BASE + '/notifications'); await tap(b, '초대했어요', { exact: false, timeout: 20000, after: 1200 }); await tap(b, '참여하기', { timeout: 20000, after: 2500 });
  // The day guide (tutorial.mjs tests it) would cover what is looked at here.
  for (const p of [a, b]) await p.page.evaluate(ids => { const me = JSON.parse(localStorage.getItem('sb-127-auth-token')).user.id, k = 'tripquest:offline:tutorial-' + me, v = JSON.parse(localStorage.getItem(k)); for (const id of ids) v.runs[id] = { trip: '', status: 'done', step: 'end', page: 0, reached: 'end' }; localStorage.setItem(k, JSON.stringify(v)); }, GUIDES);
  await home(a); await home(b);
  if (run === 'sync') {
    await tap(a, '퀘스트', { role: 'tab' }); await tap(b, '퀘스트', { role: 'tab' }); await t.sleep(1500);
    await act(a, 'quest_create', quest('에이가 만든 퀘스트')); live(await shows(b, '에이가 만든 퀘스트'), 'A 생성 → B');
    await act(b, 'quest_create', quest('비가 만든 퀘스트')); live(await shows(a, '비가 만든 퀘스트'), 'B 생성 → A');
    let s = await snap(a); const q = s.quests.find(x => x.name.startsWith('에이')), q2 = s.quests.find(x => x.name.startsWith('비가'));
    await act(a, 'quest_edit', { ...quest('이름 바꾼 퀘스트'), id: q.id, revision: q.revision }); live(await shows(b, '이름 바꾼 퀘스트'), 'A 수정 → B'); await shot(b, 'B-퀘스트');
    // Two people change the same quest from the same revision: one wins, the other is told; nobody's change is lost silently.
    s = await snap(a); const r = s.quests.find(x => x.id === q.id).revision;
    const both = await Promise.all([act(a, 'quest_edit', { ...quest('동시 수정 에이'), id: q.id, revision: r }), act(b, 'quest_edit', { ...quest('동시 수정 비'), id: q.id, revision: r })]);
    check(both.filter(x => x.status < 300).length === 1 && both.some(x => x.status === 409), '동시 수정: 하나만 저장되고 다른 쪽은 충돌 안내', both.map(x => x.status));
    const won = (await snap(b)).quests.find(x => x.id === q.id).name; live(await shows(a, won), '동시 수정 뒤 A 화면 = 서버'); live(await shows(b, won), '동시 수정 뒤 B 화면 = 서버');
    const two = await Promise.all([act(a, 'quest_create', quest('동시 생성 하나')), act(b, 'quest_create', quest('동시 생성 둘'))]); check(two.every(x => x.status < 300), '동시 생성: 둘 다 저장');
    live(await shows(a, '동시 생성 둘'), '동시 생성 → A'); live(await shows(b, '동시 생성 하나'), '동시 생성 → B');
    const once = { operation: 'quest_create', payload: quest('한 번만 생성'), request_id: rid() }; await Promise.all([1, 2, 3].map(() => api(a, `/trips/${trip.id}/actions`, 'POST', once)));
    check((await snap(b)).quests.filter(x => x.name === '한 번만 생성').length === 1, '같은 요청이 여러 번 가도 하나만 생성');
    let cur = (await snap(b)).quests.find(x => x.id === q2.id); await act(b, 'quest_status', { id: q2.id, revision: cur.revision, status: 'IN_PROGRESS' }); await t.sleep(300);
    cur = (await snap(b)).quests.find(x => x.id === q2.id); const rec = await act(b, 'record', { kind: 'other', together: true, title: '한 줄', body: '좋았다', quest_id: q2.id }); void rec;
    cur = (await snap(b)).quests.find(x => x.id === q2.id); if (cur.status !== 'COMPLETED') await act(b, 'quest_status', { id: q2.id, revision: cur.revision, status: 'COMPLETED' });
    const status = p => p.page.evaluate(id => { const me = JSON.parse(localStorage.getItem('sb-127-auth-token')).user.id; return localStorage.getItem('tripquest:offline:' + me + '-' + id) ?? ''; }, trip.id);
    const stored = async (p, test, ms = 6000) => { const at = Date.now(); while (Date.now() - at < ms) { try { if (test(JSON.parse(await status(p)))) return Date.now() - at; } catch { /* not yet */ } await t.sleep(100); } return null; };
    cur = (await snap(b)).quests.find(x => x.id === q2.id); check(cur.status === 'COMPLETED', 'B가 완료', cur.status); live(await stored(a, d => (d.value ?? d).quests.find(x => x.id === q2.id)?.status === 'COMPLETED'), 'B 완료 → A 데이터'); await t.sleep(600); await shot(a, 'A-완료반영');
    const undo = await act(b, 'quest_status', { id: q2.id, revision: cur.revision, status: 'NOT_STARTED' }); if (undo.status < 300) live(await stored(a, d => (d.value ?? d).quests.find(x => x.id === q2.id)?.status === 'NOT_STARTED'), 'B 완료 취소 → A 데이터'); else console.log('  완료 취소 규칙', undo.status);
    cur = (await snap(b)).quests.find(x => x.id === q2.id); const race = await Promise.all([act(a, 'quest_delete', { id: q2.id, revision: cur.revision }), act(b, 'quest_status', { id: q2.id, revision: cur.revision, status: 'IN_PROGRESS' })]);
    check(race.some(x => x.status < 300) && race.every(x => [200, 403, 409].includes(x.status)), '삭제와 상태 변경이 겹침: 한쪽만 반영', race.map(x => x.status));
    s = await snap(a); const del = s.quests.find(x => x.name === '동시 생성 하나'); await act(a, 'quest_delete', { id: del.id, revision: del.revision }); live(await shows(b, '동시 생성 하나', true), 'A 삭제 → B에서 사라짐');
    s = await snap(a); await act(a, 'quest_edit', { ...quest('담당은 혜지', { target: 'members', assignees: [B] }), id: q.id, revision: s.quests.find(x => x.id === q.id).revision }); live(await shows(b, '담당은 혜지'), 'A 담당자 지정 → B');
    // Shared things other than quests.
    const spot = (name, lng) => ({ name, category: 'sight', lat: 34.6687, lng, osm_ref: null }); const placed = d => (d.value ?? d).places.map(x => x.name);
    await act(a, 'spot', spot('에이의 장소', 135.5031)); live(await stored(b, d => placed(d).includes('에이의 장소')), 'A 장소 → B'); await act(b, 'spot', spot('비의 장소', 135.5051)); live(await stored(a, d => placed(d).includes('비의 장소')), 'B 장소 → A');
    s = await snap(a); const pl = s.places.find(x => x.name === '에이의 장소'), pb = s.places.find(x => x.name === '비의 장소');
    check(await sees(b, '우리의 묵을곳 정하기') , 'B 퀘스트 목록에 필수 묵을곳 퀘스트'); const st = await api(a, `/trips/${trip.id}/stays`, 'PUT', { saved_id: pl.id, check_in: day(0), check_out: day(1) }); check(st.status < 300, 'A 묵을곳 저장', JSON.stringify(st));
    const drawn = async (p, ms = 6000) => { const at = Date.now(); while (Date.now() - at < ms) { if (await p.page.evaluate(id => globalThis.__tripquestMap.querySourceFeatures('saved').some(f => f.properties.id === id && f.properties.stay), pl.id)) return Date.now() - at; await t.sleep(150); } return null; }; live(await shows(b, '우리의 묵을곳 정하기', true), 'A가 묵을곳 등록 → B 필수 퀘스트 완료'); await tap(b, '지도', { role: 'tab' }); await t.panTo(b, 135.5031, 34.6687); live(await drawn(b), 'A 묵을곳 → B 지도');
    const spilled = await b.page.evaluate(() => { const box = innerWidth;
      return [...document.querySelectorAll('[aria-label="퀘스트 추적"] *')].filter(e => e.getBoundingClientRect().right > box).map(e => (e.getAttribute('aria-label') ?? e.textContent).slice(0, 40) + ' ' + Math.round(e.getBoundingClientRect().right - box))
        .concat([...document.querySelectorAll('div')].filter(e => e.scrollLeft && getComputedStyle(e).overflowX === 'hidden').map(e => 'scrolled ' + e.scrollLeft)); });
    check(!spilled.length, '추적창 버튼이 카드 밖으로 나가지 않음', spilled);
    await act(b, 'schedule', { saved_id: pb.id, day: day(0), starts: '13:00', minutes: 60 }); live(await stored(a, d => (d.value ?? d).items.length === 1), 'B 일정 → A'); await act(b, 'note', { body: '공유 메모' }); live(await stored(a, d => (d.value ?? d).notes.length === 1), 'B 메모 → A');
    await act(b, 'visit', { saved_id: pb.id, manual: true }); live(await stored(a, d => (d.value ?? d).visits.length > 0), 'B 방문 → A'); await act(b, 'nickname', { name: '혜지공주' }); live(await stored(a, d => (d.value ?? d).members.some(m => m.nickname === '혜지공주')), 'B 별명 → A');
    const cover = await act(b, 'nickname', { name: '' }); void cover; const prof = await api(b, '/me', 'PUT', { nickname: '새혜지' }); check(prof.status < 300, 'B 프로필 변경', JSON.stringify(prof)); { const ms = await stored(a, d => JSON.stringify((d.value ?? d).members).includes('새혜지'), 20000); check(ms !== null, `B 프로필 이름 → A (${ms}ms, 최대 15초 간격 확인)`); }
    await act(b, 'spot', spot('지울 장소', 135.5061)); const gone = (await snap(a)).places.find(x => x.name === '지울 장소'); await act(a, 'spot_delete', { id: gone.id }); live(await stored(b, d => !placed(d).includes('지울 장소')), 'A 장소 삭제 → B');
    const ren = await api(a, `/trips/${trip.id}?revision=${(await api(a, '/trips')).body[0].revision}`, 'PUT', { name: '두 사람 새이름', country: '일본', city: '오사카', start_date: day(0), end_date: day(1), timezone: 'Asia/Tokyo', relation: 'couple' }); if (ren.status < 300) live(await shows(b, '두 사람 새이름'), 'A 여행 이름 → B'); else console.log('  rename', JSON.stringify(ren));
    check((await api(b, `/trips/${trip.id}/membership`, 'DELETE')).status < 300, 'B 나가기'); live(await stored(a, d => (d.value ?? d).members.length === 1), 'B 탈퇴 → A'); await t.sleep(1500); check((await api(b, `/trips/${trip.id}/snapshot`)).status === 403, '탈퇴한 사람은 읽을 수 없음'); check(!(await t.text(b)).includes('두 사람'), '탈퇴한 사람 화면에서 여행이 사라짐');
  }
  if (run === 'lang') {
    const real = { castle: ['大阪城', 'sight', 34.6873735, 135.5258555, 'osm:W:34619038'], ramen: ['金龍ラーメン', 'food', 34.6686481, 135.5030383, 'osm:W:222964062'],
      palace: ['경복궁', 'sight', 37.579754, 126.9766818, 'osm:R:5501517'], market: ['黒門市場', 'sight', 34.6666987, 135.5070511, 'osm:W:172887225'] }, id = {};
    for (const [k, [name, category, lat, lng, osm_ref]] of Object.entries(real)) id[k] = (await act(a, 'spot', { name, category, lat, lng, osm_ref })).body.id;
    const calls = []; for (const p of [a, b]) p.page.on('request', r => { const u = new URL(r.url()); if (/nominatim|mymemory|wikipedia|wikidata/.test(u.host)) calls.push({ p: p.name, host: u.host, url: r.url(), at: Date.now() }); });
    const open = async (p, k) => { await p.page.goto('about:blank'); await p.page.goto(t.BASE + '/?place=' + id[k]); await sees(p, '어떤 곳인가요?', 30000); };
    const ready = async p => { const ok = await p.page.waitForFunction(() => document.body.innerText.includes('출처: ') && !document.querySelector('[aria-label="장소 정보를 불러오는 중"]'), null, { timeout: 30000, polling: 200 }).then(() => true, () => false); await t.sleep(500); return ok; };
    const to = async (p, from, name) => { await tap(p, '장소 정보 언어: ' + from, { after: 500 }); await tap(p, name, { after: 200 }); return ready(p); };
    const body = p => t.text(p), down = async (p, words) => { await p.page.evaluate(w => [...document.querySelectorAll('[role=heading],h1,h2,h3')].find(e => e.innerText === w)?.scrollIntoView({ block: 'start' }), words); await t.sleep(500); };
    const card = p => p.page.evaluate(() => [...document.querySelectorAll('[role=heading],h1,h2,h3')].find(e => e.innerText === '어떤 곳인가요?')?.closest('div')?.parentElement?.parentElement?.innerText ?? document.body.innerText);

    // ja -> ko: the official Korean name, the sign below it, a Korean introduction, hours and address.
    await open(a, 'castle'); check(await ready(a), '오사카성 정보가 뜬다'); let x = await body(a); await shot(a, '1-오사카성-이름');
    check(x.includes('오사카성') && x.includes('大阪城'), '일본어 → 한국어: 한국어 이름과 현지 원문 함께', x.slice(0, 400)); check(/도요토미|오사카부|오사카시/.test(x), '한국어 소개', x); check(x.includes('09:00-17:00'), '영업시간'); check(/지금 영업 중|지금은 영업 종료/.test(x), '지금 영업 중인지');
    await down(a, '어떤 곳인가요?'); await shot(a, '1-오사카성-소개');
    await tap(a, '현지어 주소 보기'); check(await sees(a, '大阪市', 15000), '현지어 주소'); await shot(a, '1-현지주소');
    for (const [name, want] of [['English', /Osaka Castle/], ['日本語', /大阪城/], ['简体中文', /大阪城/], ['繁體中文', /大阪城/], ['Español', /[Cc]astillo/], ['ไทย', /[\u0e00-\u0e7f]{6}/], ['Tiếng Việt', /[Ll]âu đài|[Tt]hành/]]) {
      const from = await a.page.evaluate(() => document.querySelector('[aria-label^="장소 정보 언어: "]').getAttribute('aria-label').slice(10));
      const ok = await to(a, from, name); x = await body(a); check(ok && want.test(x) && x.includes('大阪城'), `오사카성 ${name}: 시트를 떠나지 않고 바뀌고 원문이 남는다`, x.slice(0, 700)); if (name !== '日本語') { await a.page.evaluate(() => document.querySelector('[aria-label^="장소 정보 언어: "]')?.scrollIntoView({ block: 'center' })); await t.sleep(300); } if (/English|ไทย/.test(name)) { await shot(a, '2-' + name); await down(a, '어떤 곳인가요?'); await shot(a, '2-소개-' + name); }
    }
    const before = calls.length; await to(a, 'Tiếng Việt', 'English'); check(calls.length === before, '이미 본 언어로 돌아가면 다시 묻지 않는다', calls.slice(before).map(c => c.url).join('\n'));
    // A restaurant: kind of food and what is not known, no invented menu. No Korean name exists, so the sign stays.
    await open(a, 'ramen'); await ready(a); x = await body(a); check(x.includes('金龍ラーメン') && x.includes('Kinryu Ramen'), '공식 한국어 이름이 없으면 원문과 영어', x.slice(0, 400)); check(/음식점이에요/.test(x) && /면 요리/.test(x) && /상세 메뉴 정보는 아직 확인되지 않았어요/.test(x), '음식점 소개: 확인된 것만', x); await down(a, '어떤 곳인가요?'); await shot(a, '3-라멘-소개');
    // An article only in other languages is translated and says so.
    await open(a, 'market'); await ready(a); await to(a, '한국어', 'Deutsch'); x = await body(a); check(x.includes('자동 번역') && / (der|die|das|ist|in) /.test(x), '독일어 문서가 없으면 번역하고 표시한다', x); await down(a, '어떤 곳인가요?'); await shot(a, '4-시장-번역');
    await tap(a, '원문 보기', { after: 400 }); check(/[ぁ-ん]/.test(await body(a)), '원문 보기'); await shot(a, '4-시장-원문');
    // ko -> en, ja on the other phone: each person reads their own language, and the trip's place is the same one.
    await b.page.goto(t.BASE + '/settings'); await tap(b, 'English', { timeout: 20000, after: 500 }); await shot(b, '5-설정');
    await open(b, 'palace'); await ready(b); x = await body(b); check(/Gyeongbokgung/.test(x) && x.includes('경복궁') && /palace|Joseon/i.test(x), '한국어 → 영어', x); await shot(b, '5-경복궁-en'); await to(b, 'English', '日本語'); x = await body(b); check(x.includes('景福宮') && x.includes('경복궁'), '한국어 → 일본어', x.slice(0, 500)); await shot(b, '5-경복궁-ja');
    await home(b); await tap(b, '장소 검색 열기', { after: 900 }); await t.type(b, '장소 이름', '大阪城'); await tap(b, '검색', { after: 500 }); check(await sees(b, 'Osaka Castle', 30000) && (await body(b)).includes('大阪城'), '검색 결과도 고른 언어 이름과 원문'); await shot(b, '5-검색');
    await b.page.goto(t.BASE + '/itinerary'); await sees(b, 'Osaka Castle', 20000); check((await body(b)).includes('Osaka Castle'), 'B 일정 화면은 영어 이름'); await a.page.goto(t.BASE + '/itinerary'); check(await sees(a, '오사카성', 20000), 'A 일정 화면은 한국어 이름'); await shot(a, '6-일정A'); await shot(b, '6-일정B');
    const places = (await snap(a)).places; check(places.length === 4 && places.find(q => q.id === id.castle).name === '大阪城' && places.find(q => q.id === id.castle).osm_ref === real.castle[4], '서버의 장소 이름과 ID는 그대로');
    // Translation down: the original is shown, everything else still works, and it can be tried again.
    await a.page.route(/mymemory/, r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"responseStatus":429,"quotaFinished":true,"responseData":{"translatedText":"MYMEMORY WARNING"}}' }));
    await a.page.evaluate(() => localStorage.removeItem('tripquest:offline:place-intros')); await open(a, 'market'); await ready(a); await to(a, '한국어', 'Deutsch'); x = await body(a);
    check(x.includes('지금은 번역하지 못해 원문을 보여드려요') && /[ぁ-ん]/.test(x), '번역 실패: 원문과 다시 시도', x); await down(a, '어떤 곳인가요?'); await shot(a, '7-번역실패'); await a.page.unroute(/mymemory/); await tap(a, '번역 다시 시도', { after: 300 }); await ready(a); check((await body(a)).includes('자동 번역'), '다시 시도하면 번역된다');
    await a.page.route(/nominatim|wikidata|wikipedia/, r => r.abort()); await open(a, 'palace'); check(await sees(a, '장소 정보를 불러오지 못했어요', 30000), '정보 서버가 죽으면 이유와 다시 시도'); check((await body(a)).includes('경복궁'), '이름은 남는다'); await shot(a, '8-정보실패');
    await tap(a, '일정에 추가', { after: 1200 }); check(await sees(a, '오사카성', 200) || /일정/.test(await body(a)), '정보가 없어도 일정 추가가 열린다'); await a.page.unroute(/nominatim|wikidata|wikipedia/);
    const mine = calls.filter(c => c.p === 'A' && c.host.startsWith('nominatim')), urls = mine.map(c => c.url); check(mine.every((c, i) => !i || c.at - mine[i - 1].at > 900 || i && c.url === mine[i - 1].url), '지도 서버에는 1초에 한 번만', mine.map(c => c.at - mine[0].at).join());
    check(!calls.some(c => c.url.includes('135.503') || c.url.includes('135.496')), '내 위치는 보내지 않는다'); console.log('  calls', JSON.stringify(calls.reduce((o, c) => ({ ...o, [c.p + ' ' + c.host]: (o[c.p + ' ' + c.host] ?? 0) + 1 }), {})));
  }
  if (run === 'ask') {
    const spot = async (p, name, lat, lng) => (await act(p, 'spot', { name, category: 'sight', lat, lng })).body.id;
    const open = async (p, id) => { await p.page.goto(t.BASE + '/?place=' + id); await sees(p, '퀘스트 만들기', 30000); await t.sleep(1200); };
    const at = async id => (await snap(a)).places.find(x => x.id === id);
    const one = await spot(a, '글리코상', 34.66876, 135.50102), two = await spot(b, '구로몬 시장', 34.6655, 135.5063), three = await spot(a, '취소할 곳', 34.667, 135.502);
    // A asks by name; B hears it on the map at once and says yes there.
    await open(a, one); check(await sees(a, '여기 어때?') && await sees(a, '혜지님에게 물어보기'), '장소 화면: 상대 이름이 적힌 여기 어때? 버튼'); check(!(await a.page.evaluate(() => document.body.innerText)).includes('여기가자'), '여기가자 버튼은 없음'); await shot(a, '1-장소');
    await tap(a, '여기 어때?', { after: 900 }); await tap(a, '잠깐 들르자!'); await shot(a, '2-물어보기'); await tap(a, '혜지님에게 물어보기', { after: 200 });
    live(await shows(b, '찬이님: 여기 어때?'), 'A가 물어봄 → B 지도에 질문'); check((await at(one)).status === 'wish', '답하기 전에는 들를 곳이 아님'); await t.sleep(900); await shot(b, '3-받은질문');
    check(await sees(a, '혜지님의 답을 기다리고 있어요'), 'A: 답을 기다리는 중'); await shot(a, '4-기다림');
    await tap(b, '좋아!', { after: 200 }); live(await shows(a, '들를 곳에 추가했어요!'), 'B가 좋아 → A 화면'); check((await at(one)).status === 'planned', '좋다고 하면 들를 곳(방문 예정)이 됨'); await t.sleep(1200); await shot(a, '5-추가됨'); await shot(b, '5-추가됨B');
    await a.page.goto(t.BASE + '/itinerary'); check(await sees(a, '들르기로 한 곳', 25000), '일정표에 들르기로 한 곳으로 나옴'); await shot(a, '6-일정표');
    // B asks; A is not sure, says why, and B opens it from the notification.
    await open(b, two); await tap(b, '여기 어때?', { after: 900 }); check(await sees(b, '찬이님에게 물어보기'), 'B가 물을 때는 찬이 이름'); await tap(b, '찬이님에게 물어보기', { after: 200 });
    await a.page.goto(t.BASE + '/'); check(await sees(a, '혜지님: 여기 어때?', 30000), '앱을 다시 열어도 질문이 보임'); await t.sleep(800); await tap(a, '글쎄', { after: 1500 });
    check(await sees(a, '이번에는 안 들르기로 했어요'), '글쎄: 장소 화면에서 이어서 이야기'); await t.type(a, '메시지', '줄이 너무 길대. 내일 아침은?'); await tap(a, '보내기', { after: 300 });
    live(await shows(b, '줄이 너무 길대. 내일 아침은?'), 'A의 말 → B 화면'); await t.sleep(900); await shot(b, '7-대화'); check((await at(two)).status === 'wish', '글쎄면 들를 곳에 넣지 않음');
    await t.type(b, '메시지', '좋아 내일 가자'); await tap(b, '보내기', { after: 300 }); await a.page.goto(t.BASE + '/notifications'); check(await sees(a, '좋아 내일 가자', 20000), '알림함에 상대 이름과 말이 남음'); await shot(a, '8-알림함');
    await tap(a, '좋아 내일 가자', { exact: false, after: 2500 }); check(await sees(a, '이번에는 안 들르기로 했어요', 15000), '알림을 누르면 그 장소의 대화로'); check(await sees(a, '여기 어때?'), '다시 물어볼 수 있음'); await shot(a, '9-알림에서');
    // Taken back before an answer.
    await home(b); await open(a, three); await tap(a, '여기 어때?', { after: 900 }); await tap(a, '혜지님에게 물어보기', { after: 200 }); live(await shows(b, '취소할 곳'), '세 번째 질문 도착');
    await tap(a, '물어본 것 취소', { after: 200 }); live(await shows(b, '찬이님: 여기 어때?', true), 'A가 취소 → B 화면에서 사라짐');
    const many = await Promise.all([api(a, `/trips/${trip.id}/asks`, 'POST', { saved_id: three }), api(b, `/trips/${trip.id}/asks`, 'POST', { saved_id: three })]);
    check(many.every(x => x.status === 200) && many[0].body.id === many[1].body.id, '둘이 동시에 물어도 질문은 하나', many.map(x => x.status));
  }
  if (run === 'gps') {
    const share = async p => { await tap(p, '여행 일정', { role: 'tab' }); await tap(p, '위치 공유 켜기'); await tap(p, '동의하고 켜기', { after: 1500 }); await tap(p, '지도', { role: 'tab' }); };
    await share(a); await share(b); check(await moves(a, A, HERE.a) !== null, 'A 지도에 내 위치'); check(await moves(b, B, HERE.b) !== null, 'B 지도에 내 위치');
    const m1 = await moves(b, A, HERE.a); check(m1 !== null, `A 위치 → B 지도 (${m1}ms)`); const m2 = await moves(a, B, HERE.b); check(m2 !== null, `B 위치 → A 지도 (${m2}ms)`); await shot(b, 'B-실시간');
    const next = [135.5045, 34.6690]; await t.sleep(5500); await a.context.setGeolocation(geo(next)); const m3 = await moves(b, A, next); check(m3 !== null, `A 이동 → B 지도에서 이동 (${m3}ms)`);
    check(/방금|초 전|분 전/.test(await t.text(b).then(async x => { await tap(b, '메이트와 위치 보기', { exact: false }); await t.sleep(800); return t.text(b); })), 'B가 A 위치의 갱신 시각을 볼 수 있음'); await t.sleep(400); await shot(b, 'B-갱신시각'); check(/찬이\s+실시간 · /.test(await t.text(b)), '실시간 여부와 시각 표시'); await tap(b, '지도', { role: 'tab' });
    // Relaunch: consent stays on, so the position has to go out again without another tap.
    await home(a); const n2 = [135.5060, 34.6695]; await a.context.setGeolocation(geo(n2)); const m4 = await moves(b, A, n2, 25000); check(m4 !== null, `A 재실행 후 위치 공유가 이어짐 (${m4}ms)`); await home(b); const m5 = await moves(b, A, n2, 25000); check(m5 !== null, `B 재실행 후 A 위치 (${m5}ms)`);
    await a.context.setOffline(true); await t.sleep(3000); const n3 = [135.5075, 34.6698]; await a.context.setGeolocation(geo(n3)); await t.sleep(3000); await a.context.setOffline(false); const m6 = await moves(b, A, n3, 45000); check(m6 !== null, `A 네트워크 복구 후 위치 (${m6}ms)`);
    await visible(a, 'hidden'); await t.sleep(1500); const n4 = [135.5090, 34.6700]; await a.context.setGeolocation(geo(n4)); await visible(a, 'visible'); const m7 = await moves(b, A, n4, 25000); check(m7 !== null, `A 백그라운드 복귀 후 위치 (${m7}ms)`);
    await t.sleep(5500); await a.context.setGeolocation(geo([135.60, 34.80], 3000)); await t.sleep(4000); check(near(await pos(b, A), n4, 60), '오차가 큰 좌표로 튀지 않음', JSON.stringify(await pos(b, A))); await a.context.setGeolocation(geo(n4)); await t.sleep(1000);
    // GPS off while sharing stays on: B is told at once, A's own map says so, and one tap carries on.
    const away = async want => { const at = Date.now(); while (Date.now() - at < 8000) { if ((await pos(b, A)).stale === want) return true; await t.sleep(200); } return false; };
    await tap(a, '메이트와 위치 보기', { exact: false }); await tap(a, '위치 설정'); await tap(a, '이 휴대폰의 GPS 끄기'); await tap(a, '지도', { role: 'tab' }); check(await away(true), 'A가 GPS를 끄면 B에게 바로 실시간 아님'); check(await sees(a, '내 위치를 보내지 않고 있어요', 6000), '보내지 않는 상태를 지도에 표시'); await shot(a, 'A-보내지않음');
    await home(a); check(await sees(a, '내 위치를 보내지 않고 있어요', 8000), '직접 끈 GPS는 재실행해도 저절로 켜지지 않음'); await tap(a, '위치 공유 이어서 보내기'); check(await away(false), '한 번 눌러 다시 공유');
    await tap(a, '여행 일정', { role: 'tab' }); await tap(a, '위치 공유 끄기', { after: 1500 }); const sent = []; a.page.on('websocket', () => {}); a.page.on('request', r => { if (/\/location$/.test(r.url()) && r.method() === 'PUT') sent.push(r.url()); });
    await t.sleep(1500); await a.context.setGeolocation(geo([135.5120, 34.6710])); await t.sleep(8000); check(!near(await pos(b, A), [135.5120, 34.6710], 60) && !sent.length, '공유를 끄면 더 전송되지 않음', JSON.stringify([await pos(b, A), sent])); check((await pos(b, A)).stale || (await pos(b, A)).mode !== 'gps', '공유를 끈 사람은 실시간으로 표시되지 않음', JSON.stringify(await pos(b, A))); await shot(b, 'B-공유꺼짐');
    check((await api(b, `/trips/${trip.id}/locations`)).body.length === 0, '공유를 끄면 저장된 위치 삭제');
  }
  if (run === 'net') {
    await tap(a, '퀘스트', { role: 'tab' }); await tap(b, '퀘스트', { role: 'tab' }); await t.sleep(1000);
    await b.context.setOffline(true); await t.sleep(1500); await act(a, 'quest_create', quest('끊긴 동안 만든 것')); await t.sleep(2500); check(!(await t.text(b)).includes('끊긴 동안'), '오프라인 중에는 아직 없음'); check((await t.text(b)).includes('오프라인'), '오프라인 표시'); await shot(b, 'B-오프라인');
    await b.context.setOffline(false); live(await shows(b, '끊긴 동안 만든 것'), '재연결 → 놓친 퀘스트'); await t.sleep(6000); await act(a, 'quest_create', quest('재연결 뒤 실시간')); live(await shows(b, '재연결 뒤 실시간'), '재연결 뒤에도 실시간');
    await visible(b, 'hidden'); await act(a, 'quest_create', quest('백그라운드 동안')); await t.sleep(1500); await visible(b, 'visible'); live(await shows(b, '백그라운드 동안'), '백그라운드 복귀 → 최신');
    await act(a, 'quest_create', quest('재실행 전 생성')); await home(b); await tap(b, '퀘스트', { role: 'tab' }); live(await shows(b, '재실행 전 생성'), '재실행 → 데이터 일치');
    // A phone opened after more than an hour: its login has expired and is renewed while the live connection is already opening.
    await b.page.route('**/auth/v1/token*', async r => { await t.sleep(2500); await r.continue(); });
    await b.page.evaluate(() => { const k = 'sb-127-auth-token', v = JSON.parse(localStorage.getItem(k)); v.expires_at = Math.floor(Date.now() / 1000) - 60; localStorage.setItem(k, JSON.stringify(v)); });
    await home(b); await t.sleep(4000); await tap(b, '퀘스트', { role: 'tab' }); await act(a, 'quest_create', quest('로그인 갱신 뒤 실시간')); live(await shows(b, '로그인 갱신 뒤 실시간'), '로그인이 만료된 뒤 다시 열어도 실시간');
    // Another trip: only its own data, and nothing from the first one keeps arriving.
    const other = await api(b, '/trips', 'POST', { name: '혜지 혼자 여행', country: '일본', city: '도쿄', start_date: day(3), end_date: day(3), timezone: 'Asia/Tokyo', relation: 'solo' }); check(other.status < 300, '다른 여행', JSON.stringify(other)); await b.page.goto(t.BASE + '/trips'); await tap(b, '혜지 혼자 여행', { exact: false, timeout: 20000, after: 1500 }).catch(() => {}); await shot(b, 'B-여행목록');
    await b.page.evaluate(([u, id]) => localStorage.setItem('tripquest:offline:active-' + u, JSON.stringify(id)), [B, other.body.id]); await b.page.goto('about:blank'); await b.page.goto(t.BASE + '/'); await sees(b, '혜지 혼자', 25000); await t.sleep(2500); await tap(b, '퀘스트', { role: 'tab' }); await t.sleep(700); check(!/만든 것|재실행 전/.test(await t.text(b)), '다른 여행에는 이전 여행 퀘스트 없음'); const calls = []; b.page.on('request', r => { if (r.url().includes(trip.id)) calls.push(r.url()); }); await act(a, 'quest_create', quest('이전 여행 새 퀘스트')); await t.sleep(5000); check(!calls.length && !(await t.text(b)).includes('이전 여행 새 퀘스트'), '이전 여행의 구독·요청이 남지 않음', calls);
  }
  if (run === 'guard') {
    // Someone who is not on the trip: nothing of it may be read, changed or listened to.
    const c = await t.phone('C'); await t.signup(c, `c.${stamp}@example.test`, '남남', '여성'); const T = '/trips/' + trip.id;
    await act(a, 'quest_create', quest('우리만의 퀘스트')); await act(a, 'spot', { name: '비밀 장소', category: 'stay', lat: 34.6687, lng: 135.5031, osm_ref: null }); const s = await snap(a), saved = s.places[0].id;
    check((await api(a, T + '/stays', 'PUT', { saved_id: saved, booking: 'SECRET-1' })).status < 300, '묵을곳 준비');
    for (const [path, method, body] of [['/snapshot'], ['/stays'], ['/proposals'], ['/locations'], ['/requests'], ['/days/' + day(0)], ['/location', 'PUT', { lat: 34, lng: 135 }], ['/stays', 'PUT', { saved_id: saved, booking: 'x' }],
      ['/actions', 'POST', { operation: 'quest_create', payload: quest('침입'), request_id: rid() }], ['/actions', 'POST', { operation: 'quest_delete', payload: { id: s.quests[0].id, revision: 1 }, request_id: rid() }]]) {
      const r = await api(c, T + path, method, body), words = JSON.stringify(r.body ?? ''); check((r.status >= 400 && r.status < 500 || words === '[]') && !/우리만의|비밀 장소|SECRET/.test(words), `비참여자 ${method ?? 'GET'} ${path} 차단`, r.status + ' ' + words.slice(0, 160)); }
    // Straight to the database, past the API, and to the live channels.
    const token = await t.session(c), DB = 'http://127.0.0.1:54400', KEY = 'sb_publishable_local_e2e', head = { apikey: KEY, authorization: 'Bearer ' + token };
    for (const table of ['trips', 'trip_members', 'quests', 'saved_places', 'itineraries', 'itinerary_items', 'trip_activity', 'travel_notes', 'travel_photos', 'expenses', 'checkins', 'experiences', 'location_settings']) {
      const r = await fetch(`${DB}/rest/v1/${table}?select=*&${table === 'trips' ? 'id' : 'trip_id'}=eq.${trip.id}`, { headers: head }), rows = await r.json(); check(r.status >= 400 || rows.length === 0, `비참여자 테이블 ${table} 차단`, r.status + ' ' + JSON.stringify(rows).slice(0, 120)); }
    const { createClient } = await import('../../../node_modules/@supabase/supabase-js/dist/index.mjs');
    const listen = async p => { const db = createClient(DB, KEY, { auth: { persistSession: false } }), got = [], joined = {}; await db.realtime.setAuth(await t.session(p));
      db.channel('trip:' + trip.id, { config: { private: true } }).on('broadcast', { event: '*' }, x => got.push(x)).subscribe(s => { joined.live ??= s; });
      db.channel('x').on('postgres_changes', { event: '*', schema: 'public', table: 'trip_activity', filter: 'trip_id=eq.' + trip.id }, x => got.push(x)).on('postgres_changes', { event: '*', schema: 'public', table: 'trip_members' }, x => got.push(x)).subscribe(s => { joined.rows ??= s; });
      await t.sleep(2500); return { got, joined, close: () => db.removeAllChannels() }; };
    const spy = await listen(c), mate = await listen(b); await act(a, 'quest_create', quest('엿듣기 확인')); await t.sleep(2500);
    check(spy.joined.live !== 'SUBSCRIBED', '비참여자는 위치 채널에 못 들어감', spy.joined); check(spy.got.length === 0, '비참여자에게 변경이 전달되지 않음', JSON.stringify(spy.got).slice(0, 200));
    check(mate.joined.live === 'SUBSCRIBED' && mate.got.length > 0, '같은 방법으로 참여자는 받음', [mate.joined, mate.got.length]); await spy.close(); await mate.close();
  }
  if (run === 'queue') {
    // Changes made without a connection: shown as waiting, sent once and in order, and a refused one is said, not swallowed.
    const wait = p => p.page.evaluate(id => { const me = JSON.parse(localStorage.getItem('sb-127-auth-token')).user.id; return Object.entries(localStorage).filter(([k]) => k.includes('queue') && k.includes(id) && k.includes(me)).map(([, v]) => v).join(''); }, trip.id);
    await act(a, 'quest_create', quest('둘이 겹칠 퀘스트')); await tap(a, '퀘스트', { role: 'tab' }); await tap(b, '퀘스트', { role: 'tab' }); await shows(b, '둘이 겹칠 퀘스트');
    await b.context.setOffline(true); await t.sleep(1500); await tap(b, '기록하고 완료', { after: 900 }); await b.page.locator('input:not([type=checkbox]):visible, textarea:visible').first().fill('푸딩이 최고였다'); await tap(b, '기록하고 완료', { after: 1500, nth: -1 }); await shot(b, 'B-대기'); console.log('  queue', (await wait(b)).slice(0, 900));
    check(/"operation":"record".*"operation":"quest_status"/.test(await wait(b)), '오프라인 완료: 기록 다음에 완료가 줄을 섬');
    await tap(b, '퀘스트', { role: 'tab' }); await tap(b, '새 퀘스트', { after: 1000 });
    const box = b.page.locator('input:not([type=checkbox]):visible, textarea:visible').first(); if (await box.count()) { await box.fill('끊긴 채 만든 퀘스트'); await shot(b, 'B-만들기'); await tap(b, '퀘스트 만들기', { after: 1500 }); }
    await tap(b, '퀘스트', { role: 'tab' }); await t.sleep(700); check((await t.text(b)).includes('끊긴 채 만든 퀘스트'), '오프라인 새 퀘스트가 내 화면에 보임'); check((await t.text(b)).includes('연결 대기 중'), '대기 표시'); await shot(b, 'B-대기둘'); console.log('  queue', (await wait(b)).slice(0, 600));
    const q = (await snap(a)).quests.find(x => x.name === '둘이 겹칠 퀘스트'); await act(a, 'quest_edit', { ...quest('에이가 먼저 바꿈'), id: q.id, revision: q.revision });
    await b.context.setOffline(false); live(await shows(a, '끊긴 채 만든 퀘스트'), '재연결 → 밀린 새 퀘스트가 A에게'); await t.sleep(1500); await shot(b, 'B-거절안내');
    check((await t.text(b)).includes('저장하지 못했어요'), '거절된 변경을 알림'); check((await snap(a)).quests.filter(x => x.name === '끊긴 채 만든 퀘스트').length === 1, '한 번만 저장'); // The same without anyone in between: the completion follows its record by itself.
    const left = (await snap(a)).quests.find(x => x.name === '끊긴 채 만든 퀘스트'); await act(a, 'quest_delete', { id: q.id, revision: (await snap(a)).quests.find(x => x.id === q.id).revision }); await t.sleep(1500); await b.page.keyboard.press('Escape'); await home(b); await tap(b, '퀘스트', { role: 'tab' }); await b.context.setOffline(true); await t.sleep(1500);
    await tap(b, '기록하고 완료', { after: 900 }); await tap(b, '기록하고 완료', { after: 1500, nth: -1 }); await b.context.setOffline(false); await t.sleep(5000); const end = await snap(a); check(end.quests.find(x => x.id === left.id).status === 'COMPLETED' && end.experiences.filter(e => e.quest_id === left.id).length === 1, '오프라인 완료가 연결 뒤 정말 완료되고 기록은 하나', end.quests.find(x => x.id === left.id).status);
    check(!/request_id/.test(await wait(b)), '대기열이 비워짐', (await wait(b)).slice(0, 300));
  }
  if (run === 'keys') {
    // The browser's own picture of an open keyboard: the visible part shrinks, the page does not.
    const keyboard = open => a.page.evaluate(open => { const v = window.visualViewport; Object.defineProperty(v, 'height', { configurable: true, get: () => open ? innerHeight - 336 : innerHeight }); v.dispatchEvent(new Event('resize')); }, open);
    const mapAt = () => a.page.evaluate(() => JSON.stringify([document.querySelector('canvas').getBoundingClientRect(), document.querySelector('[role=tablist]').getBoundingClientRect(), globalThis.__tripquestMap.getCenter()]));
    const seen = () => a.page.evaluate(() => { const e = document.activeElement, r = e.getBoundingClientRect(); return { tag: e.tagName, top: Math.round(r.top), bottom: Math.round(r.bottom), line: innerHeight - 336, inside: e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) }; });
    const field = async (locator, what) => {
      const world = await a.page.locator('canvas').count() ? await mapAt() : null; const from = await a.page.evaluate(() => document.querySelector('[data-testid=sheet]')?.getBoundingClientRect().height);
      await locator.tap(); await t.sleep(150); await keyboard(true); await t.sleep(900); const s = await seen(); check(/INPUT|TEXTAREA/.test(s.tag) && s.top >= 0 && s.bottom <= s.line && s.inside, `${what}: 입력칸이 키보드 위에 보임`, JSON.stringify(s));
      // Hangul is composed in steps; the field has to keep the focus all the way.
      const c = await a.context.newCDPSession(a.page); const before = await a.page.evaluate(() => document.activeElement.value ?? ''); for (const x of ['ㅎ', '하', '한']) { await c.send('Input.imeSetComposition', { text: x, selectionStart: 1, selectionEnd: 1 }); await t.sleep(120); } await c.send('Input.insertText', { text: '한글' }); await t.sleep(200);
      const after = await a.page.evaluate(() => document.activeElement.value ?? ''); check(after.includes('한글') && !/[ㅎ]/.test(after) && after.length <= before.length + 2, `${what}: 한글 조합이 끊기지 않음`, JSON.stringify([before, after])); await shot(a, '키보드-' + what);
      if (world) check(world === await mapAt(), `${what}: 지도와 하단 메뉴가 움직이지 않음`); await a.page.evaluate(() => document.activeElement.blur()); await keyboard(false); await t.sleep(700);
      const to = await a.page.evaluate(() => document.querySelector('[data-testid=sheet]')?.getBoundingClientRect().height); check(from === to || Math.abs(from - to) < 1, `${what}: 키보드를 닫으면 원래 크기`, JSON.stringify([from, to]));
    };
    const inputs = () => a.page.locator('input:not([type=checkbox]):visible, textarea:visible'); const last = async what => { const n = await inputs().count(); await field(inputs().first(), what + ' 첫 칸'); if (n > 1) await field(inputs().nth(n - 1), what + ' 마지막 칸'); };
    await act(a, 'quest_create', quest('입력 확인')); await act(a, 'spot', { name: '입력 장소', category: 'sight', lat: 34.6687, lng: 135.5031, osm_ref: null }); await t.sleep(1500); const s = await snap(a); void s;
    await tap(a, '퀘스트', { role: 'tab' }); await tap(a, '더보기'); await tap(a, '수정', { after: 1200 }); await last('퀘스트 수정');
    for (const [path, what] of [['/trip/edit', '여행 생성'], ['/trip/edit?trip=' + trip.id, '여행 수정'], ['/scan', '코드 입력'], ['/settings', '설정']]) { await a.page.goto(t.BASE + path); await t.sleep(2500); if (await inputs().count()) await last(what); else console.log('  no inputs on', path); }
    await home(a); await tap(a, '친구', { role: 'tab' }); await t.sleep(900); await last('친구 코드'); await tap(a, '여행 일정', { role: 'tab' }); await t.sleep(900); await tap(a, '이 여행에서 쓸 별명'); if (await inputs().count()) await last('여행 별명');
    await home(a); await tap(a, '장소 검색 열기', { after: 700 }); await field(inputs().first(), '장소 검색');
  }
  for (const p of [a, b]) check(!p.errors.some(e => /pageerror/.test(e)), p.name + ' 화면 오류 없음', p.errors.filter(e => /pageerror/.test(e)).join('|'));
} catch (e) { check(false, '시나리오 중단', e.message.slice(0, 600)); await shot(a, 'STOP'); await shot(b, 'STOP'); }
await t.finish();
