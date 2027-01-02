// Playwright helpers for the quest-flow journeys: one phone per person (touch, 390x844), every tap counted per step,
// a screenshot and a video per phone. Works only against the local stand-in backend (tests/e2e/README.md).
import { chromium } from 'playwright-core';
import { mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const BASE = process.env.BASE ?? 'http://localhost:8081';
export const OUT = process.env.OUT ?? 'e2e-output/quest-flow';
export const LABEL = process.env.LABEL ?? 'after';
const shots = join(OUT, 'screenshots', LABEL), videos = join(OUT, 'videos');
mkdirSync(shots, { recursive: true }); mkdirSync(videos, { recursive: true });
export const sleep = ms => new Promise(r => setTimeout(r, ms));

const browser = await chromium.launch({ channel: 'chrome', args: [...(process.env.CHROME_ARGS?.split('|') ?? []), ...(process.env.GPU === '0' ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--enable-gpu', '--ignore-gpu-blocklist'])] });
const phones = [];
export const results = [];
export function check(ok, what, detail = '') {
  results.push({ ok: !!ok, what, detail: ok ? '' : String(detail).slice(0, 300) });
  console.log(ok ? 'PASS' : 'FAIL', what, ok ? '' : detail);
  return !!ok;
}

export async function phone(name, { video = process.env.VIDEO !== '0', storageState, width = 390, height = 844, permissions, reveal = false } = {}) {
  const context = await browser.newContext({ permissions, viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    locale: 'ko-KR', timezoneId: 'Asia/Seoul', storageState,
    ...(video ? { recordVideo: { dir: join(videos, 'raw'), size: { width, height } } } : {}) });
  const page = await context.newPage();
  // The screen that introduces a new expedition is left as soon as it shows, unless the flow is about it.
  if (!reveal) await context.addInitScript(() => setInterval(() => { const at = document.querySelector('[data-testid=expedition-reveal]');
    if (at) [...at.querySelectorAll('[role=button]')].find(b => b.textContent.includes('지도에서 시작하기'))?.click(); }, 400));
  const p = { name, page, context, taps: {}, step: 'setup', errors: [], dialogs: [], outside: new Set() };
  page.on('pageerror', e => p.errors.push('pageerror ' + e.message));
  page.on('console', m => { if (m.type() === 'error') p.errors.push('console ' + m.text().slice(0, 200)); });
  // A browser alert()/confirm() is a finding, not something to click through silently.
  page.on('dialog', d => { p.dialogs.push(`${d.type()}: ${d.message()}`); void d.accept(); });
  page.on('request', r => { const h = new URL(r.url()).host; if (h && !/^(localhost|127\.0\.0\.1)/.test(h)) p.outside.add(h); });
  phones.push(p);
  return p;
}
const count = p => { p.taps[p.step] = (p.taps[p.step] ?? 0) + 1; };
export const step = (p, name) => { p.step = name; p.taps[name] ??= 0; };

/** Topmost visible control with this accessible name (or text), tapped with a real touch at its centre. */
export async function find(p, label, { exact = true, timeout = 12000, nth = 0, role } = {}) {
  const end = Date.now() + timeout;
  for (;;) {
    const box = await p.page.evaluate(([label, exact, nth, role]) => {
      const seen = [...document.querySelectorAll(role ? `[role=${role}]` : '[role=button],[role=tab],[role=checkbox],[role=radio],[role=link],[role=switch],button,a')]
        .filter(el => {
          const t = [el.getAttribute('aria-label') ?? '', el.innerText ?? ''].map(s => s.trim());
          return t.some(s => exact ? s === label : s.includes(label)) && el.getAttribute('aria-disabled') !== 'true' && el.getClientRects().length;
        });
      const list = seen.filter(a => !seen.some(b => b !== a && a.contains(b)));
      // A popup may cover a button of the same name: the one a finger can reach counts.
      const hit = el => { const r = el.getBoundingClientRect(); const x = r.x + r.width / 2, y = r.y + r.height / 2;
        const top = document.elementFromPoint(x, y); return top && (el.contains(top) || top.contains(el)) ? { x, y } : null; };
      const open = list.map(hit).filter(Boolean)[nth];
      if (open) return { ...open, scrolled: false };
      for (const el of list.slice(nth)) { el.scrollIntoView({ block: 'center' }); const at = hit(el); if (at) return { ...at, scrolled: true }; }
      return null;
    }, [label, exact, nth, role ?? null]);
    if (box) return box;
    if (Date.now() > end) return null;
    await sleep(200);
  }
}
export async function tap(p, label, options = {}) {
  let at = await find(p, label, options);
  if (!at) { await shot(p, 'FAIL-' + label.replace(/[^\p{L}\p{N}]+/gu, '_').slice(0, 30)); throw Error(`${p.name}: no "${label}" on screen:\n${(await text(p)).slice(0, 900)}`); }
  await sleep(350); // let sheets and pop-ins settle, like a person does
  at = await find(p, label, { ...options, timeout: 1500 }) ?? at;
  if (at.scrolled) (p.scrolls ??= {})[p.step] = (p.scrolls[p.step] ?? 0) + 1;
  await dot(p, at);
  await p.page.touchscreen.tap(at.x, at.y);
  count(p);
  await sleep(options.after ?? 500);
}
/** A short ring where the finger lands, so the video shows each tap. */
const dot = (p, { x, y }) => p.page.evaluate(([x, y]) => { const d = document.createElement('div');
  d.style.cssText = `position:fixed;left:${x - 18}px;top:${y - 18}px;width:36px;height:36px;border-radius:50%;background:rgba(255,120,60,.35);border:2px solid #ff783c;z-index:99999;pointer-events:none`;
  document.body.appendChild(d); setTimeout(() => d.remove(), 450); }, [x, y]);
export async function type(p, label, value) {
  const field = p.page.locator('input:visible, textarea:visible').filter({ visible: true });
  const n = await field.count();
  for (let i = 0; i < n; i++) {
    const f = field.nth(i);
    const name = (await f.getAttribute('aria-label') ?? '') + ' ' + (await f.getAttribute('placeholder') ?? '');
    if (name.includes(label)) { await f.fill(value); return f; }
  }
  throw Error(`${p.name}: no input "${label}"`);
}
export const text = p => p.page.evaluate(() => document.body.innerText.replace(/\n{2,}/g, '\n'));
export async function sees(p, words, timeout = 15000) {
  try { await p.page.waitForFunction(w => document.body.innerText.includes(w), words, { timeout, polling: 250 }); return true; } catch { return false; }
}
let n = 0;
export async function shot(p, name) { const file = `${String(++n).padStart(2, '0')}-${p.name}-${name}.png`; await p.page.screenshot({ path: join(shots, file) }); return file; }

// ---- map (development builds expose the MapLibre instance as __tripquestMap) ----
export const camera = p => p.page.evaluate(() => { const m = globalThis.__tripquestMap; const c = m.getCenter(); return { lng: c.lng, lat: c.lat, zoom: m.getZoom() }; });
export const still = p => p.page.waitForFunction(() => { const m = globalThis.__tripquestMap; return m && m.loaded() && !m.isMoving(); }, null, { timeout: 25000, polling: 300 }).catch(() => {});
/** Drags the map with a finger until the point is in the free part of the map (a real pan, never a camera call). */
export async function panTo(p, lng, lat) {
  for (let i = 0; i < 12; i++) {
    await still(p);
    const at = await p.page.evaluate(([lng, lat]) => globalThis.__tripquestMap.project([lng, lat]), [lng, lat]);
    if (at.x > 60 && at.x < 300 && at.y > 330 && at.y < 520) return at;
    const dx = Math.max(-200, Math.min(200, 180 - at.x)), dy = Math.max(-150, Math.min(150, 420 - at.y));
    await drag(p, 190 - dx / 2, 420 - dy / 2, 190 + dx / 2, 420 + dy / 2);
  }
  return p.page.evaluate(([lng, lat]) => globalThis.__tripquestMap.project([lng, lat]), [lng, lat]);
}
async function cdp(p) { return p.cdp ??= await p.context.newCDPSession(p.page); }
async function drag(p, x0, y0, x1, y1) {
  p.drags ??= {}; p.drags[p.step] = (p.drags[p.step] ?? 0) + 1;
  const c = await cdp(p);
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0 }] });
  for (let i = 1; i <= 12; i++) { await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + (x1 - x0) * i / 12, y: y0 + (y1 - y0) * i / 12 }] }); await sleep(16); }
  await sleep(120);
  await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(400);
}
export async function tapAt(p, x, y, after = 700) { await dot(p, { x, y }); await p.page.touchscreen.tap(x, y); count(p); await sleep(after); }
export async function longPress(p, x, y) {
  const c = await cdp(p); await dot(p, { x, y });
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await sleep(750);
  await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  count(p); await sleep(700);
}
/** Places drawn on the map right now: name, class and where they are on screen (only ones a finger can reach). */
export const pois = (p, layers = ['poi']) => p.page.evaluate(layers => { const m = globalThis.__tripquestMap;
  return m.queryRenderedFeatures({ layers: layers.filter(l => m.getLayer(l)) }).filter(f => f.geometry.type === 'Point').map(f => {
    const at = m.project(f.geometry.coordinates); const top = document.elementFromPoint(at.x, at.y);
    return { name: f.properties['name:ko'] ?? f.properties.name, local: f.properties.name, cls: f.properties.class, sub: f.properties.subclass, id: f.properties.id,
      marker: f.properties.marker, stay: f.properties.stay, lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], x: at.x, y: at.y,
      free: top?.tagName === 'CANVAS' }; }); }, layers);
export const session = p => p.page.evaluate(() => JSON.parse(localStorage.getItem('sb-127-auth-token')).access_token);
export async function api(p, path, method = 'GET', body) {
  const r = await fetch('http://127.0.0.1:8100/v1' + path, { method, headers: { Authorization: 'Bearer ' + await session(p), ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); try { return { status: r.status, body: JSON.parse(t) }; } catch { return { status: r.status, body: t }; }
}

// ---- shared beginnings ----
/** A new account (made at the stand-in server: the app itself only makes them with Kakao), signed in by e-mail. */
export async function enter(p, email) {
  const r = await fetch('http://127.0.0.1:54400/auth/v1/signup', { method: 'POST', body: JSON.stringify({ email, password: 'travel-pass-1' }) });
  if (!r.ok) throw Error('signup ' + r.status);
  await p.page.goto(BASE + '/login', { waitUntil: 'domcontentloaded', timeout: 90000 });
  await find(p, '기존 이메일 계정으로 로그인', { timeout: 90000 }); await tap(p, '기존 이메일 계정으로 로그인');
  await type(p, '이메일', email); await type(p, '비밀번호', 'travel-pass-1');
  await tap(p, '로그인', { role: 'button' });
}
/** tutorial: false (the default) signs up someone who has already seen the tutorial, so the plain new-trip guide shows. */
export async function signup(p, email, nickname, gender, { tutorial = false } = {}) {
  step(p, '가입');
  await enter(p, email);
  await p.page.waitForURL(/onboarding/, { timeout: 30000 });
  await type(p, '닉네임', nickname); await tap(p, gender);
  await tap(p, '다음'); await tap(p, '연인', { exact: false }); await tap(p, '다음');
  await tap(p, '이 캐릭터로 할게요');
  await tap(p, '나중에 설정하기'); await tap(p, '친구와 연결하기');
  if (!await sees(p, '친구 코드')) throw Error('no friend code');
  p.code = await p.page.evaluate(() => (document.body.innerText.match(/\b[A-Z0-9]{2,8}-[A-Z0-9]{4}\b/) ?? [])[0]);
  if (!tutorial) await p.page.evaluate(() => { const me = JSON.parse(localStorage.getItem('sb-127-auth-token')).user.id;
    localStorage.setItem('tripquest:offline:tutorial-' + me, JSON.stringify({ v: 1, active: null, runs: { basics: { trip: '', status: 'done', step: 'end', page: 0, reached: 'end' } } })); });
  await tap(p, '지도로 가기');
}
/** One calendar for both days: first the day of leaving, then the day of coming back. */
export async function pickDates(p, start, end) {
  await tap(p, '날짜 고르기');
  for (const iso of [start, end]) {
    const [y, m, d] = iso.split('-').map(Number);
    for (let i = 0; i < 24 && !(await text(p)).includes(`${y}년 ${m}월\n`); i++) {
      await p.page.locator('[aria-label="다음 달"]').tap(); count(p); await sleep(150);
    }
    await tap(p, String(d));
  }
}
export async function makeTrip(p, { name, start, end, friend }) {
  step(p, '여행 생성');
  await p.page.goto(BASE + '/trip/edit', { waitUntil: 'domcontentloaded' });
  await p.page.locator('[placeholder*="오사카"], [placeholder*="비워"]').first().waitFor({ timeout: 30000 });
  await tap(p, '일본'); await tap(p, '오사카');
  await pickDates(p, start, end);
  await type(p, '여행 이름', name);
  if (friend) await tap(p, friend, { role: 'checkbox' });
  await tap(p, '여행 만들기', { after: 1500 });
}
export async function finish(extra = {}) {
  const report = { label: LABEL, results, phones: phones.map(p => ({ name: p.name, taps: p.taps, scrolls: p.scrolls ?? {}, drags: p.drags ?? {}, dialogs: p.dialogs, errors: [...new Set(p.errors)], outside: [...p.outside] })), ...extra };
  for (const p of phones) {
    const video = p.page.video(); await p.context.close();
    if (video) renameSync(await video.path(), join(videos, `${LABEL}-${process.env.RUN ?? 'main'}-${p.name}.webm`));
  }
  await browser.close();
  writeFileSync(join(OUT, `${LABEL}-${process.env.RUN ?? 'main'}.json`), JSON.stringify(report, null, 1));
  console.log(JSON.stringify(report.phones, null, 1));
  if (results.some(r => !r.ok)) process.exitCode = 1;
}
