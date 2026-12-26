// UI tour: every main screen at iPhone widths (SE 375, 15 390, 15 Pro 393, 15 Pro Max 430) and in dark mode,
// with the layout checker (sideways scroll, clipped text, overlapping buttons). Screenshots go to TOUR_DIR.
// Usage: TOUR_DIR=D:/Verification/travel/before node drive.mjs steps/tour.mjs   (fresh localbase: --reset)
import { mkdirSync, writeFileSync } from 'node:fs';
import { people, PASS } from './lib.mjs';

const OUT = process.env.TOUR_DIR ?? 'tour';
const sizes = [[375, 667], [390, 844], [393, 852], [430, 932]];
const report = [];

export default async d => {
  mkdirSync(OUT, { recursive: true });
  const shoot = async (page, name, { dark = true } = {}) => {
    for (const [w, h] of sizes) {
      await page.setViewport({ width: w, height: h, deviceScaleFactor: 1, isMobile: true, hasTouch: false });
      await d.wait(700);
      mkdirSync(`${OUT}/${w}`, { recursive: true });
      await page.screenshot({ path: `${OUT}/${w}/${name}.png` });
      const issues = await d.layout(page);
      if (issues.length) report.push({ screen: name, width: w, issues });
    }
    if (dark) {
      await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
      await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: false });
      await d.wait(900);
      mkdirSync(`${OUT}/dark`, { recursive: true });
      await page.screenshot({ path: `${OUT}/dark/${name}.png` });
      const issues = await d.layout(page);
      if (issues.length) report.push({ screen: name, width: 'dark', issues });
      await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]);
    }
    await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: false });
    await d.wait(300);
  };
  const tab = async (page, name) => { await d.click(page, name, { exact: true }); await d.wait(1200); };

  // Logged out
  const a = await d.user('A');
  await d.go(a, '/');
  await d.wait(2500);
  await shoot(a, '01-login');
  await d.go(a, '/account/signup');
  await d.wait(1500);
  await shoot(a, '02-signup');
  await d.type(a, '이메일', people.A.email);
  await d.type(a, '비밀번호', PASS);
  await d.click(a, '회원가입', { exact: true });
  await a.waitForFunction(() => location.pathname === '/onboarding', { timeout: 20000 });
  await d.wait(1200);
  // Onboarding, one page at a time
  await shoot(a, '03-onboarding-profile');
  await d.type(a, '닉네임', people.A.name);
  await d.click(a, people.A.gender, { exact: true });
  await d.click(a, '다음', { exact: true });
  await d.wait(800);
  await shoot(a, '04-onboarding-style');
  await d.click(a, people.A.style);
  await d.click(a, '다음', { exact: true });
  await d.see(a, '이 캐릭터로 할게요');
  await shoot(a, '05-onboarding-character');
  await d.click(a, '이 캐릭터로 할게요', { exact: true });
  await d.see(a, '친구 코드');
  await shoot(a, '06-onboarding-friend-code');
  await d.click(a, '지도로 가기', { exact: true });
  await d.wait(2000);
  await d.go(a, '/character');
  await d.wait(2000);
  await shoot(a, '07-character-edit');
  // Main map with no trip, then a trip
  await d.go(a, '/');
  await d.wait(2500);
  await shoot(a, '08-map-no-trip');
  await d.go(a, '/trip/edit');
  await d.wait(1500);
  await shoot(a, '09-trip-create');
  await d.type(a, '예: 우리의 첫 오사카', '오사카 UI 점검');
  await d.click(a, '일본', { exact: true });
  await d.wait(400);
  await d.click(a, '오사카', { exact: true });
  const today = new Date().getDate();
  await d.click(a, '시작일');
  await d.click(a, String(today), { exact: true });
  await d.click(a, '종료일');
  await d.click(a, String(today + 2), { exact: true });
  await d.click(a, '저장', { exact: true });
  await d.wait(3500);
  await shoot(a, '10-map-trip');
  // A place by long-press (right click), its detail, a quest there
  await a.mouse.click(195, 330, { button: 'right' });
  await d.wait(1200);
  await shoot(a, '11-place-new', { dark: false });
  await d.type(a, '장소 이름', '강가 벤치');
  await d.click(a, '여행에 추가', { exact: true });
  await d.wait(2500);
  await shoot(a, '12-place-detail');
  await d.click(a, '퀘스트 추가').catch(async () => { await d.click(a, '퀘스트 만들기'); });
  await d.wait(1000);
  await d.type(a, '퀘스트 이름', '벤치에서 사진 찍기');
  // The quick quest sheet keeps the day and the proof under "더 설정하기".
  await d.click(a, '더 설정하기').catch(() => {});
  await d.click(a, 'Day 1 · ');
  await d.click(a, '기록 작성', { exact: true });
  await shoot(a, '13-quest-form', { dark: false });
  await d.click(a, '퀘스트 만들기', { exact: true });
  await d.wait(2000);
  await tab(a, '퀘스트');
  await shoot(a, '14-quests');
  await d.click(a, '기록하고 완료', { exact: true }).catch(() => {});
  await d.wait(2500);
  await shoot(a, '15-record-photo');
  await d.click(a, '나중에 쓰기', { exact: true }).catch(() => {});
  await d.wait(1000);
  await tab(a, '여행 일정');
  await shoot(a, '16-itinerary');
  await tab(a, '친구');
  await shoot(a, '17-friends');
  await d.go(a, '/notifications');
  await d.wait(1500);
  await shoot(a, '18-notifications');
  await d.go(a, '/trips');
  await d.wait(1500);
  await shoot(a, '19-trips');
  await d.go(a, '/');
  await d.wait(2500);
  await tab(a, '마이');
  await shoot(a, '20-me');
  await d.go(a, '/settings');
  await d.wait(1500);
  await shoot(a, '21-settings');
  // Keyboard: a focused field near the bottom of a long form must stay visible.
  await d.go(a, '/trip/edit');
  await d.wait(1500);
  await a.focus('input');
  await shoot(a, '22-form-focused', { dark: false });

  writeFileSync(`${OUT}/layout-report.json`, JSON.stringify(report, null, 2));
  console.log('layout issues', JSON.stringify(report, null, 1).slice(0, 4000));
};
