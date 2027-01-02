// The 20 ready-drawn travellers. RUN: lab (every appearance, direction and motion is played in /dev/characters and its frames
// compared with the pack's own) | pair (two people on one trip: each has their own, walking, standing, a finished quest) | old (database without 202701040001).
import * as t from './lib.mjs';
import { directions, motions } from '../../../src/features/character/travel/motions.ts';
const { check, tap, sees, shot, step, api } = t, run = process.env.RUN ?? 'pair', small = process.env.SMALL ? { width: 320, height: 568 } : {};
const day = n => new Date(Date.now() + 9 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
const words = { idle: '대기', walk: '걷기', jump: '점프', cheer: '환호' }, faces = { down: '정면', right: '오른쪽', up: '후면', left: '왼쪽' };
const geo = ([longitude, latitude]) => ({ longitude, latitude, accuracy: 5 });
const quiet = p => p.page.evaluate(() => { const me = JSON.parse(localStorage.getItem('sb-127-auth-token')).user.id, k = 'tripquest:offline:tutorial-' + me, v = JSON.parse(localStorage.getItem(k) ?? '{"runs":{}}');
  for (const id of ['basics', 'day', 'firstquest', 'arrival', 'arriving']) v.runs[id] = { trip: '', status: 'done', step: 'end', page: 0, reached: 'end' }; localStorage.setItem(k, JSON.stringify(v)); });
const enter = async p => { await p.page.goto(t.BASE + '/'); await p.page.waitForSelector('.tqc-sprite', { timeout: 40000 }); await t.sleep(2500);
  for (const l of ['나중에', '나중에 정하기', '지도 둘러보기']) if (await t.find(p, l, { timeout: 400 })) await tap(p, l, { after: 400 }); };
const a = await t.phone('A', { ...small, permissions: ['geolocation'] });
try {
  if (run === 'lab') {
    await a.page.goto(t.BASE + '/dev/characters', { timeout: 90000 }); await sees(a, '여행 캐릭터 40종', 60000);
    const images = await a.page.evaluate(async () => { const out = []; for (const box of document.querySelectorAll('[data-testid^=lab-]')) { const img = box.querySelector('img'); await img.decode(); out.push([box.dataset.testid, img.src, img.naturalWidth, img.naturalHeight]); } return out; });
    check(images.length === 40 && images.every(i => i[2] === 960 && i[3] === 768) && new Set(images.map(i => i[1])).size === 40, '40종 그림이 모두 다르고 제 크기로 열림', JSON.stringify(images.filter(i => i[2] !== 960)));
    const bad = []; let seen = 0;
    for (const [motion, { frames, loop, frameMs }] of Object.entries(motions)) for (const [row, d] of directions.entries()) {
      // Another motion first, so every play starts from its own first frame.
      await tap(a, motion === 'idle' ? '휴식' : '대기', { after: 60 }); await tap(a, faces[d], { after: 60 });
      const watch = a.page.evaluate(ms => new Promise(done => { const log = {}, from = performance.now();
        (function look() { for (const box of document.querySelectorAll('[data-testid^=lab-]')) { const s = box.querySelector('img').parentElement.style, cell = parseFloat(s.height) / 4, now = [Math.round(-parseFloat(s.left) / cell), +(parseFloat(s.top) / cell * 192).toFixed(0)].join(), l = log[box.dataset.testid] ??= []; if (l.at(-1) !== now) l.push(now); }
          if (performance.now() - from < ms) requestAnimationFrame(look); else done(log); })(); }), 1800 + frames.length * frameMs * 2.2);
      await tap(a, words[motion], { after: 0 }); const log = await watch;
      // What changes on the screen, in order: the same picture twice in a row is one.
      const want = frames.map(([pose, dy]) => [pose, -row * 192 + dy].join()).filter((f, i, all) => f !== all[i - 1]).join(' ');
      for (const [who, l] of Object.entries(log)) { seen++; const text = l.join(' '); if (!text.includes(want) || l.some(f => Math.round(-f.split(',')[1] / 192) !== row && f !== l[0])) bad.push(`${who} ${d} ${motion}: ${text}`);
        if (!loop && l.filter(f => f.startsWith(motion === 'jump' ? '3' : '4')).length !== 3) bad.push(`${who} ${d} ${motion} 반복: ${text}`); }
      if (['walk', 'cheer'].includes(motion)) await a.page.locator('[data-testid=lab-popo-female]').screenshot({ path: `${t.OUT}/popo-${d}-${motion}.png` });
    }
    check(seen === 640 && !bad.length, `40종 × 4방향 × 4모션 = ${seen}개가 팩과 같은 순서로 재생되고, 점프와 환호는 한 번만`, bad.length + ' ' + bad.slice(0, 3).join(' | '));
    await tap(a, '걷기'); await a.page.locator('[data-testid=lab-luka-male]').scrollIntoViewIfNeeded(); await shot(a, '40종');
  } else if (run === 'old') {
    await t.signup(a, `to.${Date.now().toString(36)}@example.test`, '찬이', '남성'); await a.page.goto(t.BASE + '/character'); await sees(a, '다른 캐릭터', 30000); await t.sleep(1500); await shot(a, '이전 DB');
    check(!/누구와 여행할까요/.test(await t.text(a)), 'DB에 아직 없으면 여행 캐릭터를 권하지 않음');
    await tap(a, '기본 캐릭터 B'); await tap(a, '저장', { after: 1800 }); check(await sees(a, '캐릭터를 저장했어요'), '다른 캐릭터는 그대로 저장됨');
  } else {
    const b = await t.phone('B', small), s = Date.now().toString(36), from = [135.5010, 34.6687]; await a.context.setGeolocation(geo(from));
    await Promise.all([t.signup(a, `ta.${s}@example.test`, '찬이', '남성'), t.signup(b, `tb.${s}@example.test`, '혜지', '여성')]);
    const trip = (await api(a, '/trips', 'POST', { name: '캐릭터 여행', country: '일본', city: '오사카', start_date: day(0), end_date: day(2), timezone: 'Asia/Tokyo', relation: 'couple' })).body;
    const B = await b.page.evaluate(() => JSON.parse(localStorage.getItem('sb-127-auth-token')).user.id);
    await api(a, '/friends/requests', 'POST', { user_id: B, relation: 'lover' }); await api(a, '/friends/find', 'POST', { code: b.code }); await api(a, '/friends/requests', 'POST', { user_id: B, relation: 'lover' });
    const asked = (await api(b, '/friends/requests')).body; await api(b, '/friends/requests/' + (asked.received ?? asked.incoming)[0].id, 'POST', { accept: true, relation: 'lover' }); await api(a, `/trips/${trip.id}/invitations`, 'POST', { users: [B] });
    await b.page.goto(t.BASE + '/notifications'); await tap(b, '초대했어요', { exact: false, timeout: 20000, after: 1000 }); await tap(b, '참여하기', { timeout: 20000, after: 1500 });
    const quest = name => api(a, `/trips/${trip.id}/actions`, 'POST', { request_id: crypto.randomUUID(), operation: 'quest_create', payload: { name, category: 'free', proof: 'auto', saved_id: null, day: day(0), description: '', kind: 'SUB', priority: 3, reward: 100, menu: null, activity: null, budget: null, budget_currency: null, target: 'me', assignees: [], together: false } });
    await Promise.all([quiet(a), quiet(b)]);
    const grown = async p => { const m = (await api(p, '/me')).body, v = (await api(p, '/me/traveler')).body; return JSON.stringify({ gender: m.gender, level: v.level, badges: v.achievements ?? v.badges ?? null }); };
    step(a, '고르기'); const before = await grown(a);
    await a.page.goto(t.BASE + '/character'); await sees(a, '누구와 여행할까요?', 30000); await t.sleep(1800); await shot(a, '고르기');
    check(await a.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '옆으로 넘치지 않음');
    await tap(a, '여자', { role: 'radio' }); await tap(a, '포포, 북극여우 여행자'); await shot(a, '포포');
    const stage = () => a.page.evaluate(() => { const s = [...document.querySelectorAll('img')].find(i => /popo-female/.test(i.src) && i.naturalWidth === 960).parentElement.style; return [Math.round(-parseFloat(s.left) / (parseFloat(s.height) / 4)), Math.round(-parseFloat(s.top) / (parseFloat(s.height) / 4))]; });
    await tap(a, '왼쪽', { role: 'radio' }); check((await stage())[1] === 3, '왼쪽 모습 미리보기'); await tap(a, '환호', { role: 'radio', after: 60 }); await t.sleep(150); check((await stage())[0] === 4, '환호 미리보기'); await shot(a, '환호');
    await t.sleep(1200); check((await stage())[0] === 0, '환호가 끝나면 대기로'); await tap(a, '환호', { role: 'radio', after: 210 }); check((await stage())[0] === 4, '다시 누르면 다시 환호');
    await tap(a, '저장', { after: 1800 }); check(await sees(a, '캐릭터를 저장했어요'), '저장됨'); await tap(a, '확인', { timeout: 4000 }).catch(() => {});
    const saved = (await api(a, '/me')).body.look; check(saved.base === 'travel' && saved.characterId === 'popo' && saved.appearanceGender === 'female', '종류와 외형이 따로 저장됨', JSON.stringify(saved));
    check(await grown(a) === before, '프로필 성별, 레벨, 업적은 그대로', before + ' → ' + await grown(a));
    check((await api(b, '/me', 'PUT', { look: { base: 'travel', characterId: 'moru', appearanceGender: 'male' } })).status < 300, '상대는 모루 남자');
    // The former dress-up character: gone from the picker, and someone who wore it is the first traveller until they choose.
    await a.page.goto(t.BASE + '/character'); await sees(a, '다른 캐릭터', 30000); await t.sleep(1200); check(!/직접 꾸미기|추천|랜덤 코디/.test(await t.text(a)) && /기본 캐릭터 A/.test(await t.text(a)) && /기본 캐릭터 B/.test(await t.text(a)), '직접 꾸미기는 없고 기본 캐릭터 A·B는 있음');
    await tap(a, '기본 캐릭터 B'); await shot(a, '다른캐릭터'); await tap(a, '저장', { after: 1800 }); await tap(a, '확인', { timeout: 4000 }).catch(() => {}); check((await api(a, '/me')).body.look.base === 'girl', '기본 캐릭터 B 저장');
    await api(a, '/me', 'PUT', { look: { base: 'chibi', hair: 'bob', top: 'hoodie' } }); await a.page.goto(t.BASE + '/character'); await sees(a, '누구와 여행할까요?', 30000); await t.sleep(1200);
    await shot(a, '예전꾸미기');
    const worn = await a.page.evaluate(() => ({ stage: [...document.querySelectorAll('[aria-label="캐릭터 쓰다듬기"] img')].map(i => i.src.match(/\w+-(?:fe)?male/)?.[0]), on: [...document.querySelectorAll('[role=radio][aria-checked=true]')].map(e => e.getAttribute('aria-label')) }));
    check(worn.stage.includes('luka-male') && worn.on.some(l => l.startsWith('루카')), '예전에 꾸민 사람은 루카로 보임', JSON.stringify(worn));
    await api(a, '/me', 'PUT', { look: saved });
    step(a, '지도'); await quest('첫 퀘스트'); await Promise.all([enter(a), enter(b)]);
    const onMap = p => p.page.evaluate(() => [...document.querySelectorAll('.tqc')].map(e => [e.querySelector('.tqc-name').textContent, (e.querySelector('.tqc-sprite').style.backgroundImage.match(/travel\/|(\w+-(?:fe)?male)/g) ?? []).find(x => x.includes('male'))]).sort().join());
    for (const p of [a, b]) check(/찬이,popo-female/.test(await onMap(p)) && /혜지,moru-male/.test(await onMap(p)), `${p.name}의 지도: 두 사람이 각자의 캐릭터`, await onMap(p));
    await shot(a, '지도'); await shot(b, '지도');
    const touch = await a.page.evaluate(() => { const e = [...document.querySelectorAll('.tqc')].find(x => x.querySelector('.tqc-me')).querySelector('.tqc-sprite'), r = e.getBoundingClientRect(), at = (x, y) => e.contains(document.elementFromPoint(r.x + r.width * x, r.y + r.height * y)); return [at(0.5, 0.6), at(0.03, 0.05), at(0.97, 0.05)]; });
    check(touch.join() === 'true,false,false', '몸을 누르면 캐릭터, 빈 모서리는 지도', touch.join());
    const mine = () => a.page.evaluate(() => { const e = [...document.querySelectorAll('.tqc')].find(x => x.querySelector('.tqc-me')).querySelector('.tqc-sprite'); return { play: e.style.animationName, row: e.style.backgroundPositionY }; });
    check((await mine()).play === 'tqt-idle', '서 있으면 대기', JSON.stringify(await mine()));
    await tap(a, '현재 위치 켜기 (실제 여행 모드)', { after: 3500 }); let at = from[0]; const heard = [];
    for (let i = 0; i < 4; i++) { at += 4.2 / (111320 * Math.cos(from[1] * Math.PI / 180)); await a.context.setGeolocation(geo([at, from[1]])); for (let k = 0; k < 5; k++) { await t.sleep(500); heard.push((await mine()).play + (await mine()).row); } }
    check(heard.filter(h => h.startsWith('tqt-walk')).length > heard.length / 2, '움직이면 걷기', heard.join(' ')); check(heard.some(h => h === 'tqt-walk-140px'), '동쪽으로 걸으면 오른쪽 모습', heard.join(' ')); await shot(a, '걷기');
    await t.sleep(6000); check((await mine()).play === 'tqt-idle', '멈추면 대기', JSON.stringify(await mine()));
    step(a, '퀘스트 완료'); await tap(a, '퀘스트', { role: 'tab', after: 1200, exact: false }); await tap(a, '첫 퀘스트', { exact: false, after: 900 });
    const plays = a.page.evaluate(() => new Promise(done => { const out = [], from = performance.now(); let card = 0; (function look() { const e = [...document.querySelectorAll('.tqc')].find(x => x.querySelector('.tqc-me'))?.querySelector('.tqc-sprite'), n = e?.style.animationName; if (n && out.at(-1) !== n) out.push(n); const c = document.querySelector('[data-testid=event-cast] img'); if (c && /popo-female/.test(c.src)) { const s = c.parentElement.style; if (Math.round(-parseFloat(s.left) / (parseFloat(s.height) / 4)) === 4) card++; } if (performance.now() - from < 9000) requestAnimationFrame(look); else done({ out, card }); })(); }));
    await tap(a, '기록하고 완료'); await sees(a, '한 줄 기록'); await tap(a, '기록하고 완료', { after: 300 }); check(await sees(a, '퀘스트 완료!'), '퀘스트를 마침'); await t.sleep(250); await shot(a, '완료'); const p = await plays; check(p.out.join().includes('tqt-jump,tqt-cheer, tqt-idle') || /tqt-cheer/.test(p.out.join()), '퀘스트를 마치면 지도에서 환호', p.out.join(' > ')); check(p.card > 0, '완료 카드에서도 내 캐릭터가 환호', String(p.card));
    await t.sleep(1500); check((await mine()).play === 'tqt-idle', '환호 뒤에는 대기', JSON.stringify(await mine()));
    step(a, '레벨업'); let news = true; await a.page.route('**/me/traveler', async route => { const r = await route.fetch(), body = await r.json(); await route.fulfill({ response: r, json: news ? { ...body, level: 2, news: { entry: 999999, xp: 120, level_before: 1, unlocks: [], rows: [{ kind: 'quest', label: '첫 발자국', delta: 120 }] } } : body }); });
    await a.page.goto(t.BASE + '/'); const up = await sees(a, 'Lv.1 → Lv.2', 30000); const cheered = await a.page.waitForFunction(() => { const c = document.querySelector('[data-testid=event-cast] img'); if (!c || !/popo-female/.test(c.src)) return false; const s = c.parentElement.style; return Math.round(-parseFloat(s.left) / (parseFloat(s.height) / 4)) === 4; }, null, { timeout: 3000, polling: 30 }).then(() => true, () => false);
    await shot(a, '레벨업'); news = false; check(up && cheered, '레벨업 카드에서 내 캐릭터가 환호', JSON.stringify({ up, cheered }));
    for (const q of [a, b]) check(!q.errors.some(e => /pageerror/.test(e)), q.name + ' 화면 오류 없음', q.errors.join(' | '));
  }
} catch (e) { check(false, '시나리오 중단', e.message.slice(0, 600)); await shot(a, 'STOP'); }
await t.finish();
