// Signing up on a brand-new browser while the profile answers at different moments: the next screen must always appear.
import * as t from './lib.mjs';
const waits = (process.env.WAITS ?? '0,20,40,60,90,140,250,500').split(',').map(Number);
await Promise.all([0, 1].map(async lane => { for (const [i, wait] of waits.entries()) { if (i % 2 !== lane) continue;
  const p = await t.phone('P' + wait, { video: false });
  if (wait >= 0) await p.page.route('**/v1/me', async r => { await t.sleep(wait); await r.continue().catch(() => {}); });
  // Everything but the first page and its main script comes late, as on a slow connection.
  if (process.env.SLOW) await p.page.route(u => u.origin === new URL(t.BASE).origin && !/\/account|entry-|__common|metro-runtime|_layout/.test(u.pathname), async r => { await t.sleep(+process.env.SLOW); await r.continue().catch(() => {}); });
  await p.page.goto(t.BASE + '/account/signup', { waitUntil: 'domcontentloaded' }); await p.page.locator('input').first().waitFor({ timeout: 60000 });
  await t.type(p, '이메일', `fr${wait}.${Date.now().toString(36)}@example.test`); await t.type(p, '비밀번호', 'travel-pass-1'); await t.tap(p, '회원가입');
  const ok = await t.sees(p, '반가워요!', 12000); if (!ok) await t.shot(p, 'blank');
  const dom = ok ? '' : await p.page.evaluate(() => location.pathname + ' ' + [...document.querySelectorAll('#root *')].slice(0, 60).map(e => { const s = getComputedStyle(e), r = e.getBoundingClientRect(); return `${e.tagName}${s.display === 'none' ? '!none' : ''}${s.opacity !== '1' ? '!o' + s.opacity : ''} ${Math.round(r.width)}x${Math.round(r.height)}@${Math.round(r.y)}`; }).join(' > '));
  t.check(ok, `프로필 응답 +${wait}ms`, dom); if (!ok) console.log('DOM', dom, (await t.text(p)).slice(0, 100), p.errors.join('|').slice(0, 300)); await p.context.close();
} }));
await t.finish();
