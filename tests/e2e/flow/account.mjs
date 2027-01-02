// A forgotten password (mail, link, new password, old one dead) and Kakao (sign in, refuse, add to an existing account).
import * as t from './lib.mjs';
const { check, tap, sees, shot } = t;
const small = process.env.SMALL ? { width: 320, height: 568 } : {};
const a = await t.phone('A', small), b = await t.phone('B', small), k = await t.phone('K', small), API = 'http://127.0.0.1:54400/auth/v1/';
const email = `acc.${Date.now().toString(36)}@example.test`, mail = async () => (await (await fetch(API + 'mail?to=' + email)).json()).link;
const open = async (p, url, text) => { await p.page.goto(url); return sees(p, text, 60000); };
const agree = (p, say) => p.page.getByText(say, { exact: true }).click({ timeout: 20000 });
const fits = p => p.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
try {
  await t.signup(a, email, '하나', '여성'); await t.makeTrip(a, { name: '오사카 여행', start: '2027-01-16', end: '2027-01-18' });
  await Promise.all([
    (async () => {
      await open(b, t.BASE + '/login', '카카오로 시작하기'); check(!(await t.text(b)).includes('회원가입') && !await b.page.locator('input').count(), '첫 화면은 카카오만'); await t.sleep(700); await shot(b, '0-카카오'); check(await fits(b), '카카오 창이 넘치지 않음'); await tap(b, '기존 이메일 계정으로 로그인', { after: 500 }); await sees(b, '다시 만나 반가워요'); check(await sees(b, '비밀번호 찾기'), '로그인 창에 비밀번호 찾기'); await t.sleep(600); await shot(b, '1-로그인'); check(await fits(b), '로그인 창이 넘치지 않음');
      await t.type(b, '이메일', email); await tap(b, '비밀번호 찾기', { after: 1200 }); check(await b.page.locator('input').last().inputValue() === email, '적은 이메일이 이어짐');
      await tap(b, '메일 받기', { after: 800 }); check(await sees(b, '가입된 이메일이라면'), '메일 안내'); check(/초 뒤 다시 보내기/.test(await t.text(b)), '바로 다시 보내기는 막음'); await shot(b, '2-메일');
      const link = await mail(); check(!!link, '메일이 나감');
      check(await open(b, link, '새 비밀번호를 정해요'), '링크 → 새 비밀번호'); check(await sees(b, email), '어느 계정인지 보임'); check(!b.page.url().includes('access_token'), '주소에 로그인 정보가 남지 않음'); await shot(b, '3-새비밀번호');
      await t.type(b, '새 비밀번호', 'travel-pass-1'); await tap(b, '비밀번호 바꾸기', { after: 900 }); check(await sees(b, '지금 쓰는 비밀번호와 같아요'), '같은 비밀번호는 거절');
      await t.type(b, '새 비밀번호', 'travel-pass-2'); await tap(b, '비밀번호 바꾸기', { after: 900 }); check(await sees(b, '비밀번호를 바꿨어요'), '바꿈'); await shot(b, '4-바꿈');
      await tap(b, '여행으로 가기', { after: 500 }); check(await sees(b, '오사카 여행', 30000), '바로 내 여행으로');
      const login = async pw => (await (await fetch(API + 'token?grant_type=password', { method: 'POST', body: JSON.stringify({ email, password: pw }) })).json()).error_code ?? 'ok';
      check(await login('travel-pass-1') === 'invalid_credentials' && await login('travel-pass-2') === 'ok', '옛 비밀번호는 안 되고 새 비밀번호만 됨');
    })(),
    (async () => {
      await open(k, t.BASE + '/account/signup', '카카오로 시작하기'); check(k.page.url().endsWith('/login'), '옛 회원가입 주소 → 로그인'); await tap(k, '카카오로 시작하기', { after: 500 }); await agree(k, 'cancel'); check(await sees(k, '카카오 로그인을 취소했어요', 30000), '취소하면 로그인 창에서 알려 줌'); await shot(k, '5-취소');
      await k.page.reload(); await sees(k, '카카오로 시작하기', 30000); await t.sleep(800); check(!(await t.text(k)).includes('취소했어요'), '새로고침하면 지난 안내는 사라짐');
      await tap(k, '카카오로 시작하기', { after: 500 }); await agree(k, 'agree'); check(await sees(k, '반가워요!', 30000), '카카오 처음: 시작 설정으로'); await t.sleep(700); await shot(k, '6-카카오가입');
    })(),
  ]);
  // A used link, opened by someone signed out.
  const c = await t.phone('C', small); await c.page.route('**/auth/v1/settings', r => r.fulfill({ json: { external: { kakao: false } } }));
  check(await open(c, API + 'verify?type=recovery&token=used&redirect_to=' + encodeURIComponent(t.BASE + '/reset'), '링크를 쓸 수 없어요'), '이미 쓴 링크: 다시 받기'); await shot(c, '7-만료');
  await open(c, t.BASE + '/login', '다시 만나 반가워요'); await t.sleep(1500); check(!(await t.text(c)).includes('카카오'), '서버에서 카카오가 꺼져 있으면 이메일 창이 바로 나옴');
  // The server may send a mail's link to the front page instead.
  await fetch(API + 'recover?redirect_to=' + encodeURIComponent(t.BASE + '/'), { method: 'POST', body: JSON.stringify({ email }) });
  check(await open(c, await mail(), '새 비밀번호를 정해요'), '첫 화면으로 온 링크도 새 비밀번호로');
  // Signing in by e-mail asks to add Kakao: later, then yes, and never again.
  const e = await t.phone('E', small), byMail = async () => { await open(e, t.BASE + '/login', '카카오로 시작하기'); await tap(e, '기존 이메일 계정으로 로그인', { after: 400 }); await t.type(e, '이메일', email); await t.type(e, '비밀번호', 'travel-pass-2'); await tap(e, '로그인', { role: 'button', after: 500 }); };
  const leave = async () => { await open(e, t.BASE + '/settings', '로그아웃'); await tap(e, '로그아웃', { after: 2000 }); };
  await byMail(); check(await sees(e, '카카오를 연결해 주세요', 20000), '이메일로 들어오면 카카오 연결 안내'); check(await sees(e, '카카오 연결하기'), '안내에 연결 단추'); await t.sleep(600); await shot(e, '안내'); check(await fits(e), '안내가 넘치지 않음');
  await tap(e, '나중에 할게요', { after: 500 }); check(await sees(e, '오사카 여행', 30000), '나중에 → 내 여행'); await leave();
  await open(b, t.BASE + '/settings', '카카오 연결하기'); await t.sleep(500); await shot(b, '8-연결'); await tap(b, '카카오 연결하기', { after: 500 }); await agree(b, 'agree'); check(await sees(b, '카카오 계정이 연결되어 있어요', 30000), '기존 계정에 카카오 연결'); await shot(b, '9-연결됨');
  await b.page.goto(t.BASE + '/'); check(await sees(b, '오사카 여행', 30000), '연결해도 여행 그대로');
  await byMail(); check(await sees(e, '오사카 여행', 30000) && !(await t.text(e)).includes('연결해 주세요'), '연결한 계정에는 안내 없음');
  for (const p of [a, b, c, e, k]) check(!p.errors.some(e => /pageerror/.test(e)), p.name + ' 화면 오류 없음', p.errors.filter(e => /pageerror/.test(e)).join('|'));
} catch (e) { check(false, '시나리오 중단', e.message.slice(0, 700)); for (const p of [b, k]) await shot(p, 'STOP'); }
await t.finish();
