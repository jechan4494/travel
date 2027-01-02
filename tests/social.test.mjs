import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { catalog } from '../src/features/character/catalog.ts';
import { blank, clean, lookOf, savable } from '../src/features/character/look.ts';
import { directionFor, motionFor, motions } from '../src/features/character/travel/motions.ts';
import { distance, plausible, shouldSend } from '../src/features/world/gps-policy.ts';
import { phaseOf } from '../src/features/trips/model.ts';
import { qrSvg } from '../src/features/social/qr.ts';

const sql = ['202612240001_social', '202701030001_character_variety', '202701040001_travel_characters', '202701070001_hidden_couple'].map(f => readFileSync(`supabase/migrations/${f}.sql`, 'utf8')).join('\n');

test('캐릭터 카탈로그는 DB(character_items)와 같다: 앱에서 고를 수 있는 것만 저장된다', () => {
  const rows = [...sql.matchAll(/\('([a-zA-Z]+)','([a-z0-9-]+)','([^']+)',(null|'#[0-9A-F]{6}'),\d+\)/g)]
    .map(m => ({ slot: m[1], id: m[2], label: m[3] }))
    // A later migration may rename one in place.
    .reduce((all, r) => { const i = all.findIndex(x => x.slot === r.slot && x.id === r.id); if (i < 0) all.push(r); else all[i] = r; return all; }, []);
  assert.ok(rows.length > 60);
  for (const [slot, items] of Object.entries(catalog)) {
    // The dress-up character is gone from the app; the database keeps it for looks saved then.
    assert.deepEqual(items, rows.filter(r => r.slot === slot && r.id !== 'chibi').map(({ id, label }) => ({ id, label })), slot);
  }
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

test('캐릭터 선택: 종류와 외형을 따로 저장하고, 모르는 값은 버린다', () => {
  const look = { base: 'travel', characterId: 'popo', appearanceGender: 'female', accent: '#FF8FAB' };
  assert.deepEqual(lookOf(look), look);
  assert.deepEqual(clean({ base: 'travel', characterId: 'unicorn', appearanceGender: 'x', level: 99, accent: 'red' }), { base: 'travel', characterId: 'luka' });
  assert.deepEqual(lookOf({ base: 'boy' }), { base: 'boy' });
  assert.equal(lookOf({ base: 'dragon' }), null);
  assert.equal(lookOf('boy'), null);
  assert.equal(blank.base, 'travel');
  // A database that does not know the travellers yet still saves something it accepts.
  assert.deepEqual(savable(look, { base: ['boy', 'girl'] }), { base: 'boy', accent: '#FF8FAB' });
  assert.deepEqual(savable(look, null), look);
});

test('없어진 꾸미기 캐릭터로 저장한 사람은 첫 여행 캐릭터로 보이고, 이름표 색은 남는다', () => {
  assert.deepEqual(lookOf({ base: 'chibi', hair: 'bob', top: 'hoodie', accent: '#FF8FAB' }), { base: 'travel', characterId: 'luka', accent: '#FF8FAB' });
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
