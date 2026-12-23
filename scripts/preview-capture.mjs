// Captures the real running app (no mock-ups) for review: iPhone-sized screenshots and Playwright videos of two
// test accounts using it together. Runs against the local test stack only (tests/e2e/localbase.mjs + local API),
// so no real account or the live database is touched.
// Usage (stack running, see run-tests.ps1 -E2E):
//   PLAYWRIGHT_BROWSERS_PATH=D:/DevCache/ms-playwright node scripts/preview-capture.mjs http://localhost:8081 D:/Projects/travel-preview
import { chromium } from 'playwright-core';
import { mkdirSync, renameSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const base = process.argv[2] ?? 'http://localhost:8081';
const out = process.argv[3] ?? 'D:/Projects/travel-preview';
const shots = join(out, 'screenshots'), videos = join(out, 'videos'), raw = join(videos, 'raw');
for (const d of [shots, videos, raw]) mkdirSync(d, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
// iPhone 15/16 (393 × 852 points, 3× screen).
const phone = { viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: 'ko-KR',
  timezoneId: 'Asia/Seoul', permissions: ['geolocation'], geolocation: { latitude: 34.6687, longitude: 135.5013 },
  recordVideo: { dir: raw, size: { width: 393, height: 852 } } };
const list = [];
const people = {
  A: { email: `preview.a.${Date.now().toString(36)}@example.test`, name: '하루', gender: '남성', style: '연인', preset: '기본 캐릭터 A' },
  B: { email: `preview.b.${Date.now().toString(36)}@example.test`, name: '봄', gender: '여성', style: '연인', preset: '기본 캐릭터 B' },
};

async function shot(p, name, title) {
  await p.waitForTimeout(900);
  await p.screenshot({ path: join(shots, name + '.png') });
  list.push({ file: name + '.png', title });
  console.log('shot', name);
}
const button = (p, label, exact = true) => p.getByRole('button', { name: label, exact }).or(p.getByRole('tab', { name: label, exact }))
  .or(p.getByRole('radio', { name: label, exact })).or(p.getByRole('checkbox', { name: label, exact })).first();
const click = async (p, label, exact = true) => { await button(p, label, exact).click({ timeout: 20000 }); await p.waitForTimeout(500); };
const fill = (p, label, value) => p.getByLabel(label, { exact: true }).or(p.getByPlaceholder(label)).first().fill(value);
const see = (p, text, timeout = 20000) => p.getByText(text, { exact: false }).first().waitFor({ timeout });

async function join_(who) {
  const ctx = await browser.newContext(phone);
  const p = await ctx.newPage();
  p.on('dialog', d => void d.accept());
  const me = people[who];
  await p.goto(base + '/account/signup', { waitUntil: 'networkidle' });
  await fill(p, '이메일', me.email);
  await fill(p, '비밀번호', 'travel-pass-1');
  if (who === 'A') await shot(p, '01-signup', '회원가입');
  await click(p, '회원가입');
  await p.waitForURL(/onboarding/, { timeout: 30000 });
  await fill(p, '닉네임', me.name);
  await click(p, me.gender);
  if (who === 'A') await shot(p, '02-onboarding', '온보딩 · 닉네임과 성별');
  await click(p, '다음');
  await click(p, me.style, false);
  if (who === 'A') await shot(p, '03-onboarding-style', '온보딩 · 여행 유형');
  await click(p, '다음');
  await see(p, '이 캐릭터로 할게요');
  await click(p, me.preset);
  if (who === 'A') await shot(p, '04-character-create', '캐릭터 생성 (기본 캐릭터 고르기)');
  await click(p, '이 캐릭터로 할게요');
  await see(p, '친구 코드');
  const code = await p.evaluate(() => (document.body.innerText.match(/\b[A-Z0-9]{2,8}-[A-Z0-9]{4}\b/) ?? [])[0]);
  if (who === 'A') await shot(p, '05-onboarding-friend-code', '온보딩 · 내 친구 코드');
  await click(p, '지도로 가기');
  await p.waitForTimeout(2500);
  return { ctx, p, code };
}

const A = await join_('A');
const B = await join_('B');
const a = A.p, b = B.p;
await shot(a, '06-map', '메인 지도 (여행 전)');

// Character customization
await a.goto(base + '/character', { waitUntil: 'networkidle' });
await click(a, '꾸미기 캐릭터');
await click(a, '랜덤 코디', false);
await shot(a, '07-character-customize', '캐릭터 꾸미기');
await click(a, people.A.preset);
await click(a, '저장', false).catch(() => {});
await a.goto(base + '/', { waitUntil: 'networkidle' });

// Friends: A asks, B accepts
await click(a, '친구');
await fill(a, '친구 코드', B.code);
await click(a, '찾기');
await see(a, people.B.name);
await click(a, '친구 요청 보내기', false);
await click(b, '친구');
await see(b, people.A.name);
await shot(b, '08-friend-request', '친구 요청 받기');
await click(b, '수락');
await b.waitForTimeout(1500);
await click(a, '지도');
await click(a, '친구');
await see(a, people.B.name);
await shot(a, '09-friends-list', '친구 목록');

// Trip with B invited
await a.goto(base + '/trip/edit', { waitUntil: 'networkidle' });
await fill(a, '예: 우리의 첫 오사카', '우리의 오사카');
await click(a, '연인');
await click(a, '일본');
await click(a, '오사카');
const today = String(new Date().getDate());
await click(a, '시작일', false);
await click(a, today);
await click(a, '종료일', false);
await click(a, String(Math.min(+today + 3, 28)));
await click(a, people.B.name, false);
await shot(a, '10-trip-invite', '여행 만들기 · 친구 초대');
await click(a, '저장');
await a.waitForTimeout(3000);
await b.goto(base + '/notifications', { waitUntil: 'networkidle' });
await see(b, '우리의 오사카');
await click(b, '우리의 오사카', false).catch(async () => { await b.getByText('우리의 오사카').first().click(); });
await see(b, '참여하기');
await shot(b, '11-trip-invite-received', '여행 초대 받기');
await click(b, '참여하기');
await b.waitForTimeout(3000);

// Together on the map: both share, both nearby in Osaka
await a.goto(base + '/', { waitUntil: 'networkidle' });
await b.goto(base + '/', { waitUntil: 'networkidle' });
await B.ctx.setGeolocation({ latitude: 34.66885, longitude: 135.50150 });
for (const p of [a, b]) {
  await click(p, '여행 일정');
  await click(p, '동의하고 공유 켜기').catch(() => {});
  await click(p, 'GPS 켜기').catch(() => {});
  await p.waitForTimeout(1500);
}
await click(a, '같이 있어요').catch(() => {});
await shot(a, '12-itinerary', '공동 여행 일정');
await click(a, '지도');
await a.waitForTimeout(3000);

// A quest (not tied to a place: a place's quests open only after a real GPS arrival there)
await click(a, '퀘스트');
await click(a, '새 퀘스트', false);
await fill(a, '퀘스트 이름', '강가 벤치에서 쉬어가기');
await click(a, '기록 작성', false).catch(() => {});
await click(a, '장소 없음', false).catch(() => {});
await shot(a, '15-quest-form', '퀘스트 만들기');
await click(a, '퀘스트 만들기');
await a.waitForTimeout(2000);
await click(a, '퀘스트');
await click(a, '진행').catch(() => {});
await shot(a, '16-quests', '퀘스트 목록');
// The quest asks for a record: pressing it opens the record form, saving the record finishes the quest.
await a.getByRole('button', { name: '기록하고 완료', exact: true }).last().click({ timeout: 20000 });
await a.waitForTimeout(1500);
await fill(a, '한 줄 감상', '바람이 좋았다');
await shot(a, '16b-quest-proof', '퀘스트 인증 (기록 남기기)');
await click(a, '기록하고 퀘스트 완료');
await a.waitForTimeout(1500);
await shot(a, '17-quest-complete', '퀘스트 완료 (보상)');
await a.waitForTimeout(4000);
await a.keyboard.press('Escape').catch(() => {});
await click(a, '퀘스트').catch(() => {});
await click(a, '완료').catch(() => {});
await shot(a, '17b-quests-done', '완료한 퀘스트');
await a.getByRole('button', { name: '기록', exact: true }).last().click({ timeout: 20000 });
await a.waitForTimeout(1500);
await fill(a, '한 줄 감상', '강바람이 시원했고 사진이 잘 나왔다');
await shot(a, '18-record-form', '여행 기록 쓰기');
await click(a, '기록 저장');
await a.waitForTimeout(2500);
await click(a, '여행 일정');
await click(a, '추억', false).catch(() => {});
await a.waitForTimeout(1500);
await shot(a, '19-records', '여행 기록 (추억)');
// Both characters on the map (taken late: the vector map needs a while before its first full draw).
await click(a, '지도');
await a.waitForTimeout(2000);
await click(a, '참여자 모두 보기', false).catch(() => {});
await a.waitForTimeout(4000);
await shot(a, '13-map-together', '두 캐릭터가 함께 있는 지도');
// A place picked on the map (long press; right click on the web) and its detail
await a.mouse.click(196, 520, { button: 'right' });
await a.waitForTimeout(1200);
await fill(a, '장소 이름', '강가 벤치');
await click(a, '여행에 추가');
await a.waitForTimeout(3000);
await shot(a, '14-place-detail', '장소 상세');
await a.goto(base + '/', { waitUntil: 'networkidle' });
await click(a, '마이');
await shot(a, '20-mypage', '마이페이지');
await shot(b, '21-partner-map', '상대 화면의 지도');

// Close the contexts so the videos are written, then give them readable names.
const pages = { A: a, B: b };
const names = {};
for (const [who, p] of Object.entries(pages)) names[who] = await p.video().path();
await A.ctx.close(); await B.ctx.close(); await browser.close();
renameSync(names.A, join(videos, 'A-owner-full-journey.webm'));
renameSync(names.B, join(videos, 'B-mate-full-journey.webm'));
for (const f of readdirSync(raw)) console.log('extra video', f);

list.sort((x, y) => x.file.localeCompare(y.file));
const card = s => `<figure><a href="screenshots/${s.file}"><img src="screenshots/${s.file}" loading="lazy" alt="${s.title}"></a><figcaption>${s.title}</figcaption></figure>`;
writeFileSync(join(out, 'index.html'), `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>TripQuest 실제 화면</title><style>
body{font-family:system-ui,'Malgun Gothic',sans-serif;background:#FFF9F1;color:#292B35;margin:0;padding:24px}
h1{margin:0 0 4px}p{color:#6B6E7B;margin:0 0 20px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:20px}
figure{margin:0;background:#fff;border:1px solid #EFE6DA;border-radius:16px;padding:10px}
img{width:100%;border-radius:10px;display:block}figcaption{font-weight:700;margin-top:8px;font-size:14px}
video{width:300px;border-radius:12px;border:1px solid #EFE6DA;background:#000}.v{display:flex;gap:20px;flex-wrap:wrap;margin:8px 0 28px}
</style></head><body><h1>TripQuest 실제 화면</h1>
<p>${new Date().toLocaleString('ko-KR')} · 로컬 테스트 스택에서 실행 중인 앱을 테스트 계정 2개로 캡처 · iPhone 393×852 (3배율)</p>
<h2>동작 영상</h2><div class="v"><div><video src="videos/A-owner-full-journey.webm" controls></video><p>여행장(하루) 화면</p></div>
<div><video src="videos/B-mate-full-journey.webm" controls></video><p>메이트(봄) 화면</p></div></div>
<h2>화면</h2><div class="grid">${list.map(card).join('\n')}</div></body></html>`);
console.log('done', list.length, 'screens');
