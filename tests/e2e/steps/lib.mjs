export const people = {
  A: { email: 'chan.e2e@example.test', name: '찬이', gender: '남성', style: '연인' },
  B: { email: 'hyeji.e2e@example.test', name: '혜지', gender: '여성', style: '연인' },
  C: { email: 'outsider.e2e@example.test', name: '밖사람', gender: '선택 안 함', style: '혼자' },
};
export const PASS = 'travel-pass-1';
export async function signup(d, who) {
  const p = await d.user(who);
  await d.go(p, '/account/signup');
  await d.type(p, '이메일', people[who].email);
  await d.type(p, '비밀번호', PASS);
  await d.click(p, '회원가입', { exact: true });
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
