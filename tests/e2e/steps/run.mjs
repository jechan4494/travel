import { signup, onboard, expect, json, until } from './lib.mjs';
export default async d => {
  const codes = {};
  for (const who of ['A', 'B', 'C']) {
    await signup(d, who);
    const { code } = await onboard(d, who);
    codes[who] = code;
    await d.click(await d.user(who), '지도로 가기', { exact: true });
  }
  console.log('codes', codes);
  expect(Object.values(codes).every(Boolean) && new Set(Object.values(codes)).size === 3, 'each account has its own friend code', JSON.stringify(codes));
  // ---- friends: A finds B by code and sends a request; B accepts
  const a = await d.user('A'), b = await d.user('B'), c = await d.user('C');
  await d.click(a, '친구', { exact: true });
  await d.wait(1000);
  await d.shot(a, '04-A-friends');
  await d.type(a, '친구 코드', codes.B);
  await d.click(a, '찾기', { exact: true });
  await d.see(a, '혜지');
  await d.click(a, '친구 요청 보내기');
  await d.wait(1500);
  await d.shot(a, '04-A-request-sent');
  console.log('A after request:', (await d.text(a)).slice(0, 400).replace(/\n/g, ' | '));
  await d.click(b, '친구', { exact: true });
  await d.see(b, '찬이');
  await d.shot(b, '04-B-request-received');
  await d.click(b, '수락', { exact: true });
  await d.see(b, '찬이님과 친구가 되었어요').catch(e => console.log('toast?', e.message.slice(0, 200)));
  await d.wait(1500);
  await d.shot(b, '04-B-friends');
  console.log('B friends:', (await d.text(b)).slice(0, 500).replace(/\n/g, ' | '));
  await d.wait(3000);
  console.log('A friends:', (await d.text(a)).slice(0, 500).replace(/\n/g, ' | '));
  console.log('layout A', await d.layout(a), 'B', await d.layout(b));
  // ---- A creates a trip with B invited
  await d.go(a, '/trip/edit');
  await d.type(a, '예: 우리의 첫 오사카', '오사카 E2E 여행');
  await d.click(a, '연인', { exact: true });
  await d.click(a, '일본', { exact: true });
  await d.wait(500);
  console.log(await d.state(a));
  await d.click(a, '오사카', { exact: true });
  const today = new Date().getDate();
  await d.click(a, '시작일');
  await d.click(a, String(today), { exact: true });
  await d.click(a, '종료일');
  await d.click(a, String(today + 3), { exact: true });
  await d.click(a, '혜지', { exact: true });
  await d.shot(a, '05-A-trip-form');
  console.log('form', await d.state(a));
  await d.click(a, '저장', { exact: true });
  await d.wait(3000);
  await d.shot(a, '05-A-after-save');
  console.log('A after save', a.url(), (await d.text(a)).slice(0, 500).replace(/\n/g, ' | '));
  // ---- B gets the invitation
  await d.wait(3000);
  await d.go(b, '/notifications');
  await d.see(b, '오사카 E2E 여행');
  await d.shot(b, '06-B-notifications');
  console.log('B notifications', (await d.text(b)).slice(0, 500).replace(/\n/g, ' | '));
  await d.click(b, '오사카 E2E 여행');
  await d.wait(2000);
  await d.shot(b, '06-B-invite');
  console.log('B invite', b.url(), (await d.text(b)).slice(0, 500).replace(/\n/g, ' | '));
  await d.click(b, '참여하기', { exact: true });
  await d.wait(3000);
  await d.shot(b, '06-B-joined');
  console.log('B joined', b.url(), (await d.text(b)).slice(0, 600).replace(/\n/g, ' | '));
  // ---- C (outsider) sees nothing of it
  await d.go(c, '/');
  await d.wait(3000);
  const ct = await d.text(c);
  expect(!ct.includes('오사카 E2E 여행'), 'the outsider does not see the trip');
  await d.shot(c, '06-C-home');
  // ---- A adds a custom place by right-clicking the map; B sees it
  await d.go(a, '/');
  await d.wait(3000);
  await a.mouse.click(195, 330, { button: 'right' });
  await d.wait(1200);
  await d.shot(a, '07-A-pick-point');
  await d.type(a, '장소 이름', '강가 벤치 E2E');
  await d.click(a, '여행에 추가', { exact: true });
  await d.wait(2500);
  await d.shot(a, '07-A-place-added');
  console.log('A place', (await d.text(a)).slice(0, 400).replace(/\n/g, ' | '));
  // B: realtime or polling should bring it within ~15 s
  const t0 = Date.now();
  await d.go(b, '/');
  await d.click(b, '퀘스트', { exact: true });
  await d.click(b, '새 퀘스트');
  await d.see(b, '강가 벤치 E2E', 30000);
  expect(true, `B sees the place A added (${Date.now() - t0} ms)`);
  await d.click(b, '취소', { exact: true });
  await d.click(b, '지도', { exact: true });
  // ---- A creates a quest at that place for today; B sees the schedule change live (no reload)
  await d.click(a, '퀘스트 추가').catch(async () => { await d.click(a, '퀘스트 만들기'); });
  await d.wait(1000);
  await d.type(a, '퀘스트 이름', '벤치에서 사진 찍기');
  // The quick quest sheet keeps the day and the proof under "더 설정하기".
  await d.click(a, '더 설정하기').catch(() => {});
  await d.click(a, 'Day 1 · ');
  await d.click(a, '기록 작성', { exact: true });
  await d.shot(a, '08-A-quest-form');
  console.log('quest form', await d.state(a));
  await d.click(a, '퀘스트 만들기', { exact: true });
  await d.wait(2000);
  await d.shot(a, '08-A-quest-made');
  const t1 = Date.now();
  await d.see(b, '벤치에서 사진 찍기', 40000);
  expect(true, `B sees A's new quest without reloading (${Date.now() - t1} ms)`);
  await d.shot(b, '08-B-sees-quest');
  // ---- B completes the quest; A sees it
  await d.click(b, '퀘스트', { exact: true });
  await d.wait(1500);
  await d.shot(b, '09-B-quests');
  console.log('B quests', (await d.text(b)).slice(0, 700).replace(/\n/g, ' | '));
  console.log('B quest buttons', await d.state(b));
  // Every quest has a proof (202612250001): this one shows it, and B finishes it by writing a record.
  await d.see(b, '완료 조건 · 기록 인증', 10000);
  expect(true, 'the quest card says what finishes it');
  await d.click(b, '기록하고 완료', { exact: true });
  // The quick completion sheet: the record is still required (it cannot be skipped), one line is enough.
  await d.see(b, '기록이 완료 조건이라 건너뛸 수 없어요', 10000);
  expect(true, 'pressing it asks for a record instead of finishing the quest');
  await d.type(b, '한 줄 기록', '벤치에서 쉬었다');
  await d.click(b, '기록하고 완료', { exact: true });
  await d.wait(2500);
  await d.shot(b, '09-B-quest-done');
  console.log('B after complete', (await d.text(b)).slice(0, 500).replace(/\n/g, ' | '));
  await d.click(a, '퀘스트', { exact: true });
  await d.see(a, '1/1 완료', 30000);
  expect(true, 'A sees the quest B completed');
  await d.shot(a, '09-A-quests');
  console.log('A quests', (await d.text(a)).slice(0, 600).replace(/\n/g, ' | '));
  // ---- location: both turn on GPS (mock positions in Osaka), A shares, B chooses "apart" and sees A
  await d.geo(a, 34.6687, 135.5013);
  await d.geo(b, 34.6720, 135.5020);
  for (const [who, p] of [['A', a], ['B', b]]) {
    await d.click(p, '여행 일정', { exact: true });
    await d.wait(1500);
    await d.shot(p, `10-${who}-trip-panel`);
  }
  const token = p => p.evaluate(() => JSON.parse(localStorage.getItem('sb-127-auth-token')).access_token);
  const api = (p, path, method = 'GET') => p.evaluate(async (path, method) => {
    const t = JSON.parse(localStorage.getItem('sb-127-auth-token')).access_token;
    const r = await fetch('http://127.0.0.1:8100/v1' + path, { method, headers: { Authorization: 'Bearer ' + t } });
    return { status: r.status, body: await r.text() };
  }, path, method);
  const trips = JSON.parse((await api(a, '/trips')).body);
  const trip = trips[0].id;
  const idOf = async p => json(await api(p, '/me'))?.user_id ?? json(await api(p, '/me'))?.id;
  const aId = await idOf(a), bId = await idOf(b);
  expect(!!aId && !!bId, 'both accounts have ids');
  console.log('trip id', trip);
  // A: consent + GPS
  await d.click(a, '동의하고 공유 켜기', { exact: true });
  await d.wait(1500);
  await d.click(a, 'GPS 켜기', { exact: true, timeout: 2000 }).catch(() => console.log('A GPS already on after consent'));
  await d.wait(4000);
  await d.shot(a, '10-A-sharing');
  console.log('A loc card', (await d.text(a)).match(/내 위치[\s\S]{0,300}/)?.[0].replace(/\n/g, ' | '));
  // B: apart, consent, GPS
  await d.click(b, '따로 있어요', { exact: true });
  await d.wait(1000);
  await d.click(b, '동의하고 공유 켜기', { exact: true, timeout: 2000 }).catch(() => console.log('B: choosing apart already asked for consent'));
  await d.click(b, 'GPS 켜기', { exact: true, timeout: 2000 }).catch(() => console.log('B GPS already on after consent'));
  await d.wait(6000);
  await d.shot(b, '10-B-apart');
  let locs = await api(b, `/trips/${trip}/locations`);
  console.log('B reads locations', locs.status, locs.body.slice(0, 300));
  expect(locs.status === 200 && locs.body.includes(aId), 'B reads A\'s shared location', locs.status + ' ' + locs.body.slice(0, 200));
  // A moves ~300 m; B's live channel should carry the new position within seconds
  const WebSocket0 = (await import('ws')).default;
  const heard = [];
  const ear = new WebSocket0('ws://127.0.0.1:54400/realtime/v1/websocket?apikey=sb_publishable_local_e2e&vsn=1.0.0');
  await new Promise(r => ear.on('open', r));
  ear.on('message', m => { const x = JSON.parse(m.toString()); if (x.event === 'broadcast') heard.push({ at: Date.now(), ...x.payload }); });
  ear.send(JSON.stringify({ topic: 'realtime:trip:' + trip, event: 'phx_join', ref: '1', join_ref: '1',
    payload: { config: { private: true, broadcast: { self: false } }, access_token: await token(b) } }));
  await d.wait(1000);
  // A mate who opens the map later says hello; A, sharing but standing still, answers with where A is now
  // (browsers send no new GPS fix while a phone lies still, so waiting for A's next move showed nothing).
  ear.send(JSON.stringify({ topic: 'realtime:trip:' + trip, event: 'broadcast', ref: '2', join_ref: '1',
    payload: { type: 'broadcast', event: 'hello', payload: { user: bId } } }));
  await d.wait(4000);
  const answered = heard.filter(h => h.event === 'pos');
  expect(answered.length > 0, 'a mate who joins later gets A\'s position without A moving', answered.length);
  heard.length = 0;
  await a.bringToFront();
  const moved = Date.now();
  await d.geo(a, 34.6713, 135.5013);
  await d.wait(9000);
  const pos = heard.filter(h => h.event === 'pos');
  expect(pos.length > 0, 'B hears A move on the live channel', pos.length);
  console.log('live pos events heard by B while A moved:', pos.length, pos.length ? `first after ${pos[0].at - moved} ms: ${JSON.stringify(pos[pos.length - 1].payload).slice(0, 160)}` : '');
  ear.close();
  locs = await api(b, `/trips/${trip}/locations`);
  console.log('after A moved, B reads', locs.status, locs.body.slice(0, 300));
  await d.click(b, '지도', { exact: true });
  await d.wait(1500);
  await d.shot(b, '10-B-map-sees-A');
  // ---- C outsider: no access to this trip's data or live channel
  for (const path of [`/trips/${trip}/snapshot`, `/trips/${trip}/locations`, `/trips/${trip}/route`, `/trips/${trip}/code`]) {
    const r = await api(c, path);
    expect(r.status === 403 || r.status === 404, `the outsider is refused ${path.replace(trip, ':trip')}`, r.status);
  }
  const cToken = await token(c);
  const WebSocket = (await import('ws')).default;
  const joinAs = (tok) => new Promise(res => {
    const ws = new WebSocket('ws://127.0.0.1:54400/realtime/v1/websocket?apikey=sb_publishable_local_e2e&vsn=1.0.0');
    ws.on('open', () => ws.send(JSON.stringify({ topic: 'realtime:trip:' + trip, event: 'phx_join', ref: '1', join_ref: '1',
      payload: { config: { private: true, broadcast: { self: false } }, access_token: tok } })));
    ws.on('message', m => { const x = JSON.parse(m.toString()); if (x.event === 'phx_reply') { res(x.payload.status + ' ' + (x.payload.response?.reason ?? '')); ws.close(); } });
  });
  const cJoin = await joinAs(cToken), bJoin = await joinAs(await token(b));
  expect(cJoin.startsWith('error'), 'the outsider cannot join the trip\'s live channel', cJoin);
  expect(bJoin.startsWith('ok'), 'a member can join the trip\'s live channel', bJoin);
  // ---- A stops sharing: B no longer gets A's location
  await d.click(a, '위치 공유 끄기', { exact: true });
  await d.wait(3000);
  locs = await until(async () => { const r = await api(b, `/trips/${trip}/locations`); return r.body.includes(aId) ? null : r; }, 15000);
  expect(!!locs, 'A\'s location disappears for B after A stops sharing');
  await d.shot(a, '11-A-stopped');
  // ---- B leaves the trip
  await d.click(b, '여행 일정', { exact: true });
  await d.click(b, '여행 나가기', { exact: true });
  await d.wait(3000);
  await d.shot(b, '12-B-left');
  console.log('B after leave', (await d.text(b)).slice(0, 300).replace(/\n/g, ' | '));
  for (const path of [`/trips/${trip}/snapshot`, `/trips/${trip}/locations`]) {
    const r = await api(b, path);
    expect(r.status === 403 || r.status === 404, `after leaving, B is refused ${path.replace(trip, ':trip')}`, r.status);
  }
  const left = await joinAs(await token(b));
  expect(left.startsWith('error'), 'after leaving, B cannot join the live channel', left);
  const aSnap = JSON.parse((await api(a, `/trips/${trip}/snapshot`)).body);
  expect(aSnap.members?.length === 1, 'A is the only member left', aSnap.members?.length);
  // ---- A logs out and back in: trip and quest still there
  await d.go(a, '/settings');
  await d.wait(1500);
  await d.click(a, '로그아웃', { exact: true });
  await d.wait(2500);
  await d.go(a, '/login');
  await d.click(a, '기존 이메일 계정으로 로그인', { exact: true });
  await d.type(a, '이메일', 'chan.e2e@example.test');
  await d.type(a, '비밀번호', 'travel-pass-1');
  await d.click(a, '로그인', { exact: true });
  await d.wait(3000);
  await d.go(a, '/');
  await d.wait(3000);
  await d.see(a, '오사카 E2E 여행');
  expect(true, 'after logging in again A still has the trip');
  await d.click(a, '퀘스트', { exact: true });
  await d.see(a, '1/1 완료');
  expect(true, 'after logging in again the quest progress is kept');
  await d.shot(a, '13-A-relogin');
};
