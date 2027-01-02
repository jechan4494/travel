// The door to the app and the bottom menu: what someone who is not signed in sees, signing in, and moving between tabs.
import * as t from './lib.mjs';
const { check, tap, sees, shot } = t;
const small = process.env.SMALL ? { width: 320, height: 568 } : {};
const a = await t.phone('A', small), g = await t.phone('G', small);
const fits = p => p.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
const marker = p => p.page.evaluate(() => { const bar = document.querySelector('[data-testid=tab-bar] > div'), m = bar.children[0].getBoundingClientRect(), on = bar.querySelector('[aria-selected=true]').getBoundingClientRect(); return Math.round(m.x - on.x); });
try {
  const email = `door.${Date.now().toString(36)}@example.test`; await t.signup(a, email, '하나', '여성');
  await t.makeTrip(a, { name: '오사카 여행', start: '2027-01-16', end: '2027-01-18' }); await sees(a, '묵을곳 정하기', 20000);
  // Someone new: the door opens by itself, once.
  await g.page.goto(t.BASE + '/'); check(await sees(g, '다시 만나 반가워요', 60000), '로그인 안 한 사람: 로그인 창이 바로 열림'); await t.sleep(900); await shot(g, '로그인'); check(await fits(g), '로그인 창이 넘치지 않음');
  await tap(g, '닫기', { after: 1500 }); check(!(await t.text(g)).includes('다시 만나 반가워요') && (await t.text(g)).includes('함께하는 여행을 시작해요'), '닫으면 지도 둘러보기'); await shot(g, '둘러보기');
  await tap(g, '함께하는 여행을 시작해요', { exact: false, after: 900 }); await shot(g, '둘러보기-시작'); await tap(g, '회원가입', { after: 1200 }); check(await sees(g, '여행을 시작해요'), '회원가입 창'); await t.type(g, '비밀번호', 'abc'); check(await sees(g, '5자 더 필요해요', 3000), '모자란 글자 수를 바로 알려 줌'); await shot(g, '회원가입');
  await g.page.locator('[role=link][aria-label="로그인"]').tap(); await sees(g, '다시 만나 반가워요'); await t.sleep(600);
  await t.type(g, '이메일', email); const field = await t.type(g, '비밀번호', 'wrong-pass-1'); await tap(g, '비밀번호 보기'); check(await field.getAttribute('type') !== 'password', '비밀번호 보기'); await tap(g, '비밀번호 가리기');
  await tap(g, '로그인', { role: 'button', after: 1500 }); const said = await g.page.locator('[role=alert]').first().innerText(); check(said.length > 5, '틀린 비밀번호: 이유를 말함', said); await shot(g, '로그인-틀림');
  await field.fill('travel-pass-1'); await field.press('Enter'); check(await sees(g, '오사카 여행', 30000), '엔터로 로그인 → 내 여행 지도'); await sees(g, '묵을곳 정하기', 20000);
  // The bottom menu.
  for (const name of ['여행 일정', '퀘스트', '친구', '마이', '지도']) { await tap(a, name, { role: 'tab', after: 1100 }); const off = await marker(a); check(Math.abs(off) <= 1, `${name}: 표시가 그 자리로 이동`, off); await shot(a, '탭-' + name.replace(' ', '')); }
  const sizes = await a.page.evaluate(() => [...document.querySelectorAll('[role=tab]')].filter(e => e.closest('[data-testid=tab-bar]')).map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; })); check(sizes.length === 5 && sizes.every(([w, h]) => w >= 44 && h >= 44), '메뉴 단추는 모두 44 이상', JSON.stringify(sizes)); check(await fits(a), '메뉴가 넘치지 않음');
  await a.page.goto(t.BASE + '/?time=day'); await sees(a, '묵을곳 정하기', 30000); await t.still(a); await t.sleep(1500); await shot(a, '낮-지도'); await tap(a, '나중에', { after: 900 }); await tap(a, '장소 고르기', { after: 1500 }).catch(() => {}); await shot(a, '고르기');
  await g.page.emulateMedia({ colorScheme: 'dark' }); await g.page.goto(t.BASE + '/settings'); await t.sleep(1500); await shot(g, '설정-어두움'); await tap(g, '로그아웃', { after: 2500 }); await g.page.goto(t.BASE + '/login'); await sees(g, '다시 만나 반가워요'); await t.sleep(900); await shot(g, '로그인-어두움');
  for (const p of [a, g]) check(!p.errors.some(e => /pageerror/.test(e)), p.name + ' 화면 오류 없음', p.errors.filter(e => /pageerror/.test(e)).join('|'));
} catch (e) { check(false, '시나리오 중단', e.message.slice(0, 700)); await shot(a, 'STOP'); await shot(g, 'STOP'); }
await t.finish();
