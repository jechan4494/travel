// Dressing a character, and how it looks on the map. RUN: new (the database knows 202701030001) | old (it does not yet:
// the newer parts are not offered, and everything else still saves).
import * as t from './lib.mjs';
const { check, tap, sees, shot, step, api } = t;
const run = process.env.RUN ?? 'new';
const small = process.env.SMALL ? { width: 320, height: 568 } : {};
const today = n => new Date(Date.now() + 9 * 3600e3 + n * 86400e3).toISOString().slice(0, 10);
const quiet = p => p.page.evaluate(() => { const me = JSON.parse(localStorage.getItem('sb-127-auth-token')).user.id, k = 'tripquest:offline:tutorial-' + me, v = JSON.parse(localStorage.getItem(k) ?? '{"runs":{}}'); for (const id of ['basics', 'arriving']) v.runs[id] = { trip: '', status: 'done', step: 'end', page: 0, reached: 'end' }; localStorage.setItem(k, JSON.stringify(v)); });
const look = async p => (await api(p, '/me')).body.look;
const has = (p, label) => p.page.evaluate(l => [...document.querySelectorAll('[role=button],[role=tab],[role=radio]')].some(e => (e.getAttribute('aria-label') ?? e.innerText).trim() === l), label);
const wide = p => p.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
const a = await t.phone('A', { ...small });
try {
  await t.signup(a, `c.${run}${Date.now().toString(36)}@example.test`, '찬이', '남성'); await quiet(a);
  step(a, '꾸미기'); await a.page.goto(t.BASE + '/character'); await sees(a, '그림체', 30000); await t.sleep(1500); await shot(a, '처음');
  check(await wide(a), '옆으로 넘치지 않음');
  if (run === 'old') {
    check(!await has(a, '종류') && !await has(a, '곰 탐험가 고르기'), 'DB에 없는 동물은 고를 수 없음');
    await tap(a, '머리', { role: 'tab' }); check(await has(a, '단발') && !await has(a, '만두머리'), '있는 머리만 보임'); await tap(a, '단발');
  } else {
    await tap(a, '곰 탐험가 고르기'); await t.sleep(700); await shot(a, '곰');
    check(await has(a, '종류') && !await has(a, '머리'), '동물에게는 머리 스타일 대신 털 색');
    await tap(a, '종류', { role: 'tab' }); await tap(a, '토끼'); await tap(a, '털 색 분홍'); await t.sleep(600); await shot(a, '분홍토끼');
    await tap(a, '소품', { role: 'tab' }); await tap(a, '새싹'); await shot(a, '소품'); await tap(a, '되돌리기'); await tap(a, '고깔모자');
  }
  await tap(a, '저장', { after: 1800 }); await sees(a, '캐릭터를 저장했어요'); await tap(a, '확인', { timeout: 4000 }).catch(() => {});
  const saved = await look(a);
  check(run === 'old' ? saved?.hair === 'bob' && !saved.kind : saved?.kind === 'rabbit' && saved.fur === 'rose' && saved.hat === 'party', '서버에 저장됨', JSON.stringify(saved));
  step(a, '새 친구'); await a.page.goto(t.BASE + '/character'); await sees(a, '그림체', 30000); await tap(a, '새 친구 뽑기'); await tap(a, '저장', { after: 1800 });
  check(await sees(a, '캐릭터를 저장했어요'), '뽑은 친구도 저장됨'); await tap(a, '확인', { timeout: 4000 }).catch(() => {});
  if (run === 'new') await api(a, '/me', 'PUT', { look: { base: 'chibi', kind: 'bear', fur: 'honey', top: 'overalls', topColor: 'sky', hat: 'straw', bag: 'backpack' } });
  step(a, '지도'); await a.page.goto(t.BASE + '/trip/edit'); await tap(a, '일본', { timeout: 30000 }); await tap(a, '오사카'); await t.pickDates(a, today(0), today(1)); await tap(a, '혼자'); await tap(a, '여행 만들기', { after: 2500 });
  await tap(a, '나중에', { timeout: 15000 }).catch(() => {}); await a.page.waitForSelector('.tqc-sprite.chibi svg', { timeout: 30000 }); await t.sleep(2500); await shot(a, '지도');
  check(await a.page.evaluate(() => { const svg = document.querySelector('.tqc-sprite.chibi svg'), box = svg.getBoundingClientRect(); return box.width > 30 && !!svg.querySelector('.tqx-eyes'); }), '지도에 새 캐릭터가 보임');
  const clash = await a.page.evaluate(() => { const seen = new Map(); for (const g of document.querySelectorAll('linearGradient[id],radialGradient[id]')) { const was = seen.get(g.id); if (was && was !== g.outerHTML) return g.id; seen.set(g.id, g.outerHTML); } return ''; });
  check(!clash, '캐릭터끼리 색이 섞이지 않음', clash);
  await tap(a, '마이', { role: 'tab' }); await t.sleep(1200); await shot(a, '마이');
} catch (error) { check(false, '시나리오 중단', error.message); await shot(a, 'STOP'); }
await t.finish();
