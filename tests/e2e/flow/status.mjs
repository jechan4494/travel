// The developer screen: right about the connections, and free of personal data.
import * as t from './lib.mjs';
const { check, sees, shot, api } = t;
const a = await t.phone('A', process.env.SMALL ? { width: 320, height: 568 } : {});
try {
  const mail = `st.${Date.now().toString(36)}@example.test`; await t.signup(a, mail, '찬이비밀', '남성');
  const day = n => new Date(Date.now() + 9 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
  const trip = (await api(a, '/trips', 'POST', { name: '진단비밀여행', country: '일본', city: '오사카', start_date: day(0), end_date: day(1), timezone: 'Asia/Tokyo', relation: 'solo' })).body;
  await a.page.goto(t.BASE + '/'); await sees(a, '진단비밀여행', 25000); await t.sleep(2500);
  await a.page.route('**/v1/notifications*', r => r.fulfill({ status: 503, contentType: 'application/json', body: '{"detail":"x"}' }));
  await a.page.goto(t.BASE + '/dev/status'); await sees(a, '여행 ID', 25000); await t.sleep(6000);
  const text = await t.text(a); await shot(a, '진단');
  check(text.includes(trip.id), '현재 여행 ID'); check(/멤버\s*1명/.test(text), '멤버 수'); check(/여행 채널\s*구독 중/.test(text), 'Realtime 구독 상태'); check(/마지막 동기화\s*\d+초 전/.test(text), '마지막 동기화'); check(/API 서버\s*응답 \d+ms/.test(text), 'API 연결');
  const token = await a.page.evaluate(() => JSON.parse(localStorage.getItem('sb-127-auth-token')).access_token);
  check(![mail, '찬이비밀', '진단비밀여행', token.slice(0, 20), 'eyJ', 'sb_'].some(x => text.includes(x)), '이름·이메일·토큰·키가 없음');
  await a.context.setOffline(true); check(await sees(a, '끊김', 9000), '오프라인 표시'); await a.context.setOffline(false); check(await sees(a, '연결됨', 9000), '다시 연결 표시');
} catch (e) { check(false, '시나리오 중단', e.message.slice(0, 500)); await shot(a, 'STOP'); }
await t.finish();
