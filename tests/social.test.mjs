import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { catalog, parts, slots } from '../src/features/character/catalog.ts';
import { blank, clean, complete, defaultLook, lookOf, presets, randomLook, savable } from '../src/features/character/look.ts';
import { directionFor, motionFor, motions } from '../src/features/character/travel/motions.ts';
import { stride } from '../src/features/character/move.ts';
import { characterLayers, characterSvg } from '../src/features/character/svg.ts';
import { distance, plausible, shouldSend } from '../src/features/world/gps-policy.ts';
import { phaseOf } from '../src/features/trips/model.ts';
import { qrSvg } from '../src/features/social/qr.ts';

const sql = ['202612240001_social', '202701030001_character_variety', '202701040001_travel_characters'].map(f => readFileSync(`supabase/migrations/${f}.sql`, 'utf8')).join('\n');

test('캐릭터 카탈로그는 DB(character_items)와 같다: 앱에서 고를 수 있는 것만 저장된다', () => {
  const rows = [...sql.matchAll(/\('([a-zA-Z]+)','([a-z0-9-]+)','([^']+)',(null|'#[0-9A-F]{6}'),\d+\)/g)]
    .map(m => ({ slot: m[1], id: m[2], label: m[3], value: m[4] === 'null' ? undefined : m[4].slice(1, -1) }));
  assert.ok(rows.length > 60);
  for (const slot of slots) {
    const db = rows.filter(r => r.slot === slot).map(r => r.id + '|' + r.label + '|' + !!r.value);
    const app = catalog[slot].map(p => p.id + '|' + p.label + '|' + !!p.value);
    // The shade itself is the app's: the database keeps the ids, and nothing reads its copy of the colour.
    assert.deepEqual(app, db, slot);
    for (const p of catalog[slot]) if (p.value) assert.match(p.value, /^#[0-9A-F]{6}$/);
  }
});

test('캐릭터 룩: 모르는 값은 버리고, 랜덤 코디도 항상 카탈로그 안에서 고른다', () => {
  assert.deepEqual(clean({ base: 'chibi', hair: 'rainbow', top: 'hoodie', accent: 'red', evil: '<script>' }),
    { base: 'chibi', top: 'hoodie' });
  assert.equal(lookOf({ base: 'dragon' }), null);
  assert.equal(lookOf('chibi'), null);
  assert.equal(complete(null).hair, defaultLook.hair);
  let seed = 1;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 50; i++) {
    const look = randomLook({ base: 'boy', skin: 'deep' }, random, i % 2 === 0);
    for (const slot of parts) assert.ok(catalog[slot].some(p => p.id === look[slot]), slot + ' ' + look[slot]);
    assert.equal(look.base, 'chibi');
    if (i % 2) assert.equal(look.skin, 'deep', '옷만 바꾸는 랜덤은 피부를 유지');
  }
});

test('레이어 캐릭터 SVG: 모든 부위·포즈 조합이 그려지고, 애니메이션용 클래스가 붙는다', () => {
  for (const slot of slots.filter(s => s !== 'base')) {
    for (const part of catalog[slot]) {
      for (const pose of ['stand', 'stepA', 'stepB', 'jump', 'cheer']) {
        const svg = characterSvg({ base: 'chibi', [slot]: part.id }, { pose });
        assert.match(svg, /^<svg [^>]+viewBox="0 0 128 128"[^>]*>.*<\/svg>$/s);
        assert.ok(!svg.includes('undefined') && !svg.includes('NaN'), slot + ' ' + part.id + ' ' + pose);
      }
    }
  }
  for (const kind of catalog.kind) for (const view of ['front', 'side', 'back']) for (const pose of ['stand', 'jump']) {
    const svg = characterSvg({ base: 'chibi', kind: kind.id, hat: 'cap', bag: 'backpack' }, { pose, view });
    assert.ok(!svg.includes('undefined') && !svg.includes('NaN'), kind.id + ' ' + view);
    assert.ok(!svg.includes('url('), '정의를 나눠 쓰지 않아 한 화면의 캐릭터끼리 색이 섞이지 않는다');
  }
  for (const view of ['front', 'side', 'back']) {
    const joints = characterLayers(defaultLook, view).map(layer => layer.joint);
    for (const joint of ['body', 'legL', 'legR', 'armL', 'armR', 'head']) assert.ok(joints.includes(joint), view + ' ' + joint);
    for (const run of [false, true]) for (const joint of ['all', 'head', 'legL', 'legR', 'armL', 'armR']) {
      const [start, end] = [stride(joint, view, 0, run), stride(joint, view, 1, run)];
      for (const k of ['turn', 'y', 'long']) assert.ok(Math.abs(start[k] - end[k]) < 1e-9, '걸음은 이음매 없이 반복된다');
    }
  }
  assert.notEqual(characterSvg(defaultLook, { pose: 'stepA' }), characterSvg(defaultLook, { pose: 'stepB' }), '걷기 프레임은 서로 다르다');
});

test('동물 캐릭터: 털색은 종류를 따르고, 준비된 캐릭터는 모두 저장할 수 있는 값이다', () => {
  assert.equal(complete({ base: 'chibi', kind: 'fox' }).fur, 'orange');
  assert.equal(complete({ base: 'chibi', kind: 'fox', fur: 'sky' }).fur, 'sky');
  assert.equal(complete({ base: 'chibi' }).kind, 'human', '예전에 저장한 캐릭터는 사람 그대로');
  for (const p of presets) assert.deepEqual(clean(p.look), p.look, p.label);
});

test('여행 캐릭터 20종: 카탈로그, 그림 파일, 등록표가 모두 남녀 한 벌씩 맞는다', () => {
  const registry = readFileSync('src/features/character/travel/assets.ts', 'utf8');
  assert.equal(catalog.characterId.length, 20);
  for (const { id, label } of catalog.characterId) {
    assert.ok(registry.includes(`  ${id}: { name: '${label}'`), id);
    for (const { id: gender } of catalog.appearanceGender) for (const file of [`${id}-${gender}.webp`, `${id}-${gender}-portrait.webp`]) {
      assert.ok(registry.includes(`travel/${file}'`), file);
      assert.ok(existsSync('assets/characters/travel/' + file), file);
    }
  }
  assert.equal([...registry.matchAll(/require\(/g)].length, 80);
});

test('여행 캐릭터 모션: 앱의 재생표는 에셋 팩 640개를 검사한 표와 같다', () => {
  const script = readFileSync('scripts/characters/import_pack.py', 'utf8');
  for (const [name, { frames, loop }] of Object.entries(motions)) {
    assert.deepEqual(frames, JSON.parse(script.match(new RegExp(`'${name}': (\\[\\[.*\\]\\]),`))[1]), name);
    assert.equal(loop, name === 'idle' || name === 'walk');
  }
  assert.deepEqual(['idle', 'walk', 'run', 'jump', 'celebrate', 'love', 'eat'].map(motionFor), ['idle', 'walk', 'walk', 'jump', 'cheer', 'cheer', 'idle']);
  assert.deepEqual(['front', 'right', 'back', 'left'].map(directionFor), ['down', 'right', 'up', 'left']);
});

test('여행 캐릭터 선택: 종류와 외형을 따로 저장하고, 꾸며 둔 옷도 그대로 남는다', () => {
  const look = { base: 'travel', characterId: 'popo', appearanceGender: 'female', hair: 'bob', top: 'hoodie', accent: '#FF8FAB' };
  assert.deepEqual(lookOf(look), { ...look });
  assert.deepEqual(clean({ base: 'travel', characterId: 'unicorn', appearanceGender: 'x', level: 99, xp: 5 }), { base: 'travel' });
  assert.equal(randomLook(look).characterId, 'popo');
  assert.equal(complete(look).hair, 'bob');
  assert.equal(blank.base, 'travel');
  // A database that does not know the travellers yet still saves something it accepts.
  assert.deepEqual(savable(look, { base: ['chibi', 'boy', 'girl'], hair: ['bob'] }), { base: 'chibi', hair: 'bob', accent: '#FF8FAB' });
});

test('아직 DB에 없는 항목은 빼고 저장한다', () => {
  const look = { base: 'chibi', kind: 'bear', fur: 'honey', top: 'hanbok', hair: 'bob', accent: '#7FB3D5' };
  assert.deepEqual(savable(look, { hair: ['bob'], top: ['tee'] }), { base: 'chibi', hair: 'bob', accent: '#7FB3D5' });
  assert.deepEqual(savable(look, null), look);
});

test('GPS 공유 정책: 움직일 때 5초·8m, 멈춰 있으면 30초마다, 튀는 값은 버린다', () => {
  const at = (lat, lng, t, accuracy = 10) => ({ lat, lng, at: t, accuracy });
  const a = at(34.6687, 135.5013, 0);
  assert.ok(shouldSend(null, a));
  assert.ok(!shouldSend(a, at(34.66875, 135.5013, 3000)), '3초 만에는 보내지 않음');
  assert.ok(shouldSend(a, at(34.6688, 135.5013, 6000)), '11m 움직이고 6초면 보냄');
  assert.ok(!shouldSend(a, at(34.66871, 135.5013, 20000)), '멈춰 있으면 20초엔 보내지 않음');
  assert.ok(shouldSend(a, at(34.66871, 135.5013, 31000)), '멈춰 있어도 30초마다 살아 있음을 알림');
  assert.ok(!plausible(a, at(34.70, 135.5013, 5000)), '5초에 3.5km 점프는 무시');
  assert.ok(plausible(a, at(34.6697, 135.5013, 60000)), '1분에 110m는 걷기');
  assert.ok(!plausible(null, at(34.6, 135.5, 0, 500)), '오차 500m 위치는 공유하지 않음');
  assert.ok(Math.abs(distance(a, at(34.6697, 135.5013, 0)) - 111) < 2);
});

test('여행 상태: 끝/취소는 유지, 날짜가 지나면 완료, 시작일이나 시작 버튼이면 여행 중', () => {
  const trip = { start_date: '2027-03-01', end_date: '2027-03-04', timezone: 'Asia/Tokyo' };
  assert.equal(phaseOf({ ...trip, status: 'PLANNING' }, '2027-02-20'), 'PLANNING');
  assert.equal(phaseOf({ ...trip, status: 'ACTIVE' }, '2027-02-20'), 'ACTIVE');
  assert.equal(phaseOf({ ...trip, status: 'PLANNING' }, '2027-03-02'), 'ACTIVE');
  assert.equal(phaseOf({ ...trip, status: 'ACTIVE' }, '2027-03-05'), 'COMPLETED');
  assert.equal(phaseOf({ ...trip, status: 'CANCELLED' }, '2027-03-02'), 'CANCELLED');
  assert.equal(phaseOf(trip, '2027-02-01'), 'PLANNING', '상태가 없는 옛 서버');
});

test('코드: 친구 코드·여행 코드를 느슨하게 입력해도 알아보고, QR이 만들어진다', async () => {
  // social/api.ts imports React Query and the API client; the pure part is re-declared there and checked here.
  const source = readFileSync('src/features/social/api.ts', 'utf8');
  const body = source.slice(source.indexOf('export function normalizeCode'), source.indexOf('const live ='));
  const normalizeCode = new Function(body.replace('export function normalizeCode(text: string)', 'return function (text)'))();
  assert.equal(normalizeCode(' chan 7k29 '), 'CHAN-7K29');
  assert.equal(normalizeCode('https://x.app/join?friend=CHAN-7K29'), 'CHAN-7K29');
  assert.equal(normalizeCode('osaka-x7k29p'), 'OSAKA-X7K29P');
  assert.match(qrSvg('https://example.com/join?code=OSAKA-X7K29P'), /^<svg .*<path d="M/);
  // The server generates codes from the same unambiguous alphabet the app accepts.
  assert.ok(sql.includes("'23456789ABCDEFGHJKMNPQRSTUVWXYZ'"));
});

test('보안 계약: 새 테이블은 모두 RLS를 켜고, 위치·알림은 본인/같은 여행 멤버만 본다', () => {
  const tables = [...sql.matchAll(/create table public\.([a-z_]+)/g)].map(m => m[1]);
  for (const t of tables) {
    assert.ok(new RegExp(`(alter table public\\.${t} enable row level security|'${t}')`).test(sql), t + ' RLS');
  }
  assert.match(sql, /create policy own_notifications on public\.notifications for select to authenticated using\(user_id=\(select auth\.uid\(\)\)\)/);
  assert.match(sql, /grant execute on function public\.claim_push\(int\),public\.forget_push_token\(text\) to service_role/);
  assert.ok(!/grant [^;]*on public\.(member_locations|location_settings|route_points)[^;]* to authenticated/.test(sql), '위치 테이블 직접 접근 금지');
  // Sharing needs membership, an ACTIVE trip and consent; leaving removes location rows with the membership.
  assert.match(sql, /references public\.trip_members\(trip_id,user_id\) on delete cascade/);
  assert.match(sql, /public\.trip_phase_of\(target\)='ACTIVE'/);
});

test('백그라운드 공유 정책: 일반 15m·10초, 절전 60m·60초, 정지 시 5분마다만, 절전은 대략적 위치 허용', async () => {
  const { backgroundPlausible, backgroundShouldSend, backgroundUntil } = await import('../src/features/world/background-policy.ts');
  const at = (lat, t, accuracy = 10) => ({ lat, lng: 135.5013, at: t, accuracy });
  const a = at(34.6687, 0);
  assert.ok(backgroundShouldSend(null, a, false));
  assert.ok(!backgroundShouldSend(a, at(34.66880, 12_000), false), '11m는 아직');
  assert.ok(backgroundShouldSend(a, at(34.66885, 12_000), false), '16m·12초면 보냄');
  assert.ok(!backgroundShouldSend(a, at(34.66885, 12_000), true), '절전 모드는 60m 전엔 안 보냄');
  assert.ok(backgroundShouldSend(a, at(34.6694, 61_000), true), '절전 모드 78m·61초');
  assert.ok(!backgroundShouldSend(a, at(34.66871, 4 * 60_000), false), '멈춰 있으면 4분엔 안 보냄');
  assert.ok(backgroundShouldSend(a, at(34.66871, 5 * 60_000), false), '5분마다는 보냄');
  assert.ok(!backgroundShouldSend(a, at(34.67, -1000), false), '시간이 거꾸로면 무시');
  assert.ok(!backgroundPlausible(null, at(34.6, 0, 120), false), '일반 모드는 120m 오차 거부');
  assert.ok(backgroundPlausible(null, at(34.6, 0, 120), true), '절전 모드는 120m 오차 허용');
  assert.ok(!backgroundPlausible(a, at(34.75, 10_000), false), '10초에 9km 점프는 거부');
  const until = new Date(backgroundUntil('2027-03-04'));
  assert.equal(until.getDate(), 5, '마지막 날 다음 날까지');
  assert.equal(until.getHours(), 23);
});

test('연결 상태 안내: 오프라인·서버 깨우는 중·연결 실패, 대기 중인 기록 수', async () => {
  const { connectionMessage, useConnection } = await import('../src/stores/connection.ts');
  assert.equal(connectionMessage({ offline: false, server: 'ok' }, 0), null);
  assert.match(connectionMessage({ offline: true, server: 'ok' }, 2), /오프라인.*2건/);
  assert.match(connectionMessage({ offline: false, server: 'waking' }, 0), /깨우는 중/);
  assert.match(connectionMessage({ offline: false, server: 'down' }, 0), /자동으로 다시/);
  const done = useConnection.getState().started();
  useConnection.getState().answered(false);
  assert.equal(useConnection.getState().server, 'down');
  useConnection.getState().answered(true);
  done();
  assert.equal(useConnection.getState().server, 'ok');
});
