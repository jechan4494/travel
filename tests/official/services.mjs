// Checks the real Supabase services (GoTrue auth, PostgREST, Storage, Realtime) started by `supabase start`,
// which the SQL tests cannot reach: they run inside Postgres only. CI runs this after the migrations.
// Usage: SUPABASE_URL=http://127.0.0.1:54321 SUPABASE_ANON_KEY=... node tests/official/services.mjs
import { createClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321';
const key = process.env.SUPABASE_ANON_KEY;
if (!key) { console.error('SUPABASE_ANON_KEY is required (supabase status -o env)'); process.exit(2); }
let failed = 0;
const check = (ok, what, detail = '') => {
  if (ok) console.log('PASS', what);
  else { failed++; console.log('FAIL', what, detail ? '— ' + String(detail).slice(0, 300) : ''); }
};
const stamp = Date.now().toString(36);
async function person(name) {
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await db.auth.signUp({ email: `${name}.${stamp}@example.test`, password: 'official-pass-1' });
  if (error || !data.session) throw new Error(`sign-up ${name}: ${error?.message ?? 'no session (email confirmation on?)'}`);
  await db.realtime.setAuth(data.session.access_token);
  return { db, id: data.user.id, name };
}
// A tiny valid JPEG (1×1).
const jpeg = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64');

const anon = createClient(url, key, { auth: { persistSession: false } });
const a = await person('owner'), b = await person('mate'), c = await person('outsider');
check(!!a.id && !!b.id && !!c.id, 'auth: three accounts sign up and get sessions');

// ---- auth and grants
const anonRpc = await anon.rpc('my_profile');
check(!!anonRpc.error, 'auth: signed-out callers cannot use account functions', anonRpc.error?.code);
const mine = await a.db.rpc('my_profile');
check(!mine.error && mine.data, 'auth: a signed-in account reads its own profile', mine.error?.message);
const anonTrips = await anon.from('trips').select('id');
check(!!anonTrips.error || !anonTrips.data?.length, 'RLS: signed-out callers read no trips', anonTrips.error?.code);

// ---- a trip, joined with a "join at once" code
// Under way in Tokyo whenever this runs: a UTC "today" is already yesterday there from 15:00 UTC, which made the
// trip finished, so the mate could not join and every check after that tested nothing.
const tokyoDay = offset => new Date(Date.now() + 9 * 3600000 + offset * 86400000).toISOString().slice(0, 10);
const made = await a.db.from('trips').insert({ name: 'official ' + stamp, country: '일본', city: 'Osaka', start_date: tokyoDay(-1),
  end_date: tokyoDay(1), timezone: 'Asia/Tokyo', relation: 'friends' });
check(!made.error, 'RLS: an account creates its own trip', made.error?.message);
const own = await a.db.from('trips').select('id').eq('name', 'official ' + stamp).single();
const trip = own.data?.id;
check(!!trip, 'RLS: the owner sees the trip they made', own.error?.message);
const code = await a.db.rpc('make_trip_code', { target: trip, hours: 24, max_uses: 2, approval: false });
check(!code.error && code.data?.code, 'trip code: the owner makes a code', code.error?.message);
const joined = await b.db.rpc('join_trip_code', { code: code.data?.code });
check(!joined.error && joined.data?.joined === true, 'trip code: a mate joins with it', joined.error?.message ?? JSON.stringify(joined.data));
const bSees = await b.db.from('trips').select('id').eq('id', trip);
check(bSees.data?.length === 1, 'RLS: the mate now sees the trip');
const cSees = await c.db.from('trips').select('id').eq('id', trip);
check(!cSees.error && cSees.data?.length === 0, 'RLS: the outsider sees no trip', cSees.error?.message);
const cSnap = await c.db.rpc('trip_snapshot', { target: trip });
check(!!cSnap.error, 'RLS: the outsider cannot read the trip snapshot', cSnap.error?.code);

// ---- Storage: avatars are private, readable by the owner and people who see them, writable only by the owner
const path = `${a.id}/face.jpg`;
const up = await a.db.storage.from('avatars').upload(path, jpeg, { contentType: 'image/jpeg', upsert: true });
check(!up.error, 'storage: the owner uploads into their own folder', up.error?.message);
const pub = await fetch(`${url}/storage/v1/object/public/avatars/${path}`);
check(pub.status >= 400, 'storage: the avatars bucket is not public', pub.status);
const aSign = await a.db.storage.from('avatars').createSignedUrl(path, 60);
check(!aSign.error && aSign.data?.signedUrl, 'storage: the owner signs their photo', aSign.error?.message);
if (aSign.data?.signedUrl) check((await fetch(aSign.data.signedUrl)).status === 200, 'storage: the signed link opens');
const bSign = await b.db.storage.from('avatars').createSignedUrl(path, 60);
check(!bSign.error, 'storage: a trip mate can open the photo', bSign.error?.message);
const cSign = await c.db.storage.from('avatars').createSignedUrl(path, 60);
check(!!cSign.error, 'storage: an outsider cannot open the photo');
const cUp = await c.db.storage.from('avatars').upload(`${a.id}/evil.jpg`, jpeg, { contentType: 'image/jpeg' });
check(!!cUp.error, 'storage: an outsider cannot write into someone else\'s folder');
const png = await a.db.storage.from('avatars').upload(`${a.id}/x.png`, Buffer.from('89504e47', 'hex'), { contentType: 'image/png' });
check(!!png.error, 'storage: only JPEG is accepted');

// ---- Realtime: the trip's private channel admits members only
const join = p => new Promise(resolve => {
  const ch = p.db.channel('trip:' + trip, { config: { private: true, broadcast: { self: false } } });
  const timer = setTimeout(() => resolve({ status: 'TIMED_OUT', ch }), 15000);
  ch.subscribe((status, err) => {
    if (status === 'SUBSCRIBED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') { clearTimeout(timer); resolve({ status, err, ch }); }
  });
});
const aJoin = await join(a), bJoin = await join(b), cJoin = await join(c);
check(aJoin.status === 'SUBSCRIBED', 'realtime: the owner joins the private trip channel', aJoin.status + ' ' + (aJoin.err?.message ?? ''));
check(bJoin.status === 'SUBSCRIBED', 'realtime: the mate joins the private trip channel', bJoin.status + ' ' + (bJoin.err?.message ?? ''));
check(cJoin.status !== 'SUBSCRIBED', 'realtime: the outsider is refused', cJoin.status);
if (aJoin.status === 'SUBSCRIBED' && bJoin.status === 'SUBSCRIBED') {
  const heard = new Promise(resolve => {
    const t = setTimeout(() => resolve(null), 10000);
    bJoin.ch.on('broadcast', { event: 'pos' }, m => { clearTimeout(t); resolve(m.payload); });
  });
  await aJoin.ch.send({ type: 'broadcast', event: 'pos', payload: { user: a.id, lat: 34.67, lng: 135.5 } });
  const got = await heard;
  check(got?.user === a.id, 'realtime: the mate hears the owner\'s broadcast');
}
for (const j of [aJoin, bJoin, cJoin]) await j.ch.unsubscribe().catch(() => {});

// ---- friends through the API
const req = await a.db.rpc('request_friend', { target: c.id, relation: 'friend' });
check(!req.error, 'friends: a request is sent', req.error?.message);
const box = await c.db.rpc('my_friend_requests');
const incoming = JSON.stringify(box.data ?? '');
check(!box.error && incoming.includes(a.id), 'friends: the other person sees the request', box.error?.message ?? incoming.slice(0, 200));

console.log(failed ? `\n${failed} check(s) failed` : '\nall official service checks passed');
process.exit(failed ? 1 : 0);
