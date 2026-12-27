// Multi-session browser driver: one isolated browser context (own cookies/localStorage) per user.
// Usage: node drive.mjs <steps.mjs> — steps module exports default async ({ user, ... }) => {}
import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'node:fs';

const SHOTS = process.env.SHOTS ?? new URL('./shots', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1');
const BASE = process.env.BASE ?? 'http://localhost:8081';
mkdirSync(SHOTS, { recursive: true });
const browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9333', defaultViewport: null });
const known = {};
// Pages left over from an earlier run keep polling with dead sessions: start clean.
for (const ctx of browser.browserContexts()) if (ctx !== browser.defaultBrowserContext()) await ctx.close().catch(() => {});
const errors = {};

export async function user(name) {
  // Contexts live as long as this process: run a whole scenario in one script.
  let ctx = known[name];
  if (!ctx) { ctx = await browser.createBrowserContext(); known[name] = ctx; }
  let [page] = await ctx.pages();
  if (!page) page = await ctx.newPage();
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: false });
  if (!page.__wired) {
    page.__wired = true;
    // Every person holds their own phone: each page behaves as focused and visible (geolocation, timers).
    const cdp = await page.createCDPSession();
    await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => {});
    await cdp.send('Page.setWebLifecycleState', { state: 'active' }).catch(() => {});
    page.on('pageerror', e => (errors[name] ??= []).push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error') (errors[name] ??= []).push('console: ' + m.text().slice(0, 300)); });
    page.on('response', r => { if (r.status() >= 400 && !r.url().includes('favicon')) (errors[name] ??= []).push(`http ${r.status()} ${r.request().method()} ${r.url().replace(/\?.*$/, '').slice(0, 120)}`); });
    // The app's own popup (src/components/DialogHost.tsx): noted and accepted, as native dialogs used to be.
    await page.exposeFunction('__saidDialog', words => { (errors[name] ??= []).push('dialog: ' + words); }).catch(() => {});
    await page.evaluateOnNewDocument(() => {
      let last = null;
      setInterval(() => {
        const box = document.querySelector('[data-testid="app-dialog"]');
        if (!box || box === last) return;
        last = box;
        globalThis.__saidDialog(box.innerText);
        setTimeout(() => box.querySelector('[data-testid="app-dialog-ok"]')?.click(), 500);
      }, 200);
    });
    page.on('dialog', d => { (errors[name] ??= []).push('dialog: ' + d.message()); void d.accept(); });
  }
  const ctxGrant = ctx;
  await ctxGrant.overridePermissions(BASE, ['geolocation', 'clipboard-read', 'clipboard-write', 'notifications']).catch(() => {});
  return page;
}
export const go = (page, path) => page.goto(BASE + path, { waitUntil: 'networkidle2', timeout: 60000 }).catch(() => {});
export const wait = ms => new Promise(r => setTimeout(r, ms));

/** Visible text of the page, compacted. */
export async function text(page) {
  return page.evaluate(() => document.body.innerText.replace(/\n{2,}/g, '\n'));
}
/** Click the innermost visible element whose text or aria-label equals/contains `label`. */
export async function click(page, label, { exact = false, nth = 0, timeout = 15000 } = {}) {
  const until = Date.now() + timeout;
  while (Date.now() < until) {
    const ok = await page.evaluate((label, exact, nth) => {
      const visible = el => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el);
        return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && r.bottom > 0 && r.top < innerHeight * 3; };
      const match = el => {
        const t = (el.getAttribute('aria-label') ?? '').trim();
        const inner = (el.innerText ?? '').trim();
        return exact ? (t === label || inner === label) : (t.includes(label) || inner.includes(label));
      };
      const all = [...document.querySelectorAll('[role=button],[role=link],[role=tab],[role=switch],[role=checkbox],[role=radio],[role=menuitem],button,a,[tabindex]')]
        .filter(el => visible(el) && match(el) && el.getAttribute('aria-disabled') !== 'true');
      // innermost: drop elements that contain another match
      const inner = all.filter(el => !all.some(o => o !== el && el.contains(o)));
      const el = inner[nth];
      if (!el) return false;
      el.scrollIntoView({ block: 'center' });
      el.click();
      return true;
    }, label, exact, nth);
    if (ok) { await wait(400); return true; }
    await wait(300);
  }
  throw new Error(`click: no "${label}" — ${await state(page)}`);
}
/** Type into the input whose placeholder or aria-label contains `label`. */
export async function type(page, label, value, { clear = true } = {}) {
  const handle = await page.waitForFunction(label => [...document.querySelectorAll('input,textarea')]
    .find(el => (el.placeholder ?? '').includes(label) || (el.getAttribute('aria-label') ?? '').includes(label)), { timeout: 15000 }, label)
    .catch(() => { throw new Error(`type: no input "${label}"`); });
  const el = handle.asElement();
  await el.click({ clickCount: 3 });
  if (clear) await page.keyboard.press('Backspace');
  await el.type(value, { delay: 5 });
}
export async function state(page) {
  return page.evaluate(() => JSON.stringify({
    inputs: [...document.querySelectorAll('input,textarea')].map(i => [i.placeholder || i.getAttribute('aria-label'), i.value]),
    buttons: [...document.querySelectorAll('[role=button]')].map(b => (b.innerText || b.getAttribute('aria-label') || '').slice(0, 30) + (b.getAttribute('aria-disabled') === 'true' ? '(off)' : '')),
  }));
}
export async function see(page, words, timeout = 20000) {
  const list = Array.isArray(words) ? words : [words];
  try {
    await page.waitForFunction(list => list.every(w => document.body.innerText.includes(w)), { timeout, polling: 300 }, list);
    return true;
  } catch { throw new Error(`see: missing ${JSON.stringify(list)} — page shows:\n${(await text(page)).slice(0, 1500)}`); }
}
export async function shot(page, name) {
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
  return `${SHOTS}/${name}.png`;
}
/** Report layout problems: horizontal overflow, text clipped by its box, overlapping buttons. */
export async function layout(page) {
  return page.evaluate(() => {
    const out = [];
    if (document.documentElement.scrollWidth > innerWidth + 1) out.push(`page scrolls sideways: ${document.documentElement.scrollWidth}px`);
    const buttons = [...document.querySelectorAll('[role=button]')].filter(b => { const r = b.getBoundingClientRect(); return r.width && r.height && r.top < innerHeight && r.bottom > 0; });
    for (const el of document.querySelectorAll('div[dir=auto], span')) {
      const r = el.getBoundingClientRect();
      if (!r.width || r.top > innerHeight || r.bottom < 0) continue;
      if (el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflow === 'hidden' && !getComputedStyle(el).textOverflow.includes('ellipsis') && el.innerText.trim())
        out.push('clipped text: ' + el.innerText.trim().slice(0, 40));
      if (r.right > innerWidth + 1 && el.innerText.trim()) out.push('off-screen right: ' + el.innerText.trim().slice(0, 40));
    }
    for (let i = 0; i < buttons.length; i++) for (let j = i + 1; j < buttons.length; j++) {
      const a = buttons[i].getBoundingClientRect(), b = buttons[j].getBoundingClientRect();
      if (buttons[i].contains(buttons[j]) || buttons[j].contains(buttons[i])) continue;
      const x = Math.min(a.right, b.right) - Math.max(a.left, b.left), y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (x > 6 && y > 6) out.push(`buttons overlap: "${(buttons[i].innerText || buttons[i].getAttribute('aria-label') || '').slice(0, 20)}" × "${(buttons[j].innerText || buttons[j].getAttribute('aria-label') || '').slice(0, 20)}"`);
    }
    return [...new Set(out)].slice(0, 15);
  });
}
export async function geo(page, lat, lng) {
  await page.setGeolocation({ latitude: lat, longitude: lng, accuracy: 10 });
}
export function errorsOf(name) { const e = errors[name] ?? []; errors[name] = []; return e.filter(x => !/favicon|DevTools|Download the React DevTools|ResizeObserver/.test(x)); }

const steps = process.argv[2];
if (steps) {
  const mod = await import(new URL(steps, 'file:///' + process.cwd().replace(/\\/g, '/') + '/').href);
  try { await mod.default({ state, user, go, wait, text, click, type, see, shot, layout, geo, errorsOf, browser }); }
  catch (e) { console.error('STEP FAILED:', e.message); process.exitCode = 1; }
  finally { for (const [k, v] of Object.entries(errors)) if (v.length) console.log(`[${k} errors]`, v.slice(0, 20)); browser.disconnect(); }
}
