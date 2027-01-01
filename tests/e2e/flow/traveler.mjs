// A traveller's own level: home town, the forecast of a new trip, expedition quests, collecting, and the settlement.
import * as t from './lib.mjs';
const { check, tap, sees, shot, api } = t;
const p = await t.phone('A', process.env.SMALL ? { width: 320, height: 568 } : {});
const day = n => new Date(Date.now() + 9 * 3600e3 + n * 86400e3).toISOString().slice(0, 10);
let trip;
const act = async (operation, payload) => { const r = await api(p, `/trips/${trip}/actions`, 'POST', { operation, payload, request_id: crypto.randomUUID() });
  if (r.status >= 300) throw Error(operation + ' ' + r.status + ' ' + JSON.stringify(r.body)); return r.body; };
const open = async path => { await p.page.goto(t.BASE + path, { waitUntil: 'domcontentloaded' }); };
/** A tab on a freshly opened app. A badge earned meanwhile may pop up first and take the touch: close it, as a person would. */
const tab = async name => { await t.find(p, name, { exact: false, role: 'tab', timeout: 30000 }); await t.sleep(1800);
  if (await t.find(p, '보상 닫기', { timeout: 300 })) await tap(p, '보상 닫기');
  await tap(p, name, { exact: false, role: 'tab', after: 1500 }); };
try {
  await t.signup(p, `tr.${Date.now().toString(36)}@example.test`, '찬이', '남성');
  t.step(p, '집');
  await tab('마이');
  check(await sees(p, '새내기 여행자'), '처음에는 1레벨'); await shot(p, '마이');
  await tap(p, '정하기'); await t.type(p, '도시 이름', '서울'); check(await sees(p, '대한민국'), '도시 검색'); await shot(p, '도시-검색');
  await tap(p, '서울', { exact: false }); await t.sleep(600); await shot(p, '도시-확인');
  if (await t.find(p, '저장', { timeout: 1500 })) await tap(p, '저장');
  check(await sees(p, '대한민국 서울'), '사는 도시 저장'); check(await sees(p, '나에게만 보여요'), '나에게만 보임');
  t.step(p, '새 여행'); await open('/trip/edit'); await p.page.locator('[placeholder*="오사카"], [placeholder*="비워"]').first().waitFor({ timeout: 30000 });
  await tap(p, '일본'); await tap(p, '오사카'); await t.pickDates(p, day(0), day(1));
  check(await sees(p, '이번 원정에서 최대 +620 XP'), '예상 보상', await t.text(p)); check(await sees(p, '처음 가는 나라예요!'), '첫 방문');
  await p.page.getByText('이번 원정에서 최대').scrollIntoViewIfNeeded(); await shot(p, '예상-보상');
  // The trip itself through the API, in the past two days so that it can be ended here.
  const made = await api(p, '/trips', 'POST', { name: '원정 시험', country: '일본', city: '오사카', start_date: day(-1), end_date: day(0), timezone: 'Asia/Tokyo', relation: 'solo' });
  trip = made.body.id;
  for (let i = 0; i < 3; i++) { const place = await act('spot', { name: '장소' + i, category: ['sight', 'food', 'shop'][i], lat: 34.69, lng: 135.5 + i * 0.002 });
    await act('visit', { saved_id: place.id, manual: false, gps: { lat: 34.69, lng: 135.5 + i * 0.002, accuracy: 5 } });
    await act('record', { kind: ['sight', 'food', 'shop'][i], together: false, saved_id: place.id, title: '본 것', body: '아침 일찍 나와서 천천히 걸으며 골목과 가게를 하나씩 구경한 날, 오래 기억하고 싶다.' }); }
  t.step(p, '퀘스트'); await open('/'); await tab('퀘스트');
  check(await sees(p, '내 원정 퀘스트 4/4'), '원정 퀘스트 4개 완료', await t.text(p)); await shot(p, '퀘스트');
  await tap(p, '보상 받기 +300 XP', { after: 900 }); check(await sees(p, '보상 획득!'), '보상 연출'); await shot(p, '보상');
  check(await sees(p, 'Lv.1 → Lv.3'), '여러 단계 레벨 업'); await t.sleep(4500);
  check(!(await t.text(p)).includes('보상 받기'), '받은 뒤에는 버튼 없음');
  const ended = await api(p, `/trips/${trip}/status`, 'PUT', { status: 'COMPLETED' }); if (ended.status >= 300) console.log('  status', ended.status, JSON.stringify(ended.body));
  t.step(p, '정산'); await open('/'); await tab('퀘스트');
  await tap(p, '원정 결과 보기', { after: 1200 }); check(await sees(p, '원정 완료!'), '정산 연출'); await shot(p, '정산');
  check(await sees(p, '새로운 나라 · 일본 +100') && await sees(p, '이번 원정 합계 620 XP'), '정산 내역', await t.text(p));
  await open('/'); await tab('마이'); await shot(p, '마이-뒤');
  check(await sees(p, '누적 620 XP'), '누적 경험치 620', await t.text(p));
  check(!p.errors.filter(e => e.startsWith('pageerror')).length, '화면 오류 없음', p.errors);
} catch (e) { check(false, '중단', e.stack); await shot(p, 'FAIL').catch(() => {}); }
await t.finish();
