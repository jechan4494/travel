// When something cannot be loaded: it says so truthfully, offers another try, and the retry works. SMALL=1 for 320 × 568.
import * as t from './lib.mjs';
const { check, sees, shot, tap } = t;
const a = await t.phone('A', process.env.SMALL ? { width: 320, height: 568 } : {});
const broken = async (url, status) => a.page.route(url, r => status ? r.fulfill({ status, contentType: 'application/json', body: '{"detail":"x"}' }) : r.abort());
try {
  await t.signup(a, `fa.${Date.now().toString(36)}@example.test`, '찬이', '남성');
  for (const [name, path, url, title] of [['알림', '/notifications', '**/v1/notifications*', '알림을 불러오지 못했어요'], ['여행-목록', '/trips', '**/v1/trips', '여행 목록을 불러오지 못했어요'],
    ['초대', '/invite?code=ABCDEFGHJK', '**/v1/codes/preview', '초대를 불러오지 못했어요']]) {
    await broken(url, 0); await a.page.goto(t.BASE + path); await a.page.reload();
    const said = await sees(a, title, 25000), text = await t.text(a); check(said, `${name}: 실패를 알림`); check(!/더 이상 쓸 수 없어요|서버 업데이트/.test(text), `${name}: 연결 문제를 다른 이유로 말하지 않음`); await shot(a, name + '-실패');
    await a.page.unroute(url); await tap(a, '다시 시도', { after: 1500 }); check(!(await t.text(a)).includes(title), `${name}: 다시 시도하면 열림`); await shot(a, name + '-복구');
  }
  check(!a.errors.some(e => /pageerror/.test(e)), '화면 오류 없음', a.errors.filter(e => /pageerror/.test(e)).join('|'));
} catch (e) { check(false, '시나리오 중단', e.message.slice(0, 500)); await shot(a, 'STOP'); }
await t.finish();
