// SQL tests on a real local PostgreSQL (not PGlite): every supabase/tests/*.sql, the upgrade check for
// 202612240001, its rollback (apply → down → schema equals the one before → re-apply), and a rebuild check
// (building twice from scratch gives the same schema). Each scenario uses its own throwaway database.
// Never point this at a real Supabase database.
// Usage: node sqltest.mjs <repo>     env: PGPORT (55499), PGBIN (folder with psql/pg_dump)
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { stub } from './stub.mjs';

const repo = process.argv[2] ?? '../..';
const port = process.env.PGPORT ?? '55499';
const bin = process.env.PGBIN ?? 'C:/Program Files/PostgreSQL/18/bin';
const SPLIT = '202612240001';
const migrations = join(repo, 'supabase', 'migrations');
const all = readdirSync(migrations).filter(f => f.endsWith('.sql')).sort();
const results = [];

const admin = () => new pg.Client({ host: '127.0.0.1', port: +port, user: 'postgres', database: 'postgres' });
async function fresh(name) {
  const c = admin(); await c.connect();
  await c.query(`drop database if exists ${name} with (force)`);
  await c.query(`create database ${name}`);
  await c.end();
  const d = new pg.Client({ host: '127.0.0.1', port: +port, user: 'postgres', database: name });
  await d.connect();
  await d.query(stub);
  return d;
}
const apply = async (db, files) => { for (const f of files) await db.query(readFileSync(join(migrations, f), 'utf8')); };
const psql = (name, file) => execFileSync(join(bin, 'psql'), ['-h', '127.0.0.1', '-p', port, '-U', 'postgres', '-d', name,
  '-v', 'ON_ERROR_STOP=1', '-q', '-X', '-f', file], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
// Schema only, without ownership noise, so two databases can be compared line by line.
const schema = name => execFileSync(join(bin, 'pg_dump'), ['-h', '127.0.0.1', '-p', port, '-U', 'postgres', '-d', name,
  '--schema-only', '--no-owner', '--no-privileges', '-n', 'public', '-n', 'storage', '-n', 'realtime'], { encoding: 'utf8' })
  .split(/\r?\n/).filter(l => !l.startsWith('--') && !/^\\(un)?restrict /.test(l) && l.trim()).join('\n');
const privileges = async db => (await db.query(`
  select format('%s %s %s', p.proname, pg_get_function_identity_arguments(p.oid), coalesce(p.proacl::text,'')) as line
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' order by 1`)).rows.map(r => r.line).join('\n');

async function scenario(label, run) {
  const t0 = Date.now();
  try { await run(); results.push([label, 'PASS', Date.now() - t0]); console.log('PASS', label); }
  catch (e) { results.push([label, 'FAIL', Date.now() - t0]); console.log('FAIL', label, '\n ', String(e.stderr || e.message).trim().split('\n').slice(-4).join('\n  ')); process.exitCode = 1; }
}

// 1. Every SQL test on its own fresh database with all migrations (each test is one transaction).
for (const test of readdirSync(join(repo, 'supabase', 'tests')).filter(f => f.endsWith('.sql')).sort()) {
  await scenario('test ' + test, async () => {
    const db = await fresh('tq_test'); await apply(db, all); await db.end();
    psql('tq_test', join(repo, 'supabase', 'tests', test));
  });
}
// 2. All tests one after another on the same database, as CI runs them (no test may leave state behind).
await scenario('all tests in sequence on one database', async () => {
  const db = await fresh('tq_seq'); await apply(db, all); await db.end();
  for (const test of readdirSync(join(repo, 'supabase', 'tests')).filter(f => f.endsWith('.sql')).sort())
    psql('tq_seq', join(repo, 'supabase', 'tests', test));
});
// 3. Upgrade: live data from before the social migration survives it.
await scenario(`upgrade over existing data (${SPLIT})`, async () => {
  const db = await fresh('tq_upgrade');
  await apply(db, all.filter(f => f < SPLIT)); await db.end();
  psql('tq_upgrade', join(repo, 'supabase', 'tests', 'upgrade', 'before_social.sql'));
  const again = new pg.Client({ host: '127.0.0.1', port: +port, user: 'postgres', database: 'tq_upgrade' }); await again.connect();
  await apply(again, all.filter(f => f >= SPLIT)); await again.end();
  psql('tq_upgrade', join(repo, 'supabase', 'tests', 'upgrade', 'after_social.sql'));
});
// 4. Rollback: apply → down gives back the schema and function privileges from before; re-applying works and tests pass.
await scenario(`rollback ${SPLIT} and re-apply`, async () => {
  const before = await fresh('tq_before'); await apply(before, all.filter(f => f < SPLIT));
  const beforeAcl = await privileges(before); await before.end();
  const db = await fresh('tq_rollback'); await apply(db, all);
  // Later migrations come off first, newest first (each has its own down file next to the social one).
  const downs = readdirSync(join(repo, 'supabase', 'rollback')).filter(f => f.endsWith('_down.sql') && f > SPLIT + '_social_down.sql')
    .sort().reverse();
  for (const f of downs) await db.query(readFileSync(join(repo, 'supabase', 'rollback', f), 'utf8'));
  await db.query(readFileSync(join(repo, 'supabase', 'rollback', `${SPLIT}_social_down.sql`), 'utf8'));
  const afterAcl = await privileges(db); await db.end();
  const lines = n => schema(n).split('\n').map(l => l.replace(/,$/, ''));
  const a = lines('tq_before'), b = lines('tq_rollback');
  // The rollback keeps added columns and the avatars bucket on purpose (data preservation); report everything else.
  const extra = b.filter(l => !a.includes(l)), missing = a.filter(l => !b.includes(l));
  // Kept on purpose: added columns ("name type ...") and the CHECK constraints that belong to them.
  const allowed = l => /^\s+\w+ [a-z]/.test(l) && !/^\s+CONSTRAINT /.test(l) || /^\s+CONSTRAINT \w+_check CHECK /.test(l);
  // ...and foreign keys on those kept columns.
  const keptColumns = new Set(extra.filter(allowed).map(l => l.trim().split(' ')[0]));
  const keptKey = l => { const m = l.match(/ADD CONSTRAINT \w+_fkey FOREIGN KEY \((\w+)\)/); return !!m && keptColumns.has(m[1]); };
  const unexpected = [...extra.filter(l => !allowed(l) && !keptKey(l)).map(l => '+ ' + l), ...missing.map(l => '- ' + l)];
  if (unexpected.length) throw Error('schema differs after rollback:\n' + unexpected.slice(0, 60).join('\n'));
  if (beforeAcl !== afterAcl) throw Error('function privileges differ after rollback');
  const again = new pg.Client({ host: '127.0.0.1', port: +port, user: 'postgres', database: 'tq_rollback' }); await again.connect();
  await apply(again, all.filter(f => f >= SPLIT)); await again.end();
  psql('tq_rollback', join(repo, 'supabase', 'tests', 'social.sql'));
});
// 5. Rebuild: two fresh builds give the same schema (migrations are deterministic).
await scenario('rebuild from scratch is deterministic', async () => {
  const x = await fresh('tq_build1'); await apply(x, all); await x.end();
  const y = await fresh('tq_build2'); await apply(y, all); await y.end();
  if (schema('tq_build1') !== schema('tq_build2')) throw Error('two builds differ');
});
// 6. A failing migration leaves nothing behind (each migration is one transaction): break the last one on purpose.
await scenario('failed migration rolls back completely', async () => {
  const db = await fresh('tq_atomic'); await apply(db, all.slice(0, -1));
  const last = readFileSync(join(migrations, all.at(-1)), 'utf8');
  const broken = last.replace(/\bcommit;\s*$/i, 'select 1/0;\ncommit;');
  if (broken === last) throw Error('last migration has no trailing commit to break');
  const before = await privileges(db);
  await db.query(broken).then(() => { throw Error('broken migration succeeded'); }, () => {});
  await db.query('rollback').catch(() => {});
  if (await privileges(db) !== before) throw Error('a failed migration left changes behind');
  await db.end();
});

// 7. Requests at the same moment (separate connections, real row locks): nobody gets XP twice, a pair of
// mutual friend requests ends as one friendship, a burst of join requests files one request per person,
// approving twice adds one member, and two edits of the same quest revision let exactly one through.
await scenario('concurrent requests', async () => {
  const setup = await fresh('tq_race'); await apply(setup, all);
  const A = '00000000-0000-4000-8000-0000000000e1', B = '00000000-0000-4000-8000-0000000000e2', C = '00000000-0000-4000-8000-0000000000e3';
  await setup.query(`insert into auth.users(id,email) values($1,'a@race.test'),($2,'b@race.test'),($3,'c@race.test')`, [A, B, C]);
  await setup.end();
  const as = async (user, sql, params = []) => {
    const db = new pg.Client({ host: '127.0.0.1', port: +port, user: 'postgres', database: 'tq_race' }); await db.connect();
    try {
      await db.query('begin'); await db.query('set local role authenticated');
      await db.query(`select set_config('request.jwt.claim.sub',$1,true)`, [user]);
      const r = await db.query(sql, params); await db.query('commit'); return { ok: true, row: r.rows[0] };
    } catch (e) { await db.query('rollback').catch(() => {}); return { ok: false, code: e.code, message: e.message }; }
    finally { await db.end(); }
  };
  const expectOnly = (results, codes, what) => {
    const odd = results.filter(r => !r.ok && !codes.includes(r.code));
    if (odd.length) throw Error(`${what}: unexpected errors ${JSON.stringify(odd.map(r => r.code + ' ' + r.message))}`);
  };
  // A's trip with B in it, and a place-free quest.
  const trip = (await as(A, `insert into public.trips(name,country,city,start_date,end_date,timezone)
    values('경쟁 테스트','일본','오사카',current_date,current_date+3,'Asia/Tokyo') returning id`)).row.id;
  const code = (await as(A, `select public.trip_action($1,gen_random_uuid(),'invite','{}')->>'code' as code`, [trip])).row.code;
  // Five join requests from B and five from C at once: one pending request each, no unique-violation leaks.
  const joins = await Promise.all([...Array(5)].flatMap(() => [B, C].map(u => as(u, `select public.redeem_invite($1) as r`, [code]))));
  expectOnly(joins, ['PT409', 'PT429', '40001', '40P01'], 'join burst');
  const pendingRows = await as(A, `select jsonb_array_length(public.join_requests($1)) as n`, [trip]);
  if (pendingRows.row.n !== 2) throw Error('pending join requests: ' + pendingRows.row.n);
  // Approving B twice at once: B is a member once.
  const approve = await Promise.all([0, 1].map(() => as(A, `select public.answer_join($1,$2,true)`, [trip, B])));
  expectOnly(approve, ['PT404', 'PT409'], 'double approve');
  const members = await as(A, `select jsonb_array_length(public.trip_snapshot($1)->'members') as n`, [trip]);
  if (members.row.n !== 2) throw Error('members after double approve: ' + members.row.n);
  // Both complete the same quest at the same revision with different request ids: XP is granted once.
  const quest = (await as(A, `select (public.trip_action($1,gen_random_uuid(),'quest_create',
    jsonb_build_object('name','산책','kind','SUB','priority',3,'reward',50))->>'id') as id`, [trip])).row.id;
  // Every quest needs a proof (202612250001): this place-free one is proven by a record.
  await as(A, `select public.trip_action($1,gen_random_uuid(),'record',jsonb_build_object('kind','other','together',true,
    'quest_id',$2::uuid,'manual',true))`, [trip, quest]);
  const rev = (await as(A, `select (x->>'revision')::int as rev from jsonb_array_elements(public.trip_snapshot($1)->'quests') x
    where x->>'id'=$2`, [trip, quest])).row.rev;
  const done = await Promise.all([A, B, A, B].map(u => as(u, `select public.trip_action($1,gen_random_uuid(),'quest_status',
    jsonb_build_object('id',$2::uuid,'revision',$3::int,'status','COMPLETED')) as r`, [trip, quest, rev])));
  expectOnly(done, ['PT409'], 'double completion');
  if (done.filter(r => r.ok).length !== 1) throw Error('completions accepted: ' + done.filter(r => r.ok).length);
  const xp = await as(A, `select (public.trip_snapshot($1)->>'xp')::int as xp`, [trip]);
  if (xp.row.xp !== 50) throw Error('xp after racing completions: ' + xp.row.xp);
  // Two people edit the same quest revision: one wins, the other gets a conflict (no lost update).
  const quest2 = (await as(A, `select (public.trip_action($1,gen_random_uuid(),'quest_create',
    jsonb_build_object('name','타코야키','kind','SUB','priority',3,'reward',50))->>'id') as id`, [trip])).row.id;
  const rev2 = (await as(A, `select (x->>'revision')::int as rev from jsonb_array_elements(public.trip_snapshot($1)->'quests') x
    where x->>'id'=$2`, [trip, quest2])).row.rev;
  const edits = await Promise.all([[A, '타코야키 먹기'], [B, '타코야키 두 접시']].map(([u, name]) => as(u, `select public.trip_action($1,
    gen_random_uuid(),'quest_edit',jsonb_build_object('id',$2::uuid,'revision',$3::int,'name',$4::text,'kind','SUB','priority',3,'reward',50)) as r`, [trip, quest2, rev2, name])));
  expectOnly(edits, ['PT409'], 'racing edits');
  if (edits.filter(r => r.ok).length !== 1) throw Error('edits accepted: ' + edits.filter(r => r.ok).length + ' ' + JSON.stringify(edits));
  // One traveller ends the same expedition on many screens at once, while more is being written: each reward is paid once.
  await Promise.all([...Array(6)].map((_, i) => as(A, `select public.trip_action($1,gen_random_uuid(),'note',jsonb_build_object('body',repeat('가',40+$2::int)))`, [trip, i])));
  const spot = (await as(A, `select public.trip_action($1,gen_random_uuid(),'spot','{"name":"성","category":"sight","lat":34.69,"lng":135.5}')->>'id' as id`, [trip])).row.id;
  await Promise.all([...Array(4)].map(() => as(A, `select public.trip_action($1,gen_random_uuid(),'visit',jsonb_build_object('saved_id',$2::uuid,'manual',true))`, [trip, spot])));
  const before = (await as(A, `select (public.traveler()->>'xp')::int as xp`)).row.xp;
  if (before < 75 || before > 175) throw Error('quests paid: ' + before);
  const ends = await Promise.all([...Array(8)].map(() => as(A, `select public.expedition_finish($1) as r`, [trip])));
  expectOnly(ends, [], 'finish');
  const gained = ends.reduce((n, r) => n + r.row.r.gained, 0), total = (await as(A, `select (public.traveler()->>'xp')::int as xp`)).row.xp;
  if (!gained || ends.filter(r => r.row.r.gained).length !== 1 || total !== before + gained) throw Error(`finish: ${before} + ${gained} is not ${total}`);
  // A and C ask each other to be friends at the same moment: one friendship pair, both directions.
  const asks = await Promise.all([[A, C], [C, A], [A, C], [C, A]].map(([u, t]) => as(u, `select public.request_friend($1,'friend') as r`, [t])));
  expectOnly(asks, ['PT409', 'PT429'], 'mutual friend requests');
  const admin2 = new pg.Client({ host: '127.0.0.1', port: +port, user: 'postgres', database: 'tq_race' }); await admin2.connect();
  const pairs = (await admin2.query(`select count(*)::int as n from public.friendships where (user_id=$1 and friend_id=$2) or (user_id=$2 and friend_id=$1)`, [A, C])).rows[0].n;
  const open = (await admin2.query(`select count(*)::int as n from public.friend_requests where status='pending' and from_user in ($1,$2) and to_user in ($1,$2)`, [A, C])).rows[0].n;
  await admin2.end();
  if (pairs !== 2 || open !== 0) throw Error(`friendship rows ${pairs} (want 2), pending ${open} (want 0)`);
});

const c = admin(); await c.connect();
for (const n of ['tq_test', 'tq_seq', 'tq_upgrade', 'tq_before', 'tq_rollback', 'tq_build1', 'tq_build2', 'tq_atomic', 'tq_race'])
  await c.query(`drop database if exists ${n} with (force)`);
await c.end();
console.log(`\n${results.filter(r => r[1] === 'PASS').length}/${results.length} passed`);
