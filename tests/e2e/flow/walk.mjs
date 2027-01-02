// How smoothly a character walks on the map: a person walks 1.4 m/s with a position every 3 s.
// Against a release build, like perf.mjs; CPU=4 slows the processor four times. `still` is the share of frames in which the walking character did not move,
// `uneven` how much its speed jumps from one frame to the next, `paint` the painting done per second.
import * as t from './lib.mjs';
const { check, tap, api } = t;
const geo = ([longitude, latitude]) => ({ longitude, latitude, accuracy: 5 }), from = [135.5010, 34.6687];
const day = n => new Date(Date.now() + 9 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
const a = await t.phone('A', { permissions: ['geolocation'] }); await a.context.setGeolocation(geo(from));
try {
  await t.signup(a, `wk.${Date.now().toString(36)}@example.test`, '찬이', '남성');
  await api(a, '/me', 'PUT', { look: { base: 'chibi', hair: 'bob', top: 'hoodie', topColor: 'sky', bag: 'backpack' } });
  await api(a, '/trips', 'POST', { name: '걷기', country: '일본', city: '오사카', start_date: day(0), end_date: day(1), timezone: 'Asia/Tokyo', relation: 'solo' });
  await a.page.evaluate(() => { const me = Object.keys(localStorage).filter(k => k.endsWith('-auth-token')).map(k => JSON.parse(localStorage.getItem(k))?.user?.id).find(Boolean), k = 'tripquest:offline:tutorial-' + me, v = JSON.parse(localStorage.getItem(k) ?? '{"runs":{}}');
    for (const id of ['basics', 'arriving']) v.runs[id] = { trip: '', status: 'done', step: 'end', page: 0, reached: 'end' }; localStorage.setItem(k, JSON.stringify(v)); });
  await a.page.goto(t.BASE + '/'); await a.page.waitForSelector('.tqc-sprite.chibi svg', { timeout: 40000 }); await t.sleep(2500);
  for (const l of ['나중에', '나중에 정하기', '지도 둘러보기']) if (await t.find(a, l, { timeout: 400 })) await tap(a, l, { after: 400 });
  await tap(a, '현재 위치 켜기 (실제 여행 모드)', { after: 3500 });
  // A hand on the map stops the camera following, so what moves on the screen is the character.
  await a.page.mouse.move(200, 240); await a.page.mouse.down(); await a.page.mouse.move(200, 262, { steps: 6 }); await a.page.mouse.up(); await t.sleep(1200);
  const c = await a.context.newCDPSession(a.page); await c.send('Performance.enable'); await c.send('Emulation.setCPUThrottlingRate', { rate: +(process.env.CPU ?? 1) });
  const metric = async n => (await c.send('Performance.getMetrics')).metrics.find(m => m.name === n)?.value ?? 0;
  let painted = 0; c.on('Tracing.dataCollected', e => { for (const x of e.value) if (x.name === 'Paint' || x.name === 'RasterTask') painted += (x.dur ?? 0) / 1000; });
  let at = from[0]; const move = async () => { at += 1.4 * 3 / (111320 * Math.cos(from[1] * Math.PI / 180)); await a.context.setGeolocation(geo([at, from[1]])); };
  for (let i = 0; i < 2; i++) { await move(); await t.sleep(3000); }
  const busy = await metric('TaskDuration'), began = Date.now();
  const seen = a.page.evaluate(ms => new Promise(done => {
    // Only notes what is there: asking for a computed style would make the browser work for the measurement.
    const out = [], el = document.querySelector('.tqc'), start = performance.now(), body = el.querySelector('.tqx') ?? el.querySelector('.tqc-sprite');
    (function frame() {
      const now = performance.now();
      out.push([now, el.style.transform, body.className]);
      if (now - start < ms) requestAnimationFrame(frame); else done(out.map(([at, move, act]) => { const m = [...move.matchAll(/translate\((-?[\d.]+)px, ?(-?[\d.]+)px\)/g)].at(-1) ?? [0, 0, 0]; return [at, +m[1], +m[2], /act-(walk|run)/.test(act)]; }));
    })();
  }), 15000);
  for (let i = 0; i < 5; i++) { await move(); await t.sleep(3000); }
  const f = await seen, secs = (Date.now() - began) / 1000, cpu = (await metric('TaskDuration') - busy) / secs * 100;
  // Painting is counted on its own: writing the record down would slow the frames above.
  await move(); await c.send('Tracing.start', { categories: 'devtools.timeline', transferMode: 'ReportEvents' }); await t.sleep(3000);
  const ended = new Promise(r => c.once('Tracing.tracingComplete', r)); await c.send('Tracing.end'); await ended;
  const step = f.slice(1).map((x, i) => Math.hypot(x[1] - f[i][1], x[2] - f[i][2]) / (x[0] - f[i][0]) * 1000), gaps = f.slice(1).map((x, i) => x[0] - f[i][0]).sort((x, y) => x - y);
  const mean = step.reduce((s, x) => s + x, 0) / step.length, jump = step.slice(1).map((x, i) => Math.abs(x - step[i])).reduce((s, x) => s + x, 0) / step.length;
  const out = { frames: f.length, frame50: +gaps[gaps.length >> 1].toFixed(1), frame95: +gaps[Math.floor(gaps.length * 0.95)].toFixed(1), moving: +mean.toFixed(2), still: +(step.filter(x => x < 0.01).length / step.length * 100).toFixed(1), uneven: +(jump / mean).toFixed(2),
    walking: +(f.filter(x => x[3]).length / f.length * 100).toFixed(1), paintMs: +(painted / 3).toFixed(1), cpu: +cpu.toFixed(1) };
  console.log('WALK ' + JSON.stringify(out)); await t.shot(a, '걷는 중');
  check(f.length > 100, '걷기를 쟀음'); check(!a.errors.some(e => /pageerror/.test(e)), '화면 오류 없음', a.errors.join(' | '));
} catch (e) { check(false, '시나리오 중단', e.message.slice(0, 400)); await t.shot(a, 'STOP'); }
await t.finish();
