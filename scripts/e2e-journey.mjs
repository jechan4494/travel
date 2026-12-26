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
// Under way on any day the suite runs (yesterday to three days ahead in Tokyo), so the trip never expires into "완료".
const tokyoDay = offset => new Date(Date.now() + 9 * 3600000 + offset * 86400000).toISOString().slice(0, 10);
const trip = { id: TRIP, owner_id: ME, revision: 1, name: '우리의 오사카', country: '일본', city: '오사카',
  start_date: tokyoDay(-1), end_date: tokyoDay(3), timezone: 'Asia/Tokyo' };
const S = {
  members: [{ user_id: ME, nickname: '하루', avatar: { body: '#5B8DEF', accent: '#FFC857', hat: 'none', model: 'boy' }, xp: 0 },
    { user_id: YOU, nickname: '봄', avatar: { body: '#FF766D', accent: '#58BCA9', hat: 'ribbon', model: 'girl' }, xp: 0 }],
  quests: [], xp: 0, badges: [], places: [], visits: [], experiences: [], comments: [], items: [], expenses: [], notes: [],
  photos: [], activity: [], radius: 150, budget: 0, schema: 3,
};
// --seed: a trip already under way, with the example places and quests (test data only).
const PLACE = { glico: 'aaaaaaa1-0000-4000-8000-000000000001', ramen: 'aaaaaaa1-0000-4000-8000-000000000002',
  harukas: 'aaaaaaa1-0000-4000-8000-000000000003', bic: 'aaaaaaa1-0000-4000-8000-000000000004', hotel: 'aaaaaaa1-0000-4000-8000-000000000005' };
if (flags.includes('--seed')) {
  const at = (id, name, category, lat, lng) => S.places.push({ id, label: null, favorite: false, google_id: null, name, category, lat, lng,
    osm_ref: 'osm:N:' + id.slice(-4), created_by: ME, created_at: now() });
  at(PLACE.glico, '도톤보리 글리코상', 'sight', 34.66876, 135.50102);
  at(PLACE.ramen, '노구치타로 라멘', 'food', 34.66745, 135.50035);
  at(PLACE.harukas, '하루카스 300 전망대', 'sight', 34.64587, 135.51368);
  at(PLACE.bic, '빅카메라 난바점', 'shop', 34.66503, 135.50073);
  const quest = (name, saved_id, category, extra = {}) => S.quests.push({ id: randomUUID(), name, description: '', reward: 100, priority: 3,
    status: 'NOT_STARTED', revision: 1, kind: 'SUB', due: tokyoDay(0), saved_id, menu: null, activity: null, budget: null,
    budget_currency: null, category, position: S.quests.length + 1, created_by: ME, audience: 'all', assignees: [], proof: 'auto',
    together: false, done_by: [], crew: [ME, YOU], ...extra });
  quest('글리코상 앞에서 같은 포즈로 사진 찍기', PLACE.glico, 'photo', { together: true, reward: 100 });
  quest('노구치타로 라멘 먹고 서로 별점 매기기', PLACE.ramen, 'food', { reward: 150 });
  quest('빅카메라에서 원하는 시계 찾아보기', PLACE.bic, 'shop', { due: null });
  quest('하루카스에서 함께 야경 보기', PLACE.harukas, 'experience', { together: true, due: tokyoDay(1) });
  quest('편의점 야식 사 오기', null, 'free', { proof: 'record' });
}
// --quest: the quest redesign's server features (202612260001): proposals, stays, the day summary.
const quest2 = flags.includes('--quest');
const proposals = [];
const stays = [];
if (quest2) {
  S.schema = 4;
  S.places.push({ id: PLACE.hotel, label: null, favorite: false, google_id: null, name: '난바 오리엔탈 호텔', category: 'stay',
    lat: 34.6662, lng: 135.5013, osm_ref: 'osm:N:0005', created_by: ME, created_at: now() });
  // 혜지 already suggested a quest: it waits for my answer and is assigned to nobody yet.
  proposals.push({ id: randomUUID(), from_user: YOU, to_user: ME, status: 'pending', quest_id: null, created_at: now(), answered_at: null,
    draft: { name: '도톤보리 강가에서 타코야키 나눠 먹기', category: 'food', saved_id: PLACE.glico } });
}
// --many: 55 extra quests around Namba (performance and overlap); --crowd: four more travellers.
if (flags.includes('--many')) for (let i = 0; i < 55; i++) {
  const id = randomUUID();
  S.places.push({ id, label: null, favorite: false, google_id: null, name: `테스트 장소 ${i + 1}`, category: ['food', 'sight', 'shop', 'cafe'][i % 4],
    lat: 34.664 + (i % 8) * 0.0009, lng: 135.497 + Math.floor(i / 8) * 0.0011, osm_ref: null, created_by: ME, created_at: now() });
  S.quests.push({ id: randomUUID(), name: `테스트 퀘스트 ${i + 1}`, description: '', reward: 100, priority: 3, status: 'NOT_STARTED', revision: 1,
    kind: 'SUB', due: i % 3 ? null : tokyoDay(0), saved_id: i % 5 ? id : PLACE.ramen, menu: null, activity: null, budget: null, budget_currency: null,
    category: ['food', 'photo', 'shop', 'visit'][i % 4], position: S.quests.length + 1, created_by: ME, audience: 'all', assignees: [],
    proof: 'auto', together: false, done_by: [], crew: [ME] });
}
if (flags.includes('--crowd')) ['민', '준', '서', '윤'].forEach((nickname, i) => S.members.push({ user_id: `5555555${i}-5555-4555-8555-555555555555`,
  nickname, avatar: { body: '#88AACC', accent: '#FFC857', hat: 'none', model: i % 2 ? 'girl' : 'boy' }, xp: 0 }));
const seen = new Map();
let invite = null;
let joined = false;
let requested = false;
// Last shared locations (202612230001): 혜지 shared from Gumi three hours ago.
const spots = new Map([[YOU, { user_id: YOU, lat: 36.1195, lng: 128.3446, accuracy: 20,
  at: new Date(Date.now() - 3 * 3600_000).toISOString() }]]);
// (--invite moved to tests/e2e/steps/invite.mjs; the mock below still answers the old join calls harmlessly.)
const partner = null;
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
  timezoneId: 'Asia/Tokyo', reducedMotion: flags.includes('--reduced') ? 'reduce' : 'no-preference',
  ...(flags.includes('--video') ? { recordVideo: { dir: join(out, 'videos'), size: { width, height } } } : {}) });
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
  // ---- 202612260001: proposals, stays (묵을곳), day summary ----
  if (/\/v1\/trips\/[^/]+\/proposals$/.test(path)) {
    if (!quest2) return json(route, { detail: 'Not Found' }, 404);
    const me = userOf(req);
    if (req.method() === 'GET') return json(route, proposals.filter(x => x.from_user === me || x.to_user === me));
    const body = req.postDataJSON();
    const same = proposals.find(x => x.status === 'pending' && x.from_user === me && x.to_user === body.to && x.draft.name === body.draft.name);
    if (same) return json(route, { id: same.id, replayed: true });
    const id = randomUUID();
    proposals.push({ id, from_user: me, to_user: body.to, draft: body.draft, status: 'pending', quest_id: null, created_at: now(), answered_at: null });
    return json(route, { id });
  }
  const answer = path.match(/\/v1\/proposals\/([^/]+)$/);
  if (answer) {
    const x = proposals.find(y => y.id === answer[1]);
    if (!x || x.to_user !== userOf(req) && req.method() !== 'DELETE') return json(route, { message: 'no proposal' }, 404);
    if (req.method() === 'DELETE') { x.status = 'cancelled'; return json(route, { ok: true }); }
    if (x.status !== 'pending') return json(route, { status: x.status, quest_id: x.quest_id, replayed: true });
    const accept = !!req.postDataJSON().accept;
    x.status = accept ? 'accepted' : 'declined'; x.answered_at = now();
    if (accept) {
      // As answer_quest_proposal: a together quest for both, created only now.
      const r = act({ request_id: randomUUID(), operation: 'quest_create', payload: { ...x.draft, day: x.draft.day ?? null, kind: 'SUB', priority: 3, reward: 100 } });
      Object.assign(S.quests.find(q => q.id === r.id), { together: true, crew: [x.from_user, x.to_user], done_by: [], audience: 'all',
        proof: x.draft.proof ?? 'auto', created_by: x.from_user, assignees: [x.from_user, x.to_user] });
      x.quest_id = r.id;
    }
    return json(route, { status: x.status, quest_id: x.quest_id });
  }
  if (/\/v1\/trips\/[^/]+\/stays(\/[^/]+)?$/.test(path)) {
    if (!quest2) return json(route, { detail: 'Not Found' }, 404);
    if (req.method() === 'GET') return json(route, stays);
    if (req.method() === 'DELETE') { const i = stays.findIndex(x => path.endsWith('/' + x.id)); if (i >= 0) stays.splice(i, 1); return json(route, { ok: true }); }
    const body = req.postDataJSON();
    if (body.check_in && body.check_out && body.check_out <= body.check_in) return json(route, { message: 'dates' }, 422);
    let row = stays.find(x => x.saved_id === body.saved_id);
    if (row && body.revision && row.revision !== body.revision) return json(route, { message: 'stale' }, 409);
    if (!row) { row = { id: randomUUID(), saved_id: body.saved_id, revision: 0 }; stays.push(row); }
    Object.assign(row, { check_in: null, check_out: null, check_in_time: null, check_out_time: null, booking: null, memo: null }, body,
      { revision: row.revision + 1 });
    const place = S.places.find(x => x.id === body.saved_id);
    if (place) place.category = 'stay';
    return json(route, { id: row.id, revision: row.revision });
  }
  const day = path.match(/\/v1\/trips\/[^/]+\/days\/([\d-]+)$/);
  if (day) {
    if (!quest2) return json(route, { detail: 'Not Found' }, 404);
    return json(route, { day: day[1], places: S.visits.filter(v => !v.simulated).map(v => ({ id: v.saved_id, name: S.places.find(x => x.id === v.saved_id)?.name })),
      quests: S.quests.filter(q => q.status === 'COMPLETED').map(q => q.name), xp: S.xp, photos: [], photo_count: S.photos.length,
      spent_krw: 0 });
  }
  // Any other API path this mock does not know: a real "not found", not a dropped connection (which reads as offline).
  if (url.host === '127.0.0.1:8100') return json(route, { detail: 'Not Found' }, 404);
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

// Taps a person needs for one task: every press, field focus and tab change counts as one.
const taps = {};
let counting = null;
const press = async locator => { if (counting) taps[counting] = (taps[counting] ?? 0) + 1; await locator.click(); };
const task = async (name, fn) => { counting = name; taps[name] = 0; try { await step('T ' + name, fn); } finally { counting = null; } };
/** Screen point of a saved place's pin (the picture sits above its point). */
const pinAt = (lng, lat) => page.evaluate(([x, y]) => { const p = globalThis.__tripquestMap.project([x, y]); return { x: p.x, y: p.y - 34 }; }, [lng, lat]);
const tapPin = async id => {
  const p = S.places.find(x => x.id === id);
  await page.evaluate(([x, y]) => globalThis.__tripquestMap.jumpTo({ center: [x, y], zoom: 16.5 }), [p.lng, p.lat]);
  await page.waitForTimeout(900);
  const at = await pinAt(p.lng, p.lat);
  if (counting) taps[counting]++;
  await page.mouse.click(at.x, at.y);
};
const report = label => console.log('TAPS ' + label + ' ' + JSON.stringify(taps));

if (flags.includes('--tour-before')) {
  // The app as it was before the quest redesign: the same eight tasks, pressed the way the screens allow.
  await page.waitForTimeout(1500);
  await shot('before-01-map');
  await task('현재 퀘스트 확인', async () => {
    await page.getByText('글리코상 앞에서 같은 포즈로 사진 찍기').first().waitFor({ timeout: 10000 });
  });
  await task('전체 퀘스트 확인', async () => {
    await press(page.getByRole('tab', { name: '퀘스트' }));
    await page.getByText('편의점 야식 사 오기').first().waitFor({ timeout: 10000 });
  });
  await shot('before-02-quest-tab');
  await task('신규 퀘스트 생성', async () => {
    await press(btn('새 퀘스트 만들기'));
    await press(page.getByRole('textbox', { name: '퀘스트 이름', exact: true }));
    await page.getByRole('textbox', { name: '퀘스트 이름', exact: true }).fill('강가 벤치에서 쉬어가기');
    await shot('before-03-editor');
    await press(btn('퀘스트 만들기'));
    await page.getByText('강가 벤치에서 쉬어가기').first().waitFor({ timeout: 10000 });
  });
  await task('장소 기반 퀘스트 생성', async () => {
    await press(page.getByRole('tab', { name: '지도' }));
    await tapPin(PLACE.bic);
    await press(btn('퀘스트 추가'));
    await press(page.getByRole('textbox', { name: '퀘스트 이름', exact: true }));
    await page.getByRole('textbox', { name: '퀘스트 이름', exact: true }).fill('기념 시계 사기');
    await press(btn('퀘스트 만들기'));
    await page.getByText('기념 시계 사기').first().waitFor({ timeout: 10000 });
  });
  await shot('before-04-place-quest');
  await task('퀘스트 목적지 확인', async () => {
    await press(page.getByRole('tab', { name: '퀘스트' }));
    await press(btn('노구치타로 라멘 먹고 서로 별점 매기기'));
    await page.getByText('노구치타로 라멘').first().waitFor({ timeout: 10000 });
  });
  await shot('before-05-destination');
  await task('직접 완료형 퀘스트 완료', async () => {
    await press(page.getByRole('tab', { name: '퀘스트' }));
    await press(btn('기록하고 완료').first());
    await page.getByLabel('한 줄 감상').waitFor({ timeout: 10000 });
    await press(page.getByLabel('한 줄 감상'));
    await page.getByLabel('한 줄 감상').fill('편의점 푸딩 최고');
    await shot('before-06-record-form');
    await press(btn('기록하고 퀘스트 완료'));
    for (let i = 0; i < 20 && S.quests.find(q => q.name === '편의점 야식 사 오기').status !== 'COMPLETED'; i++) await page.waitForTimeout(250);
  });
  await task('공동 퀘스트 진행률 확인', async () => {
    await press(page.getByRole('tab', { name: '퀘스트' }));
    await page.getByText(/함께 완료 \d\/\d/).first().waitFor({ timeout: 10000 });
  });
  await shot('before-07-crew-progress');
  console.log('  상대방에게 퀘스트 제안: 제안 기능 없음 (만들면 바로 배정됨)');
  report('before');
}

if (flags.includes('--tour-after')) {
  // The same tasks after the redesign. Each task starts on the map (moving there is not counted).
  const toMap = async () => { await page.getByRole('tab', { name: '지도' }).click(); await page.waitForTimeout(700); };
  const until = async (test, what) => { for (let i = 0; i < 40; i++) { if (test()) return; await page.waitForTimeout(250); } throw new Error('timeout: ' + what); };
  await page.waitForTimeout(1500);
  await shot('after-01-map-tracker');
  await audit('after-map');
  await task('현재 퀘스트 확인', async () => {
    await page.getByLabel('퀘스트 추적', { exact: true }).waitFor({ timeout: 10000 });
    await page.getByRole('button', { name: /^추적 중: / }).waitFor();
  });
  await task('추적 퀘스트 변경', async () => {
    const before = await page.getByRole('button', { name: /^추적 중: / }).getAttribute('aria-label');
    await press(btn('다음 퀘스트 추적'));
    await page.waitForFunction(b => ![...document.querySelectorAll('[aria-label^="추적 중: "]')].some(e => e.getAttribute('aria-label') === b), before);
  });
  await shot('after-02-tracker-next');
  await task('퀘스트 목적지 확인', async () => {
    await press(page.getByRole('button', { name: /^추적 중: / }));
    await btn('추적 중').waitFor({ timeout: 10000 });
  });
  await shot('after-03-quest-sheet');
  await toMap();
  await page.evaluate(() => globalThis.__tripquestMap.jumpTo({ center: [135.52, 34.69], zoom: 15 }));
  await page.waitForTimeout(1200);
  await shot('after-04-edge-arrow');
  console.log('  edge arrow:', await page.locator('[aria-label^="화면 밖 목적지"]').count() ? 'shown' : 'not shown');
  await page.evaluate(() => globalThis.__tripquestMap.jumpTo({ center: [135.5005, 34.6655], zoom: 16 }));
  await task('전체 퀘스트 확인', async () => {
    await press(page.getByRole('tab', { name: '퀘스트' }));
    await page.getByRole('button', { name: '전체' }).waitFor({ timeout: 10000 });
  });
  await shot('after-05-journal');
  await audit('after-journal');
  await task('공동 퀘스트 진행률 확인', async () => {
    await page.getByText(/함께 완료 \d\/\d/).first().waitFor({ timeout: 10000 });
  });
  await press(page.getByRole('button', { name: '전체' }));
  await shot('after-06-journal-all');
  await toMap();
  await task('신규 퀘스트 생성', async () => {
    await press(btn('퀘스트 추가'));
    await page.getByRole('radiogroup', { name: '퀘스트 종류' }).waitFor({ timeout: 10000 });
    await shot('after-07-quick-sheet');
    await press(btn('퀘스트 만들기'));
    await until(() => S.quests.some(q => q.name === '새로운 곳 가보기'), 'quest created');
  });
  await toMap();
  await task('장소 기반 퀘스트 생성', async () => {
    await tapPin(PLACE.bic);
    await press(btn('퀘스트 만들기'));
    await page.getByRole('textbox', { name: '퀘스트 이름', exact: true }).waitFor({ timeout: 10000 });
    await shot('after-08-place-quick');
    await press(btn('퀘스트 만들기'));
    await until(() => S.quests.some(q => q.name === '빅카메라 난바점에서 마음에 드는 물건 사기'), 'place quest created');
  });
  await toMap();
  await task('장소 추천 퀘스트 한 번에 등록', async () => {
    await tapPin(PLACE.harukas);
    const n = S.quests.length;
    await press(page.getByRole('button', { name: /^퀘스트 등록: / }).first());
    await until(() => S.quests.length > n, 'suggested quest created');
  });
  await shot('after-09-place-actions');
  await toMap();
  await task('직접 완료형 퀘스트 완료', async () => {
    const quick = page.getByRole('button', { name: '편의점 야식 사 오기 완료' });
    if (await quick.count()) await press(quick);
    else { await press(page.getByRole('tab', { name: '퀘스트' })); await press(btn('기록하고 완료').first()); }
    await page.getByRole('textbox', { name: '한 줄 기록 (선택)' }).waitFor({ timeout: 10000 });
    await shot('after-10-quick-done');
    await press(btn('기록하고 완료'));
    await until(() => S.quests.find(q => q.name === '편의점 야식 사 오기').status === 'COMPLETED', 'quest completed');
  });
  await page.getByText('퀘스트 완료!').waitFor({ timeout: 10000 });
  await page.waitForTimeout(900);
  await shot('after-11-reward');
  console.log('  reward next quest:', await page.getByRole('button', { name: /^다음 퀘스트: / }).count() ? 'shown' : 'not shown');
  await page.getByRole('button', { name: '보상 닫기' }).click().catch(() => {});
  await toMap();
  if (quest2) {
    await task('받은 제안 수락', async () => {
      await btn('같이 하자!').waitFor({ timeout: 25000 });
      await shot('after-12-proposal-banner');
      await press(btn('같이 하자!'));
      await until(() => S.quests.some(q => q.name === '도톤보리 강가에서 타코야키 나눠 먹기' && q.together), 'accepted quest');
    });
    await task('상대방에게 퀘스트 제안', async () => {
      // Bring 봄's character to the middle of the map, then tap it (it idles, so it never stands perfectly still).
      await page.evaluate(id => globalThis.__tripquestMap.jumpTo({ center: globalThis.__tripquest.stage.get(id).point, zoom: 17 }), YOU);
      await page.waitForTimeout(1000);
      taps[counting]++;
      await page.getByRole('button', { name: '봄 캐릭터' }).click({ force: true });
      await btn('퀘스트 제안하기').waitFor({ timeout: 10000 });
      await shot('after-13-person-actions');
      await press(btn('퀘스트 제안하기'));
      await shot('after-14-propose-sheet');
      await press(btn('제안 보내기'));
      await until(() => proposals.some(x => x.from_user === ME && x.to_user === YOU), 'proposal sent');
    });
    await toMap();
    await step('묵을곳 등록', async () => {
      await page.getByRole('tab', { name: '퀘스트' }).click();
      await page.getByRole('button', { name: '묵을곳' }).click();
      await page.getByText('이번 여행은 어디에서 묵을까요?').waitFor({ timeout: 10000 });
      await shot('after-15-stay-start');
      await page.getByRole('button', { name: '난바 오리엔탈 호텔' }).click();
      await btn('이곳을 묵을곳으로').waitFor();
      await shot('after-16-stay-form');
      await btn('이곳을 묵을곳으로').click();
      await page.getByText('묵을곳이 지도에 생겼어요!').waitFor({ timeout: 10000 });
      await shot('after-17-stay-quests');
      await page.getByRole('checkbox', { name: '짐 풀기' }).click();
      await btn('선택한 2개 추가').click();
      await until(() => S.quests.some(q => q.name === '체크인하기') && S.quests.some(q => q.name === '짐 풀기')
        && !S.quests.some(q => q.name === '체크아웃하기'), 'only ticked stay quests');
      await page.getByText('하루 일정 제안').waitFor({ timeout: 10000 });
      await shot('after-18-stay-plan');
    });
    await step('묵을곳 건물 마커와 돌아가기', async () => {
      await toMap();
      await page.evaluate(() => globalThis.__tripquestMap.jumpTo({ center: [135.5013, 34.6662], zoom: 16.5 }));
      await page.waitForTimeout(1500);
      await shot('after-19-basecamp');
      const layer = await page.evaluate(() => globalThis.__tripquestMap.queryRenderedFeatures(undefined, { layers: ['stay-mark'] }).length);
      if (!layer) throw new Error('no stay marker rendered');
    });
    await step('오늘의 모험 마무리', async () => {
      await page.getByRole('tab', { name: '퀘스트' }).click();
      await page.getByRole('button', { name: '오늘 마무리' }).click();
      await page.getByText('오늘의 모험을 마칠까요?').waitFor({ timeout: 10000 });
      await page.getByText('완료한 퀘스트').first().waitFor({ timeout: 10000 });
      await shot('after-20-day-end');
      await btn('오늘의 모험 마치기').click();
      await page.getByText('오늘의 모험 끝!').waitFor({ timeout: 5000 });
    });
  }
  report('after');
}

if (flags.includes('--edge-cases')) {
  // Offline: the queue banner and no crash; then back online.
  await step('offline banner', async () => {
    await context.setOffline(true);
    await page.waitForTimeout(2500);
    await shot('edge-offline');
    await context.setOffline(false);
  });
  // Not exercised here: a Realtime duplicate of a completion. The server replays request ids (SQL tests) and the
  // client keeps a set of celebrated quests, but no browser test drives a duplicate event yet.
  console.log('  NOT TESTED in the browser: duplicate completion event (see SQL replay tests)');
  await audit('edge-end');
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
    // Back to the map from "새로운 퀘스트가 등록됐어요!", then the new quest's own marker.
    await page.getByText('새로운 퀘스트가 등록됐어요!').waitFor({ timeout: 10000 });
    await btn('지도 돌아가기').click();
    await page.waitForTimeout(1000);
    await page.evaluate(([lng, lat]) => globalThis.__tripquestMap.jumpTo({ center: [lng, lat - 0.0006], zoom: 17 }), [S.places[0].lng, S.places[0].lat]);
    await page.waitForTimeout(1500);
    const at = await page.evaluate(([lng, lat]) => { const m = globalThis.__tripquestMap, p = m.project([lng, lat]), r = m.getCanvas().getBoundingClientRect();
      return { x: r.x + p.x - 16, y: r.y + p.y - 26 }; }, [S.places[0].lng, S.places[0].lat]);
    await page.mouse.click(at.x, at.y);
    await btn('여기가자!').waitFor({ timeout: 10000 });
  });
  await shot('05-place-with-quest');
  await step('4b the same quest at the same place cannot be made twice', async () => {
    // The place sheet's "퀘스트 추가" became "퀘스트 만들기" (the quick sheet, same duplicate check).
    await btn('퀘스트 만들기').click();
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
    await btn('지도 돌아가기').click();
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
    await page.getByRole('tab', { name: '여행 일정' }).click();
    await page.getByText('지금 우리는').first().waitFor({ timeout: 10000 });
    await btn('같이 있어요').first().click();
    await context.setGeolocation({ latitude: 34.66868, longitude: 135.50215, accuracy: 12 });
    await page.waitForTimeout(3500);
    const near = await partnerPair();
    if (near.mode !== 'follow' || near.stale || near.apart > 15) throw Error('partner did not walk with me: ' + JSON.stringify(near));
    await btn('따로 있어요').first().click();
    // The app's own popup, not a browser dialog.
    await page.getByTestId('app-dialog').waitFor({ timeout: 5000 });
    asked.push(await page.getByTestId('app-dialog').innerText());
    await page.getByTestId('app-dialog-ok').click();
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
    // The help sheet says how to turn it on and can try again; "나중에" closes it.
    await btn('다시 시도').waitFor({ timeout: 5000 });
    await shot('P7-location-help');
    await btn('나중에').click();
    await btn('다시 시도').waitFor({ state: 'detached', timeout: 5000 });
  });
  await shot('P7-denied');
  await step('P7b "같이 있어요" turns my location on, and says how when it is off', async () => {
    await page.getByRole('tab', { name: '여행 일정' }).click();
    await page.getByText('지금 우리는').first().waitFor({ timeout: 10000 });
    await btn('같이 있어요').first().click();
    await btn('다시 시도').waitFor({ timeout: 15000 });
    await page.getByRole('heading', { name: '위치 권한이 꺼져 있어요' }).waitFor({ timeout: 5000 });
    // Allowed now (as if changed in Settings): trying again starts real GPS and the sheet goes away.
    await context.grantPermissions(['geolocation']);
    await btn('다시 시도').click();
    await btn('다시 시도').waitFor({ state: 'detached', timeout: 10000 });
    await page.getByRole('tab', { name: '지도' }).click();
    await btn('현재 위치 끄기').waitFor({ timeout: 10000 });
  });
  console.log('xp', S.xp, 'operations', log.join(','));
}

if (flags.includes('--invite')) {
  // Invites now go through trip codes (make_trip_code / join_trip_code) with owner approval; the mocked /v1/join
  // flow this section drove was removed. The invite journey runs against the real stack in tests/e2e/steps/invite.mjs
  // (4 accounts: approve, decline, join at once, replaced and turned-off codes).
  console.error('--invite moved to tests/e2e/steps/invite.mjs (run: .\\run-tests.ps1 -E2E)');
  process.exitCode = 2;
}
console.log('blocked', [...blocked]);
console.log('errors', errors.filter(e => !/WebSocket|realtime|Failed to load resource/.test(e)).slice(0, 8));
await browser.close();
