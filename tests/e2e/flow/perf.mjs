// How heavy the app is with a big trip (120 quests, 60 places), on a CPU slowed four times. Against a release build:
//   node tests/e2e/serve.mjs <export> 8091 &   BASE=http://localhost:8091 LABEL=perf node tests/e2e/flow/perf.mjs
import * as t from './lib.mjs';
const { check, sees, tap, shot, api } = t;
const a = await t.phone('A'), rid = () => crypto.randomUUID(), out = {};
const day = n => new Date(Date.now() + 9 * 3600e3 + n * 864e5).toISOString().slice(0, 10), mid = l => [...l].sort((x, y) => x - y)[l.length >> 1];
try {
  await t.signup(a, `pf.${Date.now().toString(36)}@example.test`, '찬이', '남성');
  const trip = (await api(a, '/trips', 'POST', { name: '큰 여행', country: '일본', city: '오사카', start_date: day(0), end_date: day(3), timezone: 'Asia/Tokyo', relation: 'solo' })).body;
  const act = (operation, payload) => api(a, `/trips/${trip.id}/actions`, 'POST', { operation, payload, request_id: rid() });
  const places = []; for (let i = 0; i < 60; i += 10) places.push(...(await Promise.all(Array.from({ length: 10 }, (_, k) => act('spot', { name: '장소 ' + (i + k), category: ['sight', 'cafe', 'food', 'shop'][k % 4], lat: 34.655 + ((i + k) % 8) * 0.004, lng: 135.49 + Math.floor((i + k) / 8) * 0.004, osm_ref: null })))).map(r => r.body.id));
  let made = 0; for (let i = 0; i < 120; i += 10) made += (await Promise.all(Array.from({ length: 10 }, (_, k) => act('quest_create', { name: `퀘스트 번호 ${i + k}`, category: 'free', proof: 'auto', saved_id: places[(i + k) % 60], day: null, description: '', kind: 'SUB', priority: 3, reward: 100, menu: null, activity: null, budget: null, budget_currency: null, target: 'all', assignees: [], together: false })))).filter(r => r.status < 300).length;
  check(made === 120 && places.every(Boolean), '큰 여행 준비', made);
  const c = await a.context.newCDPSession(a.page); await c.send('Performance.enable');
  const metric = async n => (await c.send('Performance.getMetrics')).metrics.find(m => m.name === n).value;
  await a.page.addInitScript(() => { window.__long = []; new PerformanceObserver(l => window.__long.push(...l.getEntries().map(e => e.duration))).observe({ type: 'longtask', buffered: true }); });
  await c.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const starts = []; for (let i = 0; i < 3; i++) { const at = Date.now(); await a.page.goto(t.BASE + '/'); await sees(a, '큰 여행', 40000); starts.push(Date.now() - at); await t.sleep(1500); }
  out.start = mid(starts); await t.sleep(3000);
  for (const l of ['지도 둘러보기', '나중에 정하기', '앱 사용법 그만 보기']) if (await t.find(a, l, { timeout: 500 })) await tap(a, l, { after: 500 });
  // Tab opened: from the tap to the first quest drawn. One frame later it can be used.
  const opens = []; for (let i = 0; i < 5; i++) { await tap(a, '지도', { role: 'tab', after: 900 });
    opens.push(await a.page.evaluate(async () => { const tab = [...document.querySelectorAll('[role=tab]')].find(e => /퀘스트/.test(e.getAttribute('aria-label') ?? e.innerText)); const at = performance.now(); tab.click();
      while (![...document.querySelectorAll('[aria-label],div')].some(e => /퀘스트 번호 \d+/.test(e.getAttribute('aria-label') ?? ''))) await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame); return performance.now() - at; })); await t.sleep(500); }
  out.questTab = Math.round(mid(opens)); out.nodes = await a.page.evaluate(() => document.querySelectorAll('*').length);
  const x = 195; await a.page.evaluate(() => { window.__long = []; window.__f = []; let last = performance.now(); (function f() { const n = performance.now(); window.__f.push(n - last); last = n; requestAnimationFrame(f); })(); });
  for (let i = 0; i < 6; i++) { await c.send('Input.synthesizeScrollGesture', { x, y: 640, yDistance: -500, speed: 1800, gestureSourceType: 'touch' }).catch(() => {}); }
  Object.assign(out, await a.page.evaluate(() => { const f = window.__f.slice(1).sort((p, q) => p - q); return { frame50: +f[f.length >> 1].toFixed(1), frame95: +f[Math.floor(f.length * 0.95)].toFixed(1), longTasks: window.__long.length, longest: Math.round(Math.max(0, ...window.__long)) }; }));
  await shot(a, '퀘스트-120');
  const last = () => a.page.evaluate(() => new Set([...document.querySelectorAll('[aria-label^="퀘스트 번호"]')].map(e => e.getAttribute('aria-label'))).size);
  for (let i = 0; i < 40 && await last() < 120; i++) { await a.page.evaluate(() => { let s = document.querySelector('[aria-label^="퀘스트 번호"]'); while (s && !(s.scrollHeight > s.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(s).overflowY))) s = s.parentElement; s.scrollTop = s.scrollHeight; }); await t.sleep(250); }
  check(await last() === 120, '끝까지 내리면 120개 모두 나옴', await last()); await tap(a, '지도', { role: 'tab', after: 1500 });
  // Doing nothing for 20 s: work on the main thread, and how much is asked of the server.
  let asked = 0, bytes = 0; const which = {}; const seen = async r => { if (/8100|api\.test/.test(r.url())) { asked++; const k = r.request().method() + ' ' + new URL(r.url()).pathname.replace(/[0-9a-f-]{36}/g, ':id'); which[k] = (which[k] ?? 0) + 1; bytes += (await r.body().catch(() => Buffer.alloc(0))).length; } }; a.page.on('response', seen);
  const work = await metric('TaskDuration'); await t.sleep(20000); out.idleCpu = +(((await metric('TaskDuration')) - work) / 20 * 100).toFixed(1); out.idleRequests = asked; out.idleKB = Math.round(bytes / 1024);  out.which = which;
  await c.send('HeapProfiler.collectGarbage'); out.heapMB = Math.round(await metric('JSHeapUsedSize') / 1048576);
  console.log('PERF ' + JSON.stringify(out)); check(!a.errors.some(e => /pageerror/.test(e)), '화면 오류 없음');
} catch (e) { check(false, '시나리오 중단', e.message.slice(0, 500)); await shot(a, 'STOP'); }
await t.finish();
