// Supabase-like roles, auth/storage/realtime schemas and default privileges, for a plain Postgres.
// Shared by localbase.mjs (E2E) and sqltest.mjs (SQL tests).
export const stub = `
do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
do $$ begin create role service_role nologin bypassrls; exception when duplicate_object then null; end $$;
do $$ begin create role supabase_realtime_admin nologin; exception when duplicate_object then null; end $$;
create schema auth; create schema storage; create schema realtime; create schema extensions;
grant usage on schema auth, storage, realtime, public, extensions to anon, authenticated, service_role;
create table auth.users(id uuid primary key, email text unique, encrypted_password text, raw_user_meta_data jsonb default '{}'::jsonb,
  created_at timestamptz default now(), email_confirmed_at timestamptz default now());
create function auth.uid() returns uuid language sql stable as $f$
  select nullif(coalesce(current_setting('request.jwt.claim.sub', true), current_setting('request.jwt.claims', true)::jsonb->>'sub'),'')::uuid $f$;
create function auth.role() returns text language sql stable as $f$ select current_setting('request.jwt.claim.role', true) $f$;
create function auth.jwt() returns jsonb language sql stable as $f$ select coalesce(nullif(current_setting('request.jwt.claims', true),''),'{}')::jsonb $f$;
grant execute on all functions in schema auth to anon, authenticated, service_role;
create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets, name text,
  owner uuid, owner_id text, metadata jsonb, created_at timestamptz default now(), unique(bucket_id, name));
alter table storage.objects enable row level security;
grant select, insert, update, delete on storage.objects to authenticated, service_role;
grant select on storage.buckets to authenticated, anon, service_role;
create function storage.foldername(name text) returns text[] language sql immutable as $f$
  select (string_to_array(name,'/'))[1:array_length(string_to_array(name,'/'),1)-1] $f$;
create function storage.extension(name text) returns text language sql immutable as $f$ select reverse(split_part(reverse(name),'.',1)) $f$;
create function storage.filename(name text) returns text language sql immutable as $f$ select reverse(split_part(reverse(name),'/',1)) $f$;
grant execute on all functions in schema storage to authenticated, anon, service_role;
create function realtime.topic() returns text language sql stable as $f$ select current_setting('realtime.topic', true) $f$;
create table realtime.messages(id bigserial primary key, topic text, extension text, payload jsonb, event text, private boolean,
  inserted_at timestamptz default now());
alter table realtime.messages enable row level security;
grant select, insert on realtime.messages to authenticated, anon;
grant execute on function realtime.topic() to authenticated, anon; grant usage on sequence realtime.messages_id_seq to authenticated, anon;
create publication supabase_realtime;
-- Supabase gives new public functions to anon too; the migrations must revoke it themselves.
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
`;
