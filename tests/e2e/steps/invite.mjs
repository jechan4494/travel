// Trip invite codes against the real stack (local FastAPI + PostgreSQL policies): 4 accounts.
// A owns the trip; B asks with an approval code and is approved; C asks and is declined; A switches to a
// "join at once" code, which stops the old one; D joins with it at once; A turns codes off and C is still out.
import { signup, onboard, expect, api, json, until } from './lib.mjs';

const CODE = /\b[A-Z]{2,6}-[2-9A-Za-z]{6}\b/;
export default async d => {
  for (const who of ['A', 'B', 'C', 'D']) {
    await signup(d, who);
    await onboard(d, who);
    await d.click(await d.user(who), '지도로 가기', { exact: true });
  }
  const [a, b, c, dd] = await Promise.all(['A', 'B', 'C', 'D'].map(w => d.user(w)));
  const dialogs = who => d.errorsOf(who).filter(e => e.startsWith('dialog: '));
  const memberOf = async (p, trip) => (json(await api(p, '/trips')) ?? []).some(t => t.id === trip);

  // ---- A makes a trip on their own (no friends picked)
  await d.go(a, '/trip/edit');
  await d.type(a, '예: 우리의 첫 오사카', '초대 E2E 여행');
  await d.click(a, '연인', { exact: true });
  await d.click(a, '일본', { exact: true });
  await d.wait(500);
  await d.click(a, '오사카', { exact: true });
  const today = String(new Date().getDate());
  await d.click(a, '시작일');
  await d.click(a, today, { exact: true });
  await d.click(a, '종료일');
  await d.click(a, today, { exact: true });
  await d.click(a, '저장', { exact: true });
  const trip = await until(async () => (json(await api(a, '/trips')) ?? []).find(t => t.name === '초대 E2E 여행')?.id);
  expect(!!trip, 'A created the trip');

  // ---- A makes an approval code
  await d.go(a, '/');
  await d.click(a, '여행 일정', { exact: true });
  await d.see(a, '함께 갈 사람을 초대해요');
  await d.click(a, '초대 코드 만들기', { exact: true });
  await d.see(a, '내가 승인해야 들어와요');
  const code1 = (await d.text(a)).match(CODE)?.[0];
  expect(!!code1, 'an approval code is shown once', code1);
  await d.shot(a, 'I1-A-code');

  // ---- A opens their own link: already a member, nothing is used up
  await d.go(a, '/join?code=' + code1);
  await d.see(a, '여행 열기');
  expect(true, 'the owner opening their own code is told they are already in');

  // ---- B and C ask to join
  for (const [who, p] of [['B', b], ['C', c]]) {
    await d.go(p, '/join?code=' + code1);
    await d.see(p, '초대 E2E 여행');
    await d.see(p, '이 여행은 여행장이 승인해야 들어갈 수 있어요');
    await d.shot(p, `I2-${who}-invite`);
    await d.click(p, '참여 요청하기', { exact: true });
    await until(async () => dialogs(who).length ? true : null, 10000, 250).then(() => {});
    expect(!(await memberOf(p, trip)), `${who} is not a member before approval`);
    const snap = await api(p, `/trips/${trip}/snapshot`);
    expect(snap.status === 403, `${who} cannot read the trip while waiting`, snap.status);
  }

  // ---- A sees both requests and approves B, declines C
  await d.go(a, '/');
  await d.click(a, '여행 일정', { exact: true });
  await d.see(a, '참여 요청 2건', 30000);
  await d.shot(a, 'I3-A-requests');
  const order = async () => { const t = await d.text(a); return t.indexOf('혜지') < t.indexOf('밖사람') ? ['B', 'C'] : ['C', 'B']; };
  await d.click(a, '승인', { exact: true, nth: (await order()).indexOf('B') });
  expect(await until(() => memberOf(b, trip), 15000), 'B is a member after approval');
  await d.see(a, '참여 요청 1건', 15000);
  await d.click(a, '거절', { exact: true });
  await d.wait(2500);
  expect(!(await memberOf(c, trip)), 'C is not a member after being declined');
  expect((await api(b, `/trips/${trip}/snapshot`)).status === 200, 'B can read the trip');
  expect((await api(c, `/trips/${trip}/snapshot`)).status === 403, 'C still cannot read the trip');

  // ---- A switches to "join at once": a new code, and the old one stops
  await d.click(a, '승인 후 참여', { exact: true });
  await d.click(a, '새 코드 만들기 (이전 코드 중지)', { exact: true });
  await d.see(a, '열면 바로 들어와요');
  const code2 = (await d.text(a)).match(CODE)?.[0];
  expect(!!code2 && code2 !== code1, 'a new code replaces the old one', code2);
  const old = await api(dd, '/codes/join', 'POST', { code: code1 });
  expect(!(await memberOf(dd, trip)), 'the old code no longer lets anyone in', old.status + ' ' + old.body);

  // ---- D joins with the new code at once
  await d.go(dd, '/join?code=' + code2);
  await d.see(dd, '초대 E2E 여행');
  await d.shot(dd, 'I4-D-invite');
  await d.click(dd, '참여하기', { exact: true });
  expect(await until(() => memberOf(dd, trip), 15000), 'D joins at once with a "join at once" code');

  // ---- A turns codes off; C tries the new code and stays out
  await d.click(a, '초대 코드 중지', { exact: true });
  await d.wait(2000);
  const off = await api(c, '/codes/join', 'POST', { code: code2 });
  expect(!(await memberOf(c, trip)), 'a turned-off code lets no one in', off.status + ' ' + off.body);

  // ---- Everyone sees the same three members
  const snap = json(await api(a, `/trips/${trip}/snapshot`));
  expect(snap?.members?.length === 3, 'the trip has A, B and D', snap?.members?.length);
  await d.go(b, '/');
  await d.click(b, '여행 일정', { exact: true });
  await d.see(b, '함께하는 사람 3명', 20000);
  await d.shot(b, 'I5-B-members');
  expect(true, 'B sees three travellers');
  for (const who of ['A', 'B', 'C', 'D']) console.log(`[${who} dialogs/errors]`, d.errorsOf(who).slice(0, 8));
};
