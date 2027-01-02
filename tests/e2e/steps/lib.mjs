export const people = {
  A: { email: 'chan.e2e@example.test', name: '찬이', gender: '남성', style: '연인' },
  B: { email: 'hyeji.e2e@example.test', name: '혜지', gender: '여성', style: '연인' },
  C: { email: 'outsider.e2e@example.test', name: '밖사람', gender: '선택 안 함', style: '혼자' },
  D: { email: 'fourth.e2e@example.test', name: '넷째', gender: '여성', style: '친구' },
};
/** A check that fails the scenario (drive.mjs exits 1) instead of only printing. */
export function expect(ok, what, detail = '') {
  if (!ok) throw new Error('EXPECTED: ' + what + (detail ? ' — ' + String(detail).slice(0, 400) : ''));
  console.log('PASS', what);
}
/** The signed-in user's API (the local FastAPI on 8100). */
export const api = (p, path, method = 'GET', body) => p.evaluate(async (path, method, body) => {
  const t = JSON.parse(localStorage.getItem('sb-127-auth-token')).access_token;
  const r = await fetch('http://127.0.0.1:8100/v1' + path, { method, headers: { Authorization: 'Bearer ' + t,
    ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.text() };
}, path, method, body);
export const json = r => { try { return JSON.parse(r.body); } catch { return null; } };
/** Polls until fn() is truthy (realtime or polling may take a few seconds). */
export async function until(fn, ms = 20000, step = 1000) {
  const end = Date.now() + ms;
  for (;;) { const v = await fn(); if (v || Date.now() > end) return v; await new Promise(r => setTimeout(r, step)); }
}
export const PASS = 'travel-pass-1';
/** The account is made at the stand-in server (the app itself only makes them with Kakao), then signed in by e-mail. */
export async function signup(d, who) {
  const p = await d.user(who);
  const r = await fetch('http://127.0.0.1:54400/auth/v1/signup', { method: 'POST', body: JSON.stringify({ email: people[who].email, password: PASS }) });
  if (!r.ok) throw new Error('signup ' + r.status);
  await d.go(p, '/login');
  await d.click(p, '기존 이메일 계정으로 로그인', { exact: true });
  await d.type(p, '이메일', people[who].email);
  await d.type(p, '비밀번호', PASS);
  await d.click(p, '로그인', { exact: true });
  await p.waitForFunction(() => location.pathname === "/onboarding", { timeout: 20000 });
  return p;
}
export async function onboard(d, who) {
  const p = await d.user(who);
  if (!p.url().endsWith('/onboarding')) await d.go(p, '/onboarding');
  await d.type(p, '닉네임', people[who].name);
  await d.click(p, people[who].gender, { exact: true });
  await d.shot(p, `02-${who}-onboard-0`);
  await d.click(p, '다음', { exact: true });
  await d.click(p, people[who].style);
  await d.click(p, '다음', { exact: true });
  await d.see(p, '이 캐릭터로 할게요');
  await d.shot(p, `02-${who}-onboard-character`);
  await d.click(p, '이 캐릭터로 할게요', { exact: true });
  await d.see(p, '친구 코드');
  const code = await p.evaluate(() => (document.body.innerText.match(/\b[A-Z0-9]{2,8}-[A-Z0-9]{4}\b/) ?? [])[0]);
  await d.shot(p, `02-${who}-onboard-code`);
  return { p, code };
}
