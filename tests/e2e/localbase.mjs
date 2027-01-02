// A small local stand-in for Supabase, for multi-user E2E tests on this computer only.
// Real Postgres (all repo migrations, real RLS and SECURITY DEFINER functions) behind:
//   /auth/v1      signup, password/refresh token, user, logout       (HS256 JWT, auto-confirmed)
//   /rest/v1      rpc/<fn> and simple table reads/writes, run as the caller's role with its JWT claims
//   /storage/v1   upload, remove, signed URLs (storage.objects rows checked by the real storage policies)
//   /realtime/v1  Phoenix websocket: broadcast (private channels authorised by realtime.messages policies),
//                 postgres_changes (per-row RLS check for the subscriber)
// Usage: node localbase.mjs <repo> [--reset]    env: PGPORT (55499), PORT (54400)
import http from 'node:http';
import { randomUUID, createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync, existsSync, unlinkSync } from 'node:fs';
import { join, dirname } from 'node:path';
import pg from 'pg';
import { WebSocketServer } from 'ws';
import { SignJWT, jwtVerify } from 'jose';
import { stub } from './stub.mjs';

const repo = process.argv[2];
const PORT = +(process.env.PORT ?? 54400);
const secret = new TextEncoder().encode('local-e2e-secret-not-for-production-000000');
const ANON = 'sb_publishable_local_e2e';
const SERVICE = 'sb_secret_local_e2e';
const files = join(dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1')), 'objects');
mkdirSync(files, { recursive: true });
const pool = new pg.Pool({ host: '127.0.0.1', port: +(process.env.PGPORT ?? 55499), user: 'postgres', database: 'postgres', max: 20 });
const log = (...a) => { if (process.env.QUIET !== '1') console.log(new Date().toISOString().slice(11, 23), ...a); };

// ---------- database setup ----------
// Change feed for postgres_changes: every table in the publication notifies the gateway.
const feed = `
create or replace function public.e2e_feed() returns trigger language plpgsql security definer as $f$
begin
  perform pg_notify('e2e_changes', json_build_object('table', tg_table_name, 'type', tg_op,
    'new', case when tg_op <> 'DELETE' then to_jsonb(new) end, 'old', case when tg_op <> 'INSERT' then to_jsonb(old) end)::text);
  return null;
end $f$;
revoke all on function public.e2e_feed() from public, anon, authenticated;
do $f$ declare t record; begin
  for t in select schemaname, tablename from pg_publication_tables where pubname = 'supabase_realtime' loop
    execute format('drop trigger if exists e2e_feed on %I.%I', t.schemaname, t.tablename);
    execute format('create trigger e2e_feed after insert or update or delete on %I.%I for each row execute function public.e2e_feed()', t.schemaname, t.tablename);
  end loop;
end $f$;
`;

// A travel day opens with its briefing once. Flows about other things start with it seen; a trip with 브리핑 in its name does not.
const seen = `
create or replace function public.e2e_seen() returns trigger language plpgsql security definer as $f$
begin
  insert into public.trip_days(trip_id,user_id,day,briefed_at)
   select t.id,new.user_id,d::date,now() from public.trips t,generate_series(t.start_date,t.end_date,interval '1 day') d
   where t.id=new.trip_id and t.name not like '%브리핑%' on conflict do nothing;
  return null;
end $f$;
revoke all on function public.e2e_seen() from public, anon, authenticated;
create trigger e2e_seen after insert on public.trip_members for each row execute function public.e2e_seen();
`;

async function setup() {
  const c = await pool.connect();
  try {
    const ready = (await c.query(`select to_regclass('public.trips') is not null as ok`)).rows[0].ok;
    if (ready && !process.argv.includes('--reset')) { await c.query(feed); log('database ready (kept)'); return; }
    await c.query('drop schema if exists public cascade; drop schema if exists auth cascade; drop schema if exists storage cascade; drop schema if exists realtime cascade; drop schema if exists extensions cascade; drop publication if exists supabase_realtime; create schema public; grant usage, create on schema public to public;');
    await c.query(stub);
    const dir = join(repo, 'supabase', 'migrations');
    for (const file of readdirSync(dir).sort()) {
      try { await c.query(readFileSync(join(dir, file), 'utf8')); }
      catch (e) { console.error('MIGRATION FAILED', file, e.message); process.exit(1); }
    }
    await c.query(feed);
    await c.query(seen);
    log('database built from', readdirSync(dir).length, 'migrations');
  } finally { c.release(); }
}

// ---------- helpers ----------
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info, prefer, range, x-upsert, accept-profile, content-profile, cache-control, x-supabase-api-version',
  'Access-Control-Allow-Methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS',
  'Access-Control-Expose-Headers': 'content-range, x-supabase-api-version',
};
function send(res, status, body, headers = {}) {
  const raw = body === undefined ? '' : Buffer.isBuffer(body) ? body : JSON.stringify(body);
  res.writeHead(status, { ...cors, ...(Buffer.isBuffer(body) ? {} : { 'Content-Type': 'application/json' }), ...headers });
  res.end(raw);
}
const readBody = req => new Promise(resolve => { const parts = []; req.on('data', d => parts.push(d)); req.on('end', () => resolve(Buffer.concat(parts))); });
const hash = p => createHash('sha256').update('e2e:' + p).digest('hex');

/** Every session of a person, people with Kakao, and the last mail to each address. In memory: this is a stand-in. */
const sessions = new Map(), kakao = new Set(), mails = new Map();
async function token(user, sessionId = randomUUID()) {
  sessions.set(user.id, (sessions.get(user.id) ?? new Set()).add(sessionId));
  const now = Math.floor(Date.now() / 1000);
  const ttl = +(process.env.TOKEN_TTL ?? 3600);
  const access = await new SignJWT({ sub: user.id, role: 'authenticated', aud: 'authenticated', email: user.email, session_id: sessionId })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' }).setIssuedAt(now).setExpirationTime(now + ttl).sign(secret);
  const refresh = Buffer.from(JSON.stringify({ u: user.id, s: sessionId, r: randomUUID() })).toString('base64url');
  return { access_token: access, token_type: 'bearer', expires_in: ttl, expires_at: now + ttl, refresh_token: refresh, user: userJson(user) };
}
const userJson = u => ({ id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, email_confirmed_at: u.email_confirmed_at,
  confirmed_at: u.email_confirmed_at, user_metadata: u.raw_user_meta_data ?? {}, app_metadata: { provider: 'email', providers: ['email'] },
  identities: [...(u.email?.startsWith('kakao.') ? [] : ['email']), ...(kakao.has(u.id) ? ['kakao'] : [])].map(provider => ({ id: u.id, identity_id: u.id, user_id: u.id, provider, identity_data: {} })), created_at: u.created_at, updated_at: u.created_at });
const revoked = new Set();

/** Who is calling: service role (secret key), a signed-in user (valid JWT), or anon. */
async function caller(req) {
  const key = req.headers.apikey ?? '';
  const bearer = (req.headers.authorization ?? '').replace(/^Bearer /i, '');
  if (key === SERVICE || bearer === SERVICE) return { role: 'service_role', claims: { role: 'service_role' } };
  if (bearer && bearer !== ANON) {
    try {
      const { payload } = await jwtVerify(bearer, secret, { audience: 'authenticated' });
      if (revoked.has(payload.session_id)) return { error: 401 };
      return { role: 'authenticated', claims: payload, uid: payload.sub };
    } catch { return { error: 401 }; }
  }
  if (key !== ANON) return { error: 401 };
  return { role: 'anon', claims: { role: 'anon' } };
}

/** Run fn(client) inside a transaction as the caller, like PostgREST does. */
async function as(who, fn) {
  const c = await pool.connect();
  try {
    await c.query('begin');
    await c.query(`select set_config('role', $1, true), set_config('request.jwt.claims', $2, true),
      set_config('request.jwt.claim.sub', $3, true), set_config('request.jwt.claim.role', $1, true)`,
      [who.role, JSON.stringify(who.claims), who.uid ?? '']);
    const result = await fn(c);
    await c.query('commit');
    return result;
  } catch (e) { await c.query('rollback').catch(() => {}); throw e; }
  finally { c.release(); }
}

function pgError(res, e) {
  const code = e.code ?? '';
  let status = 400;
  if (/^PT\d{3}$/.test(code)) status = +code.slice(2);
  else if (code === '42501') status = 403;
  else if (code === '23505' || code === '23503' || code === '40001') status = 409;
  else if (code === '42883' || code === '42P01' || code === 'PGRST202') status = 404;
  else if (code.startsWith('08') || code === '57014') status = 503;
  else if (code === '' ) status = 500;
  return send(res, status, { code, message: e.message, details: e.detail ?? null, hint: e.hint ?? null });
}

// ---------- REST ----------
const procCache = new Map();
async function proc(name) {
  if (procCache.has(name)) return procCache.get(name);
  const { rows } = await pool.query(`
    select p.proargnames as names, p.pronargs as n, p.proretset as set, p.prokind,
      (select array_agg(format_type(t, null) order by i) from unnest(p.proargtypes) with ordinality a(t, i)) as types,
      t.typtype, t.typname = 'void' as void, p.provariadic
    from pg_proc p join pg_namespace s on s.oid = p.pronamespace join pg_type t on t.oid = p.prorettype
    where s.nspname = 'public' and p.proname = $1`, [name]);
  procCache.set(name, rows);
  return rows;
}
async function rpc(req, res, who, name, body) {
  const candidates = await proc(name);
  const args = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  const keys = Object.keys(args);
  const p = candidates.find(c => keys.every(k => (c.names ?? []).slice(0, c.n).includes(k)));
  if (!p) return send(res, 404, { code: 'PGRST202', message: `Could not find the function public.${name}` });
  const params = [JSON.stringify(args)];
  const parts = [];
  (p.names ?? []).slice(0, p.n).forEach((arg, i) => {
    if (!keys.includes(arg)) return;
    const type = p.types[i];
    const v = `($1::jsonb)->'${arg.replace(/'/g, "''")}'`;
    const value = /^jsonb?$/.test(type) ? `(${v})::${type}`
      : type.endsWith('[]') ? `(case when jsonb_typeof(${v}) = 'array' then array(select jsonb_array_elements_text(${v})) end)::${type}`
      : `(($1::jsonb)->>'${arg.replace(/'/g, "''")}')::${type}`;
    parts.push(`"${arg}" => ${value}`);
  });
  const callExpr = `public."${name}"(${parts.join(', ')})`;
  const sql = p.void ? `select ${callExpr}`
    : p.set ? (p.typtype === 'c' || p.typtype === 'p' ? `select coalesce(jsonb_agg(to_jsonb(r)), '[]') as v from ${callExpr} r`
      : `select coalesce(jsonb_agg(r.v), '[]') as v from ${callExpr} as r(v)`)
    : `select to_jsonb(${callExpr}) as v`;
  try {
    const rows = await as(who, c => c.query(sql, parts.length ? params : []));
    if (p.void) return send(res, 204);
    return send(res, 200, rows.rows[0].v);
  } catch (e) { return pgError(res, e); }
}
const ident = s => { if (!/^[a-z_][a-z0-9_]*$/.test(s)) throw Object.assign(new Error('bad identifier ' + s), { code: '42601' }); return `"${s}"`; };
function filters(search, params) {
  const where = [];
  for (const [k, raw] of search) {
    if (['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'].includes(k)) continue;
    const m = raw.match(/^(not\.)?(eq|neq|gt|gte|lt|lte|in|is|like|ilike)\.(.*)$/s);
    if (!m) throw Object.assign(new Error('bad filter ' + k), { code: '42601' });
    const [, not, op, val] = m;
    let expr;
    if (op === 'in') {
      const items = val.replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/^"|"$/g, ''));
      params.push(items); expr = `${ident(k)}::text = any($${params.length}::text[])`;
    } else if (op === 'is') expr = `${ident(k)} is ${val === 'null' ? 'null' : val === 'true' ? 'true' : 'false'}`;
    else {
      params.push(val);
      const sqlop = { eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=', like: 'like', ilike: 'ilike' }[op];
      expr = `${ident(k)}::text ${sqlop} $${params.length}`;
      if (['gt', 'gte', 'lt', 'lte'].includes(op)) expr = `${ident(k)} ${sqlop} $${params.length}`;
    }
    where.push(not ? `not (${expr})` : expr);
  }
  return where.length ? ' where ' + where.join(' and ') : '';
}
async function table(req, res, who, name, search, body) {
  try {
    const t = `public.${ident(name)}`;
    const params = [];
    const select = search.get('select');
    const cols = !select || select === '*' ? '*' : select.split(',').map(s => ident(s.trim())).join(', ');
    let sql;
    if (req.method === 'GET') {
      const order = search.get('order');
      const orderSql = order ? ' order by ' + order.split(',').map(o => { const [c, d] = o.split('.'); return ident(c) + (d === 'desc' ? ' desc' : ' asc'); }).join(', ') : '';
      const limit = search.get('limit') ? ` limit ${+search.get('limit')}` : '';
      sql = `select coalesce(jsonb_agg(to_jsonb(r)), '[]') as v from (select ${cols} from ${t}${filters(search, params)}${orderSql}${limit}) r`;
    } else if (req.method === 'POST') {
      const rows = Array.isArray(body) ? body : [body];
      params.push(JSON.stringify(rows));
      sql = `with ins as (insert into ${t} select * from jsonb_populate_recordset(null::${t}, $1::jsonb) returning *) select coalesce(jsonb_agg(to_jsonb(ins)), '[]') as v from ins`;
      // Only the columns given: let defaults fill the rest.
      const keys = [...new Set(rows.flatMap(r => Object.keys(r)))].map(ident).join(', ');
      sql = `with ins as (insert into ${t} (${keys}) select ${keys} from jsonb_populate_recordset(null::${t}, $1::jsonb) returning *) select coalesce(jsonb_agg(to_jsonb(ins)), '[]') as v from ins`;
    } else if (req.method === 'PATCH') {
      params.push(JSON.stringify(body));
      const sets = Object.keys(body).map(k => `${ident(k)} = (jsonb_populate_record(null::${t}, $1::jsonb)).${ident(k)}`).join(', ');
      sql = `with up as (update ${t} set ${sets}${filters(search, params)} returning *) select coalesce(jsonb_agg(to_jsonb(up)), '[]') as v from up`;
    } else if (req.method === 'DELETE') {
      sql = `with del as (delete from ${t}${filters(search, params)} returning *) select coalesce(jsonb_agg(to_jsonb(del)), '[]') as v from del`;
    } else return send(res, 405, {});
    const out = await as(who, c => c.query(sql, params));
    const v = out.rows[0].v;
    if (req.headers.accept === 'application/vnd.pgrst.object+json') return v.length === 1 ? send(res, 200, v[0]) : send(res, 406, { code: 'PGRST116', message: 'not one row' });
    if (req.method !== 'GET' && !/return=representation/.test(req.headers.prefer ?? '')) return send(res, 201);
    return send(res, req.method === 'POST' ? 201 : 200, v);
  } catch (e) { return pgError(res, e); }
}

// ---------- storage ----------
const objectFile = (bucket, name) => join(files, bucket, ...name.split('/'));
const signed = new Map();
async function storage(req, res, who, path, body) {
  let m;
  if (req.method === 'POST' && (m = path.match(/^object\/sign\/([^/]+)\/(.+)$/))) {
    const [, bucket, name] = m.map(decodeURIComponent);
    const visible = await as(who, c => c.query('select 1 from storage.objects where bucket_id=$1 and name=$2', [bucket, name])).catch(() => ({ rows: [] }));
    if (!visible.rows.length) return send(res, 400, { statusCode: '404', error: 'not_found', message: 'Object not found' });
    const t = randomUUID();
    signed.set(t, { bucket, name, until: Date.now() + (JSON.parse(body.toString() || '{}').expiresIn ?? 60) * 1000 });
    return send(res, 200, { signedURL: `/object/sign/${encodeURIComponent(bucket)}/${name.split('/').map(encodeURIComponent).join('/')}?token=${t}` });
  }
  if (req.method === 'GET' && (m = path.match(/^object\/sign\/([^/]+)\/([^?]+)/))) {
    const t = new URL(req.url, 'http://x').searchParams.get('token');
    const s = signed.get(t);
    if (!s || s.until < Date.now() || !existsSync(objectFile(s.bucket, s.name))) return send(res, 400, { error: 'invalid token' });
    return send(res, 200, readFileSync(objectFile(s.bucket, s.name)), { 'Content-Type': 'image/jpeg' });
  }
  if ((req.method === 'POST' || req.method === 'PUT') && (m = path.match(/^object\/([^/]+)\/(.+)$/))) {
    const [, bucket, name] = m.map(decodeURIComponent);
    let data = body;
    const type = req.headers['content-type'] ?? '';
    if (type.startsWith('multipart/form-data')) {
      const boundary = '--' + type.split('boundary=')[1];
      const text = body.toString('latin1');
      const start = text.indexOf('\r\n\r\n', text.indexOf(boundary)) + 4;
      const end = text.indexOf('\r\n' + boundary, start);
      data = Buffer.from(text.slice(start, end), 'latin1');
    }
    const limit = (await pool.query('select file_size_limit from storage.buckets where id=$1', [bucket])).rows[0]?.file_size_limit;
    if (limit && data.length > limit) return send(res, 413, { statusCode: '413', error: 'Payload too large', message: 'The object exceeded the maximum allowed size' });
    try {
      await as(who, c => c.query('insert into storage.objects(bucket_id, name, owner, owner_id, metadata) values ($1,$2,$3::uuid,$3::text,$4)',
        [bucket, name, who.uid ?? null, JSON.stringify({ size: data.length, mimetype: 'image/jpeg' })]));
    } catch (e) {
      return send(res, e.code === '23505' ? 409 : 403, { statusCode: e.code === '23505' ? '409' : '403', error: 'Unauthorized', message: e.message });
    }
    mkdirSync(dirname(objectFile(bucket, name)), { recursive: true });
    writeFileSync(objectFile(bucket, name), data);
    return send(res, 200, { Key: `${bucket}/${name}`, Id: randomUUID() });
  }
  if (req.method === 'DELETE' && (m = path.match(/^object\/([^/]+)$/))) {
    const bucket = decodeURIComponent(m[1]);
    const { prefixes = [] } = JSON.parse(body.toString() || '{}');
    const out = await as(who, c => c.query('delete from storage.objects where bucket_id=$1 and name = any($2) returning name', [bucket, prefixes]))
      .catch(() => ({ rows: [] }));
    for (const r of out.rows) { try { unlinkSync(objectFile(bucket, r.name)); } catch { /* gone */ } }
    return send(res, 200, out.rows.map(r => ({ name: r.name, bucket_id: bucket })));
  }
  return send(res, 404, { error: 'not supported in local stack: ' + path });
}

// ---------- auth ----------
async function auth(req, res, path, search, body) {
  const json = body.length ? JSON.parse(body.toString()) : {};
  if (path === 'signup' && req.method === 'POST') {
    const email = String(json.email ?? '').trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+$/.test(email) || String(json.password ?? '').length < 6)
      return send(res, 422, { code: 422, error_code: 'validation_failed', msg: 'Password should be at least 6 characters.' });
    try {
      const { rows } = await pool.query(`insert into auth.users(id, email, encrypted_password, raw_user_meta_data) values ($1,$2,$3,$4) returning *`,
        [randomUUID(), email, hash(json.password), JSON.stringify(json.data ?? {})]);
      log('signup', email);
      return send(res, 200, await token(rows[0]));
    } catch (e) {
      if (e.code === '23505') return send(res, 422, { code: 422, error_code: 'user_already_exists', msg: 'User already registered' });
      return pgError(res, e);
    }
  }
  if (path === 'token' && req.method === 'POST') {
    const grant = search.get('grant_type');
    if (grant === 'password') {
      const { rows } = await pool.query('select * from auth.users where email=$1', [String(json.email ?? '').toLowerCase()]);
      if (!rows[0] || rows[0].encrypted_password !== hash(json.password)) return send(res, 400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
      return send(res, 200, await token(rows[0]));
    }
    if (grant === 'refresh_token') {
      try {
        const r = JSON.parse(Buffer.from(json.refresh_token, 'base64url').toString());
        if (revoked.has(r.s)) throw new Error('revoked');
        const { rows } = await pool.query('select * from auth.users where id=$1', [r.u]);
        if (!rows[0]) throw new Error('gone');
        return send(res, 200, await token(rows[0], r.s));
      } catch { return send(res, 400, { code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' }); }
    }
  }
  if (path === 'user' && req.method === 'GET') {
    const who = await caller(req);
    if (!who.uid) return send(res, 401, { code: 401, msg: 'invalid JWT' });
    const { rows } = await pool.query('select * from auth.users where id=$1', [who.uid]);
    return rows[0] ? send(res, 200, userJson(rows[0])) : send(res, 404, {});
  }
  if (path === 'logout' && req.method === 'POST') {
    const who = await caller(req);
    const mine = who.claims?.session_id, scope = search.get('scope');
    if (scope === 'others') { for (const s of sessions.get(who.uid) ?? []) if (s !== mine) revoked.add(s); } else if (mine) revoked.add(mine);
    return send(res, 204);
  }
  if (path === 'resend') return send(res, 200, {});
  if (path === 'settings') return send(res, 200, { external: { email: true, kakao: true }, mailer_autoconfirm: true });
  const go = (to, hash) => send(res, 303, undefined, { Location: to + '#' + new URLSearchParams(hash) });
  const signedIn = async (user, extra) => { const t = await token(user); return { access_token: t.access_token, refresh_token: t.refresh_token, expires_in: t.expires_in, expires_at: t.expires_at, token_type: 'bearer', ...extra }; };
  // A new password: the mail is kept here (GET mail?to=), its link works once.
  if (path === 'recover' && req.method === 'POST') {
    const email = String(json.email ?? '').toLowerCase(), { rows } = await pool.query('select id from auth.users where email=$1', [email]);
    if (rows[0]) mails.set(email, { id: rows[0].id, key: randomUUID(), to: search.get('redirect_to') });
    return send(res, 200, {});
  }
  if (path === 'mail') { const m = mails.get(search.get('to')); return send(res, 200, m ? { link: `http://${req.headers.host}/auth/v1/verify?type=recovery&token=${m.key}&redirect_to=${encodeURIComponent(m.to)}` } : {}); }
  if (path === 'verify' && req.method === 'GET') {
    const entry = [...mails].find(([, m]) => m.key === search.get('token'));
    if (!entry) return go(search.get('redirect_to'), { error: 'access_denied', error_code: 'otp_expired', error_description: 'Email link is invalid or has expired' });
    mails.delete(entry[0]);
    return go(search.get('redirect_to'), await signedIn((await pool.query('select * from auth.users where id=$1', [entry[1].id])).rows[0], { type: 'recovery' }));
  }
  if (path === 'user' && req.method === 'PUT') {
    const who = await caller(req); if (!who.uid) return send(res, 401, { code: 401, msg: 'invalid JWT' });
    const { rows } = await pool.query('select * from auth.users where id=$1', [who.uid]);
    if (rows[0].encrypted_password === hash(json.password)) return send(res, 422, { code: 422, error_code: 'same_password', msg: 'New password should be different from the old password.' });
    return send(res, 200, userJson((await pool.query('update auth.users set encrypted_password=$2 where id=$1 returning *', [who.uid, hash(json.password)])).rows[0]));
  }
  // Kakao: a page to agree on, then back with a session. Linking keeps the person's own account.
  const consent = (to, link) => `http://${req.headers.host}/auth/v1/kakao?redirect_to=${encodeURIComponent(to)}&link=${link}`;
  if (path === 'authorize') { res.writeHead(302, { Location: consent(search.get('redirect_to'), '') }); return res.end(); }
  if (path === 'user/identities/authorize') { const who = await caller(req); return send(res, 200, { url: consent(search.get('redirect_to'), who.uid) }); }
  if (path === 'kakao') {
    const to = search.get('redirect_to'), link = search.get('link'), say = search.get('say');
    if (say === 'no') return go(to, { error: 'access_denied', error_code: 'access_denied', error_description: 'User denied access' });
    if (say === 'yes') {
      const { rows } = link ? await pool.query('select * from auth.users where id=$1', [link])
        : await pool.query(`insert into auth.users(id, email, encrypted_password) values ($1,$2,'') returning *`, [randomUUID(), `kakao.${randomUUID().slice(0, 8)}@example.test`]);
      kakao.add(rows[0].id);
      return go(to, await signedIn(rows[0], {}));
    }
    const at = `?redirect_to=${encodeURIComponent(to)}&link=${link}&say=`;
    return send(res, 200, Buffer.from(`<meta charset=utf-8><meta name=viewport content="width=device-width"><h1>Kakao (stand-in)</h1><a href="${at}yes">agree</a> <a href="${at}no">cancel</a>`), { 'Content-Type': 'text/html' });
  }
  return send(res, 404, { msg: 'not supported in local stack: auth/' + path });
}

// ---------- realtime ----------
const sockets = new Set();
async function canJoin(claims, topic, write) {
  const who = { role: claims.role ?? 'anon', claims, uid: claims.sub };
  try {
    return await as(who, async c => {
      await c.query(`select set_config('realtime.topic', $1, true)`, [topic]);
      if (write) {
        await c.query('savepoint w');
        await c.query(`insert into realtime.messages(topic, extension, payload, event, private) values ($1,'broadcast','{}','probe',true)`, [topic]);
        await c.query('rollback to savepoint w');
        return true;
      }
      const { rows } = await c.query(`insert into realtime.messages(topic, extension, payload, event, private) select $1,'broadcast','{}','probe',true where false returning id`, [topic]);
      void rows;
      // Read access: the policies on realtime.messages decide, as in Supabase. A probe row lets the select see one.
      await c.query('set local role postgres');
      await c.query(`insert into realtime.messages(topic, extension, payload, event, private) values ($1,'broadcast','{}','probe',true)`, [topic]);
      await c.query(`select set_config('role', $1, true)`, [who.role]);
      const seen = await c.query(`select 1 from realtime.messages where topic = $1 and extension = 'broadcast' limit 1`, [topic]);
      throw Object.assign(new Error('probe'), { seen: seen.rows.length > 0 });
    });
  } catch (e) {
    if ('seen' in e) return e.seen;
    return false;
  }
}
async function rowVisible(claims, table, row) {
  if (!claims.sub) return false;
  const keys = (await pool.query(`select a.attname from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
    where i.indrelid = ('public.' || quote_ident($1))::regclass and i.indisprimary`, [table])).rows.map(r => r.attname);
  if (!keys.length) return false;
  const params = keys.map(k => row[k]);
  const where = keys.map((k, i) => `${ident(k)}::text = $${i + 1}::text`).join(' and ');
  try {
    const r = await as({ role: 'authenticated', claims, uid: claims.sub }, c => c.query(`select 1 from public.${ident(table)} where ${where}`, params));
    return r.rows.length > 0;
  } catch { return false; }
}
function matchFilter(filter, row) {
  if (!filter) return true;
  const m = filter.match(/^([a-z_]+)=(eq|in)\.(.*)$/);
  if (!m) return false;
  const v = row?.[m[1]] == null ? null : String(row[m[1]]);
  return m[2] === 'eq' ? v === m[3] : m[3].replace(/^\(|\)$/g, '').split(',').includes(v);
}

function realtime(server) {
  const wss = new WebSocketServer({ noServer: true });
  server.on('upgrade', (req, socket, head) => {
    if (!req.url.startsWith('/realtime/v1/websocket')) return socket.destroy();
    const url = new URL(req.url, 'http://x');
    if (url.searchParams.get('apikey') !== ANON) return socket.destroy();
    wss.handleUpgrade(req, socket, head, ws => wss.emit('connection', ws, url.searchParams.get('vsn') ?? '1.0.0'));
  });
  wss.on('connection', (ws, vsn) => {
    const conn = { ws, vsn, channels: new Map() };
    sockets.add(conn);
    const out = (topic, event, payload, ref = null, joinRef = null) => {
      if (ws.readyState !== 1) return;
      ws.send(vsn.startsWith('2') ? JSON.stringify([joinRef, ref, topic, event, payload]) : JSON.stringify({ topic, event, payload, ref, join_ref: joinRef }));
    };
    conn.out = out;
    ws.on('close', () => sockets.delete(conn));
    ws.on('message', async (raw, isBinary) => {
      let msg;
      if (isBinary && raw[0] === 3) {
        // realtime-js 2.x "user broadcast push": [kind, joinRef, ref, topic, event, meta lengths, encoding] + strings + payload
        const [, jl, rl, tl, el, ml, enc] = raw;
        let o = 7;
        const take = n => { const v = raw.subarray(o, o + n).toString('utf8'); o += n; return v; };
        const joinRef = take(jl), ref = take(rl), topic = take(tl), userEvent = take(el); take(ml);
        const body = raw.subarray(o);
        msg = { join_ref: joinRef, ref: ref || null, topic, event: 'broadcast',
          payload: { type: 'broadcast', event: userEvent, payload: enc === 1 ? JSON.parse(body.toString('utf8')) : {} } };
      }
      if (!msg) try {
        const d = JSON.parse(raw.toString());
        msg = Array.isArray(d) ? { join_ref: d[0], ref: d[1], topic: d[2], event: d[3], payload: d[4] } : d;
      } catch { return; }
      const { topic, event, payload, ref } = msg;
      if (topic === 'phoenix' && event === 'heartbeat') return out('phoenix', 'phx_reply', { status: 'ok', response: {} }, ref);
      if (event === 'access_token') {
        // Each channel has its own identity, as in Supabase: a new token counts only for the topic it was sent on.
        const ch = conn.channels.get(topic);
        try { if (ch) ch.claims = (await jwtVerify(payload.access_token, secret, { audience: 'authenticated' })).payload; } catch { /* keep */ }
        return;
      }
      if (event === 'phx_join') {
        let claims = { role: 'anon' };
        if (payload.access_token) {
          try { claims = (await jwtVerify(payload.access_token, secret, { audience: 'authenticated' })).payload; }
          catch { return out(topic, 'phx_reply', { status: 'error', response: { reason: 'Invalid JWT' } }, ref, msg.join_ref); }
        }
        const config = payload.config ?? {};
        const sub = topic.replace(/^realtime:/, '');
        if (config.private) {
          const ok = await canJoin(claims, sub, false);
          if (!ok) {
            log('realtime join refused', sub, claims.sub ?? 'anon');
            return out(topic, 'phx_reply', { status: 'error', response: { reason: 'Unauthorized: You do not have permissions to read from this Channel topic: ' + sub } }, ref, msg.join_ref);
          }
        }
        const changes = (config.postgres_changes ?? []).map((c, i) => ({ ...c, id: 1000 + i }));
        log('ws join ok', sub, claims.sub ?? 'anon');
        conn.channels.set(topic, { claims, joinRef: msg.join_ref, config, changes, private: !!config.private, sub, self: !!config.broadcast?.self });
        out(topic, 'phx_reply', { status: 'ok', response: { postgres_changes: changes.map(c => ({ id: c.id, event: c.event, schema: c.schema, table: c.table, filter: c.filter })) } }, ref, msg.join_ref);
        if (changes.length) out(topic, 'system', { status: 'ok', message: 'Subscribed to PostgreSQL', extension: 'postgres_changes', channel: sub }, null, msg.join_ref);
        return;
      }
      if (event === 'phx_leave') { conn.channels.delete(topic); return out(topic, 'phx_reply', { status: 'ok', response: {} }, ref, msg.join_ref); }
      if (event === 'broadcast') {
        const ch = conn.channels.get(topic);
        log('ws broadcast', topic, payload?.event, ch ? 'joined' : 'NOT JOINED', ch?.claims.sub ?? 'anon');
        if (!ch) return;
        if (ch.private && !(await canJoin(ch.claims, ch.sub, true))) return out(topic, 'phx_reply', { status: 'error', response: { reason: 'Unauthorized' } }, ref, msg.join_ref);
        for (const other of sockets) {
          const och = other.channels.get(topic);
          if (!och || (other === conn && !ch.self)) continue;
          other.out(topic, 'broadcast', payload, null, och.joinRef);
        }
        if (ref) out(topic, 'phx_reply', { status: 'ok', response: {} }, ref, msg.join_ref);
        return;
      }
      if (event === 'presence') return;
    });
  });
}
async function listenChanges() {
  const c = new pg.Client({ host: '127.0.0.1', port: +(process.env.PGPORT ?? 55499), user: 'postgres', database: 'postgres' });
  await c.connect();
  await c.query('listen e2e_changes');
  c.on('notification', async n => {
    const ev = JSON.parse(n.payload);
    const row = ev.new ?? ev.old;
    for (const conn of sockets) {
      for (const [topic, ch] of conn.channels) {
        for (const want of ch.changes) {
          if (want.schema !== 'public' || want.table !== ev.table) continue;
          if (want.event !== '*' && want.event !== ev.type) continue;
          if (!matchFilter(want.filter, row)) continue;
          if (ev.type !== 'DELETE' && !(await rowVisible(ch.claims, ev.table, ev.new))) continue;
          conn.out(topic, 'postgres_changes', { ids: [want.id], data: {
            schema: 'public', table: ev.table, type: ev.type, commit_timestamp: new Date().toISOString(), errors: null,
            record: ev.new ?? {}, old_record: ev.type === 'INSERT' ? {} : (ev.old ?? {}), columns: [] } }, null, ch.joinRef);
        }
      }
    }
  });
}

// ---------- server ----------
await setup();
await listenChanges();
const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') return send(res, 204);
  const url = new URL(req.url, 'http://x');
  const body = await readBody(req);
  try {
    if (url.pathname === '/health') return send(res, 200, { ok: true });
    let m;
    if ((m = url.pathname.match(/^\/auth\/v1\/(.+)$/))) return await auth(req, res, m[1], url.searchParams, body);
    if ((m = url.pathname.match(/^\/storage\/v1\/(object\/sign\/.+)$/)) && req.method === 'GET') return await storage(req, res, null, m[1], body);
    const who = await caller(req);
    if (who.error) return send(res, 401, { code: 'PGRST301', message: 'JWT expired or invalid' });
    if ((m = url.pathname.match(/^\/rest\/v1\/rpc\/([a-z_0-9]+)$/))) {
      const args = req.method === 'GET' ? Object.fromEntries(url.searchParams) : (body.length ? JSON.parse(body.toString()) : {});
      return await rpc(req, res, who, m[1], args);
    }
    if ((m = url.pathname.match(/^\/rest\/v1\/([a-z_0-9]+)$/))) return await table(req, res, who, m[1], url.searchParams, body.length ? JSON.parse(body.toString()) : {});
    if ((m = url.pathname.match(/^\/storage\/v1\/(.+)$/))) return await storage(req, res, who, m[1], body);
    if (url.pathname === '/realtime/v1/api/broadcast' && req.method === 'POST') {
      const { messages = [] } = JSON.parse(body.toString() || '{}');
      log('rest broadcast', messages.map(m => m.topic + ':' + m.event).join(','), who.uid ?? 'anon');
      for (const msgIn of messages) {
        if (msgIn.private && !(await canJoin(who.claims, msgIn.topic, true))) return send(res, 403, { message: 'Unauthorized' });
        for (const conn of sockets) for (const [topic, ch] of conn.channels) if (ch.sub === msgIn.topic)
          conn.out(topic, 'broadcast', { type: 'broadcast', event: msgIn.event, payload: msgIn.payload }, null, ch.joinRef);
      }
      return send(res, 202, {});
    }
    return send(res, 404, { message: 'not supported in local stack: ' + url.pathname });
  } catch (e) { log('ERROR', url.pathname, e.message); return send(res, 500, { message: e.message }); }
});
realtime(server);
server.listen(PORT, '127.0.0.1', () => log(`local supabase on http://127.0.0.1:${PORT}  anon=${ANON}`));
