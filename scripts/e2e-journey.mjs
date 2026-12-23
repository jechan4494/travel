// End-to-end journey on Expo Web with an in-memory fake backend and a fake dev session.
// No real Supabase/FastAPI/Places request leaves the browser: those are answered here or aborted,
// so it needs no credentials and never touches production data.
//
//   npm run web                                   (or: npx expo start --web)
//   npm i --no-save playwright-core               (uses the installed Edge/Chrome, no browser download)
//   node scripts/e2e-journey.mjs http://localhost:8081 e2e-output 390x844 --flow
//
// Flags: --flow runs the 12-step scenario, --reduced emulates reduced motion, --probe lists overflowing boxes.
// Set E2E_CHANNEL=chrome to use Chrome instead of Edge.
import { chromium } from 'playwright-core';
import { randomUUID } from 'node:crypto';
import { readFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [base = 'http://localhost:8081', out = './out', size = '390x844', ...flags] = process.argv.slice(2);
const flow = flags.includes('--flow');
const [width, height] = size.split('x').map(Number);
mkdirSync(out, { recursive: true });
const ME = '11111111-1111-4111-8111-111111111111';
const YOU = '22222222-2222-4222-8222-222222222222';
const TRIP = '33333333-3333-4333-8333-333333333333';
const metres = (a, b, c, d) => { const R = 6371000, k = Math.PI / 180;
  return 2 * R * Math.asin(Math.sqrt(Math.sin((c - a) * k / 2) ** 2 + Math.cos(a * k) * Math.cos(c * k) * Math.sin((d - b) * k / 2) ** 2)); };
const now = () => new Date().toISOString();
const fixture = new URL('../assets/characters/boy.png', import.meta.url);
const png = readFileSync(fixture);

// ---- fake backend state ----
const trip = { id: TRIP, owner_id: ME, revision: 1, name: '우리의 오사카', country: '일본', city: '오사카',
  start_date: '2026-12-19', end_date: '2026-12-23', timezone: 'Asia/Tokyo' };
const S = {
  members: [{ user_id: ME, nickname: '하루', avatar: { body: '#5B8DEF', accent: '#FFC857', hat: 'none', model: 'boy' }, xp: 0 },
    { user_id: YOU, nickname: '봄', avatar: { body: '#FF766D', accent: '#58BCA9', hat: 'ribbon', model: 'girl' }, xp: 0 }],
  quests: [], xp: 0, badges: [], places: [], visits: [], experiences: [], comments: [], items: [], expenses: [], notes: [],
  photos: [], activity: [], radius: 150, budget: 0, schema: 3,
};
const seen = new Map();
let invite = null;
let joined = false;
let requested = false;
// Last shared locations (202612230001): 혜지 shared from Gumi three hours ago.
const spots = new Map([[YOU, { user_id: YOU, lat: 36.1195, lng: 128.3446, accuracy: 20,
  at: new Date(Date.now() - 3 * 3600_000).toISOString() }]]);
// With --invite she is not a member until she redeems the link.
const partner = flags.includes('--invite') ? S.members.pop() : null;
// ...and I have been somewhere (Osaka Castle), so "beside me" and "where she starts" differ.
if (partner) {
  S.places.push({ id: '44444444-4444-4444-8444-444444444444', label: null, favorite: false, google_id: null, name: '오사카성',
    category: 'sight', lat: 34.6873, lng: 135.5262, osm_ref: 'osm:W:2001', created_by: ME, created_at: new Date().toISOString() });
  S.visits.push({ id: randomUUID(), created_at: new Date().toISOString(), user_id: ME, saved_id: '44444444-4444-4444-8444-444444444444',
    memo: '', manual: false, simulated: false });
}
const log = [];
function act({ request_id, operation, payload: p }, user = ME) {
  if (seen.has(request_id)) return { ...seen.get(request_id), replayed: true };
  log.push(operation);
  let r = {};
  const q = S.quests.find(x => x.id === p.id);
  switch (operation) {
    case 'spot': {
      const id = randomUUID();
      S.places.push({ id, label: null, favorite: false, google_id: null, name: p.name, category: p.category, lat: p.lat, lng: p.lng,
        osm_ref: p.osm_ref ?? null, created_by: user });
      r = { id }; break;
    }
    case 'quest_create': {
      const id = randomUUID();
      S.quests.push({ id, name: p.name, description: p.description ?? '', reward: p.reward ?? 100, priority: p.priority ?? 3,
        status: 'NOT_STARTED', revision: 1, kind: p.kind ?? 'SUB', due: p.day ?? null, saved_id: p.saved_id ?? null,
        menu: p.menu ?? null, activity: p.activity ?? null, budget: p.budget ? +p.budget : null, budget_currency: p.budget_currency ?? null,
        category: p.category ?? 'free', position: S.quests.length + 1 });
      r = { id }; break;
    }
    case 'quest_status': {
      if (!q || q.revision !== p.revision) return { error: 409 };
      const was = q.status; q.status = p.status; q.revision++;
      // Same completion criteria as the database (202612210001_verified_arrival.sql).
      if (p.status === 'COMPLETED') {
        const at = S.places.find(x => x.id === q.saved_id && x.lat != null);
        if (at && !S.visits.some(v => v.saved_id === at.id && !v.manual && !v.simulated)) { q.status = was; q.revision--; return { error: 422 }; }
        const records = new Set(S.experiences.filter(e => e.quest_id === q.id).map(e => e.id));
        if (['photo', 'food'].includes(q.category) && !S.photos.some(f => records.has(f.experience_id))) { q.status = was; q.revision--; return { error: 422 }; }
      }
      if (p.status === 'COMPLETED' && was !== 'COMPLETED') { S.xp += q.reward; r = { delta: q.reward }; }
      if (was === 'COMPLETED' && p.status !== 'COMPLETED') { S.xp -= q.reward; r = { delta: -q.reward }; }
      break;
    }
    case 'visit': {
      // GPS-verified when the reported fix is within the radius of the place, as in the database.
      const at = S.places.find(x => x.id === p.saved_id);
      const near = !p.simulated && !!p.gps && at?.lat != null &&
        metres(p.gps.lat, p.gps.lng, at.lat, at.lng) <= S.radius + Math.min(p.gps.accuracy ?? 0, 50);
      const mine = S.visits.find(v => v.user_id === ME && v.saved_id === p.saved_id);
      if (!mine) {
        S.visits.push({ id: randomUUID(), created_at: now(), user_id: ME, saved_id: p.saved_id, memo: '', manual: !near, simulated: !!p.simulated });
        r = { verified: near };
        if (!p.simulated) { S.xp += 30; r.delta = 30; }
      } else if ((mine.simulated && !p.simulated) || (mine.manual && near)) {
        const paid = !mine.simulated;
        mine.simulated = mine.simulated && !!p.simulated; mine.manual = mine.manual && !near;
        r = { verified: !mine.manual && !mine.simulated };
        if (!paid && !p.simulated) { S.xp += 30; r.delta = 30; }
      } else return { error: 409 };
      break;
    }
    case 'record': {
      const id = randomUUID();
      S.experiences.push({ id, created_at: now(), user_id: ME, saved_id: p.saved_id ?? null, quest_id: p.quest_id ?? null, kind: p.kind,
        together: !!p.together, title: p.title ?? null, body: p.body ?? null, rating: p.rating ?? null,
        amount: p.amount ? +p.amount : null, currency: p.currency ?? null, visited_at: p.visited_at ?? now(),
        activity: p.activity ?? null, revisit: p.revisit ?? null });
      r = { id, delta: 20 }; S.xp += 20; break;
    }
    case 'place': {
      const pl = S.places.find(x => x.id === p.id);
      if (pl) Object.assign(pl, { label: p.label || null, favorite: !!p.favorite, ...(p.category ? { category: p.category } : {}) });
      break;
    }
    case 'invite': invite = randomUUID().replace(/-/g, '').slice(0, 20); r = { code: invite }; break;
    case 'record_edit': Object.assign(S.experiences.find(e => e.id === p.id), p); break;
    case 'photo': S.photos.push({ id: randomUUID(), created_at: now(), user_id: ME, path: p.path, cover: !!p.cover,
      saved_id: p.saved_id ?? null, experience_id: p.experience_id ?? null }); break;
    case 'comment': S.comments.push({ id: randomUUID(), created_at: now(), user_id: ME, experience_id: p.experience_id, body: p.body }); break;
    case 'quest_reorder': {
      const ids = S.quests.map(x => x.id);
      if (JSON.stringify(ids) !== JSON.stringify(p.before)) return { error: 409 };
      S.quests.sort((a, b) => p.ids.indexOf(a.id) - p.ids.indexOf(b.id)).forEach((x, i) => { x.position = i + 1; });
      break;
    }
    default: break;
  }
  seen.set(request_id, r);
  return r;
}

// ---- Photon fixtures (Dotonbori) ----
const feature = (name, lng, lat, key, value, id) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [lng, lat] },
  properties: { name, osm_type: 'N', osm_id: id, osm_key: key, osm_value: value, street: '道頓堀', city: '大阪市', district: '中央区' } });
const photon = { type: 'FeatureCollection', features: [
  feature('글리코 사인', 135.50102, 34.66876, 'tourism', 'attraction', 1001),
  feature('도톤보리', 135.50133, 34.66871, 'place', 'neighbourhood', 1002),
  feature('도톤보리 쿠쿠루 타코야키', 135.50211, 34.66867, 'amenity', 'fast_food', 1003)] };

const sessionFor = id => {
  const b = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const jwt = b({ alg: 'HS256', typ: 'JWT' }) + '.' + b({ sub: id, exp: 4102444800, role: 'authenticated', aud: 'authenticated' }) + '.e2e';
  return { access_token: jwt, token_type: 'bearer', expires_in: 3600 * 24 * 365, expires_at: 4102444800, refresh_token: 'e2e',
    user: { id, aud: 'authenticated', role: 'authenticated', email: id.slice(0, 4) + '@example.test', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' } };
};
const session = sessionFor(ME);
const userOf = req => {
  const token = (req.headers().authorization ?? '').split(' ')[1] ?? '';
  try { return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).sub; } catch { return null; }
};

const browser = await chromium.launch({ channel: process.env.E2E_CHANNEL ?? 'msedge', headless: true });
const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: width < 800,
  isMobile: false, geolocation: { latitude: 34.6655, longitude: 135.5005 }, permissions: ['geolocation'], locale: 'ko-KR',
  timezoneId: 'Asia/Tokyo', reducedMotion: flags.includes('--reduced') ? 'reduce' : 'no-preference' });
await context.addInitScript(s => {
  const get = Storage.prototype.getItem;
  Storage.prototype.getItem = function (key) {
    if (/^sb-.*-auth-token$/.test(key)) return s;
    return get.call(this, key);
  };
}, JSON.stringify(session));

const blocked = new Set();
const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body),
  headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
const handler = async route => {
  const req = route.request();
  const url = new URL(req.url());
  if (req.method() === 'OPTIONS' && !/localhost/.test(url.host)) return json(route, {});
  if (url.host.startsWith('localhost') || /openfreemap\.org$/.test(url.host)) return route.continue();
  if (url.host === 'photon.komoot.io' && url.searchParams.get('q') === '오사카성') return json(route, { features: [] });
  if (url.host === 'photon.komoot.io') return json(route, url.pathname.includes('reverse') ? { features: [photon.features[0]] } : photon);
  if (url.host === 'api.mymemory.translated.net') return json(route, { responseData: { translatedText: '' } });
  if (url.host === 'routing.openstreetmap.de') return json(route, { code: 'NoRoute' }, 400);
  if (url.host === 'nominatim.openstreetmap.org') {
    // Korean place names: "오사카성" is found although the map data calls it 大阪城.
    if (url.pathname === '/search') return json(route, url.searchParams.get('q') === '오사카성' ? [{ lat: '34.6873', lon: '135.5262',
      name: '오사카성', osm_type: 'way', osm_id: 2001, category: 'historic', type: 'castle',
      namedetails: { name: '大阪城', 'name:ko': '오사카성' }, address: { city: '大阪市', country: '일본' } }] : []);
    const ids = url.searchParams.get('osm_ids') ?? '';
    if (ids === 'N1001') return json(route, [{ osm_type: 'node', category: 'tourism', type: 'attraction', lat: '34.66876', lon: '135.50102',
      extratags: { wikidata: 'Q90000001' }, namedetails: { name: 'グリコサイン', 'name:ko': '글리코 사인' } }]);
    if (ids === 'N1003') return json(route, [{ osm_type: 'node', category: 'amenity', type: 'fast_food', lat: '34.66867', lon: '135.50211',
      extratags: { cuisine: 'takoyaki', opening_hours: 'Mo-Su 11:00-22:00', website: 'https://example.test' },
      namedetails: { name: '도톤보리 쿠쿠루 타코야키' } }]);
    return json(route, []);
  }
  if (url.host === 'www.wikidata.org') return json(route, { entities: { Q90000001: {
    sitelinks: { jawiki: { title: 'グリコサイン' } }, descriptions: { ko: { value: '오사카 도톤보리의 대형 광고판' } } } } });
  if (url.host.endsWith('.wikipedia.org')) return json(route, { type: 'standard', title: 'グリコサイン',
    extract: '도톤보리 강변에 있는 제과 회사의 대형 네온 광고판으로, 두 팔을 들고 달리는 선수 그림이 오사카의 상징처럼 알려져 있다.',
    content_urls: { mobile: { page: 'https://ja.m.wikipedia.org/wiki/x' } },
    thumbnail: { source: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e2e/glico.png' } });
  if (url.host === 'upload.wikimedia.org') return route.fulfill({ status: 200, contentType: 'image/png', body: png });
  const path = url.pathname;
  if (/\/auth\/v1\//.test(path)) return json(route, session.user);
  if (/\/storage\/v1\/object\/sign\//.test(path)) {
    if (req.method() === 'POST') return json(route, { signedURL: path.replace(/^.*\/storage\/v1/, '') + '?token=e2e' });
    return route.fulfill({ status: 200, contentType: 'image/png', body: png, headers: { 'access-control-allow-origin': '*' } });
  }
  if (/\/storage\/v1\/object\//.test(path)) return json(route, { Key: path, Id: randomUUID() });
  // Joining is a request the owner approves (202612220001_join_requests.sql).
  if (/\/v1\/join$/.test(path) && !/\/rest\/v1/.test(path)) {
    if (req.method() === 'GET') return json(route, userOf(req) === YOU && requested ? [{ trip_id: TRIP, name: trip.name, created_at: now() }] : []);
    const { code } = req.postDataJSON();
    if (!invite || code !== invite) return json(route, { message: 'invalid invite' }, 403);
    // Already a member (the inviter opening their own link): nothing changes and the code survives.
    if (userOf(req) === ME || joined) return json(route, { message: 'already a member' }, 409);
    requested = true;
    return json(route, { trip_id: TRIP, name: trip.name, pending: true });
  }
  if (/\/v1\/trips\/[^/]+\/requests$/.test(path)) {
    if (userOf(req) !== ME) return json(route, { message: 'owner only' }, 403);
    return json(route, requested ? [{ user_id: YOU, email: 'bom@example.test', name: null, created_at: now() }] : []);
  }
  if (/\/v1\/trips\/[^/]+\/requests\/[^/]+$/.test(path)) {
    if (userOf(req) !== ME || !requested) return json(route, { message: 'no such request' }, 409);
    requested = false;
    if (req.postDataJSON().accept) {
      invite = null; joined = true;
      if (partner) S.members.push(partner);
      S.activity.unshift({ id: randomUUID(), user_id: YOU, action: 'join', created_at: now() });
    }
    return json(route, { accepted: !!req.postDataJSON().accept });
  }
  if (/^(.*)\/v1\/trips$/.test(path) && !/\/rest\/v1/.test(path)) return json(route, userOf(req) === YOU && !joined ? [] : [trip]);
  if (path.endsWith('/v1/trips/' + TRIP) && req.method() === 'PUT') {
    Object.assign(trip, req.postDataJSON(), { revision: trip.revision + 1 });
    return json(route, trip);
  }
  if (/\/v1\/trips\/[^/]+\/locations$/.test(path)) return json(route, [...spots.values()].filter(s => s.user_id !== userOf(req)));
  if (/\/v1\/trips\/[^/]+\/location$/.test(path)) {
    if (req.method() === 'DELETE') spots.delete(userOf(req));
    else spots.set(userOf(req), { user_id: userOf(req), ...req.postDataJSON(), at: new Date().toISOString() });
    return json(route, { ok: true });
  }
  if (/\/v1\/trips\/[^/]+\/snapshot$/.test(path)) return json(route, S);
  if (/\/v1\/trips\/[^/]+\/actions$/.test(path)) {
    const r = act(req.postDataJSON(), userOf(req));
    return r.error ? json(route, { message: 'conflict' }, r.error) : json(route, r);
  }
  blocked.add(path.slice(0, 40));
  return route.abort();
};
await context.route('**/*', handler);

const page = await context.newPage();
const errors = [];
page.on('pageerror', e => errors.push('pageerror ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, flags.includes('--verbose') ? 1500 : 160)); });
const shot = async name => { await page.waitForTimeout(500); await page.screenshot({ path: join(out, `${size}-${name}.png`) }); console.log('  shot', name); };
const btn = (name, exact = true) => page.getByRole('button', { name, exact });
const step = async (name, fn) => {
  try { await fn(); console.log('PASS', name); }
  catch (e) { console.log('FAIL', name, '-', e.message.split('\n')[0]); await shot('fail-' + name.replace(/\W+/g, '_')); throw e; }
};

/** Layout checks: anything clipped off-screen horizontally, and tappable things under 44px (iOS HIG). */
async function audit(label) {
  const r = await page.evaluate(() => {
    const W = innerWidth;
    const over = [], small = [];
    for (const el of document.querySelectorAll('[role=button],[role=tab],input,textarea')) {
      const b = el.getBoundingClientRect();
      if (!b.width || !b.height || getComputedStyle(el).visibility === 'hidden') continue;
      const name = (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 24);
      if (b.right > W + 1 || b.left < -1) over.push(name);
      if (Math.min(b.width, b.height) < 30) small.push(`${name}(${Math.round(b.width)}x${Math.round(b.height)})`);
    }
    return { over, small, scroll: document.documentElement.scrollWidth > W + 1 };
  });
  console.log(`  audit ${label}: offscreen=${JSON.stringify(r.over)} under30px=${JSON.stringify(r.small.slice(0, 8))} hscroll=${r.scroll}`);
}

await page.goto(base, { waitUntil: 'load', timeout: 120000 });
await step('1 map opens with the Osaka trip', async () => {
  await page.getByRole('button', { name: /여행 우리의 오사카/ }).waitFor({ timeout: 60000 });
  await page.getByRole('tab', { name: '지도' }).waitFor();
});
await page.waitForTimeout(3500);
await shot('01-home');
await audit('home');
if (flags.includes('--probe')) {
  console.log(await page.evaluate(() => {
    const W = innerWidth; const out = [];
    for (const el of document.querySelectorAll('body *')) {
      const b = el.getBoundingClientRect();
      if (b.right > W + 1 && b.width > 0) {
        const p = el.parentElement?.getBoundingClientRect();
        if (!p || p.right <= W + 1) out.push(`${el.tagName} ${el.getAttribute('aria-label') ?? ''} ${el.className.toString().slice(0, 60)} L${Math.round(b.left)} R${Math.round(b.right)} W${Math.round(b.width)}`);
      }
    }
    return out.slice(0, 12).join('\n');
  }));
}

if (flow) {
  await step('2a a Korean name finds a place the map knows as 大阪城', async () => {
    const box = page.getByLabel('장소 검색');
    await box.click();
    await box.fill('오사카성');
    await box.press('Enter');
    await btn('오사카성').first().waitFor({ timeout: 15000 });
  });
  await shot('02a-korean-search');
  await step('2 search 도톤보리', async () => {
    const box = page.getByLabel('장소 검색');
    await box.click();
    await box.fill('도톤보리');
    await box.press('Enter');
    await btn('글리코 사인').waitFor({ timeout: 15000 });
  });
  await shot('02-search');
  await step('3 select the Glico sign', async () => {
    await btn('글리코 사인').click();
    await page.getByText('관광', { exact: false }).first().waitFor();
    await page.getByText('오사카 도톤보리의 대형 광고판').waitFor({ timeout: 15000 });
    await btn('퀘스트 등록: 앞에서 함께 사진 찍기').waitFor();
  });
  await shot('03-place');
  await audit('place');
  await step('4 create the photo quest', async () => {
    await btn('직접 퀘스트 쓰기').click();
    await page.getByRole('radio', { name: '사진 찍기' }).click();
    await page.getByRole('textbox', { name: '퀘스트 이름', exact: true }).fill('글리코상 앞에서 커플 사진 찍기');
    await shot('04-quest-editor');
    await audit('editor');
    await btn('퀘스트 만들기').click();
    await page.getByText('글리코상 앞에서 커플 사진 찍기').first().waitFor({ timeout: 15000 });
    if (!log.includes('spot') || !log.includes('quest_create')) throw Error('spot/quest_create not sent: ' + log);
    if (S.quests[0].category !== 'photo') throw Error('category not saved');
  });
  await shot('05-place-with-quest');
  await step('4b the same quest at the same place cannot be made twice', async () => {
    await btn('퀘스트 추가').click();
    await page.getByRole('radio', { name: '사진 찍기' }).click();
    await page.getByRole('textbox', { name: '퀘스트 이름', exact: true }).fill('글리코상 앞에서  커플사진 찍기!');
    await page.getByText('이미 같은 퀘스트가 있어요').waitFor({ timeout: 10000 });
    if (await btn('퀘스트 만들기').last().isEnabled()) throw Error('duplicate can still be created');
    await shot('05b-duplicate');
    await btn('취소').click();
    if (S.quests.length !== 1) throw Error('quests: ' + S.quests.length);
  });
  await step('5 set as destination', async () => {
    await btn('목적지로').first().click();
    await page.getByText(/까지|목적지/).first().waitFor({ timeout: 15000 });
    if (S.quests[0].status !== 'IN_PROGRESS') throw Error('quest not IN_PROGRESS: ' + S.quests[0].status);
  });
  await page.waitForTimeout(1200);
  await shot('06-destination');
  await audit('destination');
  await step('6 character preview walks to the place', async () => {
    await btn('미리보기').first().click();
    await page.waitForTimeout(900);
    await shot('07-preview-walking');
    await btn('실제로 왔어요').waitFor({ timeout: 60000 });
  });
  await shot('08-arrived');
  await step('7 arrival without location is only a stamp', async () => {
    await btn('실제로 왔어요').click();
    await page.waitForTimeout(1500);
    if (!S.visits.length || S.visits[0].simulated || !S.visits[0].manual) throw Error('visit should be a manual stamp: ' + JSON.stringify(S.visits));
    await btn('도착 확인').first().waitFor({ timeout: 10000 });
    if (S.quests[0].status === 'COMPLETED') throw Error('completed without arrival');
  });
  await shot('09-arrival-reward');
  await step('7b real GPS at the place verifies the arrival', async () => {
    await context.setGeolocation({ latitude: 34.66880, longitude: 135.50105, accuracy: 10 });
    await page.getByRole('tab', { name: '지도' }).click();
    await page.waitForTimeout(800);
    await btn('현재 위치 켜기 (실제 여행 모드)').click();
    await btn('현재 위치 끄기').waitFor({ timeout: 10000 });
    await page.waitForTimeout(1200);
    await btn('도착 확인').first().click();
    for (let i = 0; i < 20 && S.visits[0].manual; i++) await page.waitForTimeout(250);
    if (S.visits[0].manual) throw Error('arrival not verified');
    if (S.visits.length !== 1 || S.xp !== 30) throw Error('upgrade duplicated the visit or XP: ' + S.visits.length + ' ' + S.xp);
  });
  await step('8 photo quest asks for a photo before completing', async () => {
    const done = btn('사진 완료');
    await done.first().waitFor({ timeout: 10000 });
    await done.first().click();
    await page.getByLabel('한 줄 감상').waitFor({ timeout: 15000 });
    await btn('사진 올리고 퀘스트 완료').waitFor({ timeout: 5000 });
    if (S.quests[0].status === 'COMPLETED') throw Error('completed before the photo');
  });
  await shot('10-proof-form');
  await step('9 write record with photo completes the quest', async () => {
    await btn('5점').click();
    await page.getByLabel('한 줄 감상').fill('밤에 보니까 더 반짝였다. 다음엔 낮에도 오자!');
    await page.getByLabel('무엇을 했나요').fill('글리코상 포즈 따라하기');
    await btn('또 올래요').click();
    await audit('record');
    await shot('11-record-form');
    const chooser = page.waitForEvent('filechooser', { timeout: 15000 });
    await btn('사진 올리고 퀘스트 완료').click();
    await (await chooser).setFiles(fileURLToPath(fixture));
    for (let i = 0; i < 40 && S.quests[0].status !== 'COMPLETED'; i++) await page.waitForTimeout(250);
    if (!S.experiences.length) throw Error('record not saved');
    if (!S.photos.length) throw Error('photo not saved');
    if (S.quests[0].status !== 'COMPLETED') throw Error('quest not completed after the photo');
    if (S.experiences.length !== 1) throw Error('completion wrote a second record');
    const e = S.experiences[0];
    if (e.rating !== 5 || e.revisit !== true || !e.activity) throw Error('record fields lost ' + JSON.stringify(e));
    await btn('현재 위치 끄기').click().catch(() => {});
  });
  await page.waitForTimeout(1500);
  await shot('12-record-saved');
  await step('10 memories tab shows it', async () => {
    await page.getByRole('tab', { name: '여행 일정' }).click();
    await btn('추억').click();
    await page.getByText('밤에 보니까 더 반짝였다', { exact: false }).first().waitFor({ timeout: 10000 });
  });
  await page.waitForTimeout(1200);
  await shot('13-memories');
  await audit('memories');
  await step('11 reload keeps everything', async () => {
    await page.reload({ waitUntil: 'load' });
    await page.getByRole('tab', { name: '여행 일정' }).waitFor({ timeout: 60000 });
    await page.getByRole('tab', { name: '여행 일정' }).click();
    await btn('추억').click();
    await page.getByText('밤에 보니까 더 반짝였다', { exact: false }).first().waitFor({ timeout: 15000 });
  });
  await shot('14-after-reload');
  await step('12 quests tab and us tab', async () => {
    await page.getByRole('tab', { name: '퀘스트' }).click();
    await page.getByText('1/1 완료').waitFor({ timeout: 8000 });
    await shot('15-quests');
    await page.getByRole('tab', { name: '여행 일정' }).click();
    await page.getByText('도전 과제', { exact: false }).first().waitFor({ timeout: 8000 });
  });
  await shot('16-us');
  await audit('us');
  await step('13 trip list marks the trip on the map', async () => {
    await page.getByRole('tab', { name: '지도' }).click();
    await page.getByRole('button', { name: /여행 우리의 오사카/ }).click();
    await page.getByText('✓ 지금 보고 있는 여행').waitFor({ timeout: 15000 });
  });
  await shot('17-trips');
  await page.getByRole('button', { name: /지도로 돌아가기/ }).click();
  await step('14 rename the trip while it is under way', async () => {
    await page.getByRole('tab', { name: '여행 일정' }).click();
    await btn('여행 정보 수정').click();
    const name = page.getByRole('textbox', { name: '여행 이름', exact: true });
    await name.waitFor({ timeout: 15000 });
    if (await name.inputValue() !== '우리의 오사카') throw Error('current name not filled in');
    await btn('함께 가는 오사카').click();
    await btn('저장').click();
    await page.getByRole('button', { name: /여행 함께 가는 오사카/ }).waitFor({ timeout: 15000 });
    if (trip.name !== '함께 가는 오사카') throw Error('name not saved: ' + trip.name);
  });
  await shot('18-renamed');
  console.log('xp', S.xp, 'operations', log.join(','));
}

const partnerPair = () => page.evaluate(() => {
  const actors = globalThis.__tripquest.stage.frame().actors;
  const me = actors.find(a => a.me), you = actors.find(a => !a.me);
  const m = (p, q) => Math.hypot((p[0] - q[0]) * 111320 * Math.cos(p[1] * Math.PI / 180), (p[1] - q[1]) * 111320);
  return { mode: you.mode, stale: !!you.stale, apart: Math.round(m(me.point, you.point)) };
});
if (flags.includes('--places-gps')) {
  const trail = () => page.evaluate(() => {
    const src = globalThis.__tripquestMap?.getSource('trail');
    const data = src?.serialize?.().data ?? src?._data;
    return data?.geometry?.coordinates?.length ?? data?.features?.[0]?.geometry?.coordinates?.length ?? 0;
  });
  await step('P1 save a food shop from search', async () => {
    const box = page.getByLabel('장소 검색');
    await box.click(); await box.fill('타코야키'); await box.press('Enter');
    await btn('도톤보리 쿠쿠루 타코야키').click();
    await page.getByText('월-일 11:00-22:00').waitFor({ timeout: 15000 });
    await page.getByText('간편식 · 타코야키').waitFor();
    await btn('여행에 추가').click();
    await btn('가고 싶은 곳에 추가').waitFor({ timeout: 15000 });
    const shop = S.places.find(x => x.name === '도톤보리 쿠쿠루 타코야키');
    if (!shop || shop.category !== 'food' || !shop.osm_ref) throw Error('shop not saved as food: ' + JSON.stringify(shop));
    await btn('가고 싶은 곳에 추가').click();
    await btn('가고 싶은 곳에서 빼기').waitFor({ timeout: 10000 });
    if (!S.places.find(x => x.id === shop.id).favorite) throw Error('favorite not saved');
  });
  await shot('P1-shop-saved');
  await step('P2 quest at the shop', async () => {
    await btn('퀘스트 등록: 타코야키 먹고 별점 남기기').click();
    await page.getByText('타코야키 먹고 별점 남기기').first().waitFor({ timeout: 15000 });
    const q = S.quests.at(-1);
    if (q?.name !== '타코야키 먹고 별점 남기기' || q.category !== 'food') throw Error('quick quest wrong: ' + JSON.stringify(q));
    await btn('퀘스트 등록: 타코야키 먹고 별점 남기기').waitFor({ state: 'detached', timeout: 5000 });
  });
  await step('P3 long-press (right-click) creates a custom place', async () => {
    await page.getByRole('tab', { name: '지도' }).click();
    await page.waitForTimeout(800);
    await page.mouse.click(width / 2, height * 0.3, { button: 'right' });
    const name = page.getByLabel('장소 이름');
    await name.waitFor({ timeout: 10000 });
    await name.fill('숙소 앞 골목');
    await btn('여행에 추가').click();
    await btn('가고 싶은 곳에 추가').waitFor({ timeout: 15000 });
    const own = S.places.find(x => x.name === '숙소 앞 골목');
    if (!own || own.osm_ref) throw Error('custom place missing');
  });
  await shot('P3-custom-place');
  await step('P4 real GPS: walk toward the shop and get the arrival prompt', async () => {
    await page.getByRole('tab', { name: '지도' }).click();
    await context.setGeolocation({ latitude: 34.6655, longitude: 135.4990, accuracy: 12 });
    await btn('현재 위치 켜기 (실제 여행 모드)').click();
    await btn('현재 위치 끄기').waitFor({ timeout: 10000 });
    await page.waitForTimeout(1500);
    const from = [34.6655, 135.4990], to = [34.66867, 135.50211];
    for (let i = 1; i <= 8; i++) {
      const t = i / 8;
      await context.setGeolocation({ latitude: from[0] + (to[0] - from[0]) * t, longitude: from[1] + (to[1] - from[1]) * t, accuracy: 12 });
      await page.waitForTimeout(700);
      if (i === 5) await shot('P4-gps-walking');
    }
    await page.getByText('근처에 왔어요', { exact: false }).first().waitFor({ timeout: 10000 });
    const n = await trail();
    console.log('  trail points', n);
    if (n < 3) throw Error('GPS trail not drawn: ' + n);
    // The partner shares no location and we did not say we are together: she is not drawn beside me,
    // she stays faded where she last was.
    await page.waitForTimeout(3000);
    const pair = await partnerPair();
    console.log('  partner', JSON.stringify(pair));
    if (pair.mode === 'follow' || !pair.stale || pair.apart < 30) throw Error('partner drawn beside me: ' + JSON.stringify(pair));
  });
  await shot('P4-near-arrival');
  await step('P5 record arrival from the real GPS prompt', async () => {
    const before = S.visits.length;
    await btn('도착').first().click();
    for (let i = 0; i < 20 && S.visits.length === before; i++) await page.waitForTimeout(250);
    const v = S.visits.at(-1);
    if (S.visits.length === before || v.simulated) throw Error('real visit not recorded');
  });
  await shot('P5-arrived');
  await step('P5b "같이 있어요" makes her walk beside me; "따로 있어요" asks for location sharing', async () => {
    const asked = [];
    const onDialog = d => { asked.push(d.message()); void d.accept(); };
    page.on('dialog', onDialog);
    await page.getByRole('tab', { name: '여행 일정' }).click();
    await page.getByText('지금 우리는').first().waitFor({ timeout: 10000 });
    await btn('같이 있어요').first().click();
    await context.setGeolocation({ latitude: 34.66868, longitude: 135.50215, accuracy: 12 });
    await page.waitForTimeout(3500);
    const near = await partnerPair();
    if (near.mode !== 'follow' || near.stale || near.apart > 15) throw Error('partner did not walk with me: ' + JSON.stringify(near));
    await btn('따로 있어요').first().click();
    for (let i = 0; i < 20 && !asked.length; i++) await page.waitForTimeout(250);
    page.off('dialog', onDialog);
    if (!asked.some(m => m.includes('이 여행에서 내 위치를 공유할까요?'))) throw Error('no sharing consent: ' + JSON.stringify(asked));
    await btn('위치 공유 끄기').waitFor({ timeout: 5000 });
    // She is drawn at her last shared location (Gumi, three hours old: faded), and the map goes there.
    await page.getByText('위치(3시간 전)로 지도를 옮겼어요', { exact: false }).first().waitFor({ timeout: 15000 });
    const apart = await partnerPair();
    console.log('  partner apart', JSON.stringify(apart));
    if (apart.mode === 'follow' || !apart.stale || apart.apart < 300000) throw Error('partner not at her location: ' + JSON.stringify(apart));
    await page.waitForTimeout(1500);
    await shot('P5b-apart');
    // My own location was stored for her (sharing is on), and stopping sharing deletes it.
    for (let i = 0; i < 20 && !spots.has(ME); i++) await page.waitForTimeout(250);
    if (!spots.has(ME)) throw Error('my location not stored while sharing');
    await page.getByRole('tab', { name: '여행 일정' }).click();
    await btn('위치 공유 끄기').click();
    for (let i = 0; i < 20 && spots.has(ME); i++) await page.waitForTimeout(250);
    if (spots.has(ME)) throw Error('my location kept after stopping');
    await page.getByRole('tab', { name: '지도' }).click();
  });
  await step('P6 GPS off stops tracking', async () => {
    await btn('현재 위치 끄기').click();
    await btn('현재 위치 켜기 (실제 여행 모드)').waitFor({ timeout: 5000 });
  });
  await step('P7 permission denied explains and keeps manual arrival', async () => {
    await context.clearPermissions();
    await page.reload({ waitUntil: 'load' });
    await page.getByRole('tab', { name: '지도' }).waitFor({ timeout: 60000 });
    await page.waitForTimeout(2000);
    await btn('현재 위치 켜기 (실제 여행 모드)').click();
    await page.getByText('위치 권한이 꺼져 있어요', { exact: false }).first().waitFor({ timeout: 15000 });
  });
  await shot('P7-denied');
  console.log('xp', S.xp, 'operations', log.join(','));
}

if (flags.includes('--invite')) {
  const dialogs = [];
  page.on('dialog', d => { dialogs.push(d.message()); void d.accept(); });
  await context.grantPermissions(['geolocation', 'clipboard-read', 'clipboard-write']);
  let link = '';
  await step('I1 I make an invite link', async () => {
    await page.getByRole('tab', { name: '여행 일정' }).click();
    await btn('초대 링크 만들기').click();
    const text = page.getByText('/join?code=', { exact: false }).first();
    await text.waitFor({ timeout: 15000 });
    link = (await text.textContent()).trim();
    if (!invite || !link.endsWith(invite)) throw Error('link does not carry the code: ' + link);
    console.log('  share fallback dialogs', JSON.stringify(dialogs));
  });
  await shot('I1-invite-link');
  await step('I1b opening my own link says I am already in, and keeps the link alive', async () => {
    await page.goto(link.replace(/^https?:\/\/[^/]+/, base), { waitUntil: 'load', timeout: 120000 });
    for (let i = 0; i < 60 && !dialogs.some(m => m.includes('이미 이 여행에 참여 중이에요')); i++) await page.waitForTimeout(250);
    if (!dialogs.some(m => m.includes('이미 이 여행에 참여 중이에요'))) throw Error('no already-member message: ' + JSON.stringify(dialogs));
    if (!invite) throw Error('invite was consumed');
  });
  // Girlfriend: her own phone, logged out at first.
  const her = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: width < 800, locale: 'ko-KR',
    timezoneId: 'Asia/Tokyo' });
  await her.addInitScript(s => {
    const get = Storage.prototype.getItem;
    Storage.prototype.getItem = function (key) {
      if (/^sb-.*-auth-token$/.test(key)) return get.call(this, 'e2e-mode') === 'in' ? s : null;
      return get.call(this, key);
    };
  }, JSON.stringify(sessionFor(YOU)));
  await her.route('**/*', handler);
  const gf = await her.newPage();
  const herDialogs = [];
  gf.on('dialog', d => { herDialogs.push(d.message()); void d.accept(); });
  await step('I2 she opens the link logged out and is told what to do', async () => {
    await gf.goto(link.replace(/^https?:\/\/[^/]+/, base), { waitUntil: 'load', timeout: 120000 });
    await gf.getByText('여행에 초대받았어요').first().waitFor({ timeout: 60000 });
    await gf.getByLabel('이메일').waitFor({ timeout: 10000 });
    if (!gf.url().replace(/\/$/, '').endsWith(new URL(base).host) && new URL(gf.url()).pathname !== '/') throw Error('not redirected: ' + gf.url());
  });
  await gf.waitForTimeout(800);
  await gf.screenshot({ path: join(out, `${size}-I2-invited.png`) });
  await step('I3 she logs in: a join request goes out, the trip stays closed', async () => {
    await gf.evaluate(() => localStorage.setItem('e2e-mode', 'in'));
    await gf.reload({ waitUntil: 'load' });
    for (let i = 0; i < 80 && !herDialogs.some(m => m.includes('참여 요청을 보냈어요')); i++) await gf.waitForTimeout(250);
    if (!herDialogs.some(m => m.includes('참여 요청을 보냈어요'))) throw Error('no request message: ' + JSON.stringify(herDialogs));
    if (!requested || joined) throw Error('should be a pending request');
    await gf.getByText('참여 승인을 기다리는 중이에요').first().waitFor({ timeout: 20000 })
      .catch(async e => { await gf.screenshot({ path: join(out, `${size}-I3-her-failed.png`) }); throw e; });
  });
  await gf.screenshot({ path: join(out, `${size}-I3-waiting.png`) });
  await step('I3a I see who is asking and approve', async () => {
    await page.getByText('bom@example.test님이 여행 참여를 요청했어요', { exact: false }).first().waitFor({ timeout: 20000 });
    await page.getByRole('tab', { name: '여행 일정' }).click();
    await page.getByText('참여 요청 1건').first().waitFor({ timeout: 10000 });
    await page.getByText('bom@example.test', { exact: true }).first().waitFor({ timeout: 5000 });
    await shot('I3a-request');
    await btn('승인').click();
    for (let i = 0; i < 20 && !joined; i++) await page.waitForTimeout(250);
    if (!joined) throw Error('approve not sent');
  });
  await step('I3b she is let in at once, and my screen shows her without a reload', async () => {
    for (let i = 0; i < 80 && !herDialogs.some(m => m.includes('참여가 승인됐어요')); i++) await gf.waitForTimeout(250);
    if (!herDialogs.some(m => m.includes('참여가 승인됐어요'))) throw Error('no approved message: ' + JSON.stringify(herDialogs));
    await gf.getByRole('button', { name: /여행 우리의 오사카/ }).waitFor({ timeout: 30000 });
    // My screen: either toast may be the one showing (approval and her arrival land together); what
    // matters is that she is in the party without a reload.
    await page.getByText(/승인했어요|봄: 여행에 참여했어요/).first().waitFor({ timeout: 20000 });
    await page.getByText('봄', { exact: true }).first().waitFor({ timeout: 20000 });
    for (let i = 0; i < 40 && await page.getByText('초대 대기', { exact: true }).count(); i++) await page.waitForTimeout(250);
    if (await page.getByText('초대 대기', { exact: true }).count()) throw Error('still waiting for the invite');
    if (await page.getByText('참여 요청 1건').count()) throw Error('request card stayed');
    // She joined while my map was open: her character starts at her own place, not beside mine.
    const pair = await partnerPair();
    console.log('  partner after join', JSON.stringify(pair));
    if (pair.apart < 500) throw Error('new partner drawn beside me: ' + JSON.stringify(pair));
  });
  await gf.waitForTimeout(1500);
  await gf.screenshot({ path: join(out, `${size}-I3-joined.png`) });
  await shot('I3b-partner-joined');
  await step('I5 she adds a list of places she wants to go; I am told and can open them', async () => {
    await gf.getByRole('tab', { name: '지도' }).click();
    await gf.getByRole('button', { name: /가고 싶은 곳 \d/ }).first().click();
    await gf.getByLabel('가고 싶은 곳 목록').fill('도톤보리 타코야키');
    await gf.getByRole('button', { name: /곳 찾아보기/ }).click();
    await gf.getByRole('button', { name: /1곳 추가하고 알리기/ }).waitFor({ timeout: 20000 });
    await gf.screenshot({ path: join(out, `${size}-I5-her-wishlist.png`) });
    await gf.getByRole('button', { name: /1곳 추가하고 알리기/ }).click();
    for (let i = 0; i < 40 && !S.places.some(p => p.favorite && p.created_by === YOU); i++) await gf.waitForTimeout(250);
    const wish = S.places.find(p => p.favorite && p.created_by === YOU);
    if (!wish) throw Error('wish not saved as hers: ' + JSON.stringify(S.places));
    // My open map: a toast, then the home banner opens the list with her place marked new.
    await page.getByRole('tab', { name: '지도' }).click();
    await page.getByText('봄이 가고 싶은 곳을 추가했어요', { exact: false }).first().waitFor({ timeout: 25000 });
    await shot('I5-my-wish-news');
    await btn('가고 싶은 곳 보러 가기').click();
    await page.getByText('NEW', { exact: true }).first().waitFor({ timeout: 10000 });
    await shot('I5-my-wishes');
    await page.getByRole('button', { name: '가고 싶은 곳 ' + wish.name }).click();
    await btn('가고 싶은 곳에서 빼기').waitFor({ timeout: 10000 });
  });
  await step('I4 the same link cannot be used twice', async () => {
    const again = await her.newPage();
    const msgs = [];
    again.on('dialog', d => { msgs.push(d.message()); void d.accept(); });
    await again.goto(link.replace(/^https?:\/\/[^/]+/, base), { waitUntil: 'load' });
    for (let i = 0; i < 40 && !msgs.length; i++) await again.waitForTimeout(250);
    if (!msgs.some(m => m.includes('초대 링크를 쓸 수 없어요'))) throw Error('reuse not explained: ' + JSON.stringify(msgs));
  });
  await her.close();
}
console.log('blocked', [...blocked]);
console.log('errors', errors.filter(e => !/WebSocket|realtime|Failed to load resource/.test(e)).slice(0, 8));
await browser.close();
