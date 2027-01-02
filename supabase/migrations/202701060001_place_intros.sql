-- Shared cache and daily limits for place introductions written by AI (server/intro.py). Only the API server can use them.
-- Undo: supabase/rollback/202701060001_place_intros_down.sql
begin;
create table public.place_intros(
 key text primary key check(char_length(key) between 1 and 120),
 text text check(char_length(text)<=600),
 created_at timestamptz not null default now(), expires_at timestamptz not null default now()+interval '30 days');
create table public.place_ai_usage(
 day date not null, user_id uuid not null references auth.users(id) on delete cascade,
 calls integer not null default 0, input_tokens bigint not null default 0, output_tokens bigint not null default 0,
 primary key(day,user_id));
alter table public.place_intros enable row level security;
alter table public.place_ai_usage enable row level security;
revoke all on public.place_intros,public.place_ai_usage from public,anon,authenticated;

create function public.get_place_intro(p_key text) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('text',i.text) from public.place_intros i where i.key=p_key and i.expires_at>now();
$$;
create function public.take_place_intro(p_user uuid,p_user_limit integer,p_global_limit integer) returns boolean
language plpgsql security definer set search_path='' as $$
declare today date:=(now() at time zone 'UTC')::date;
begin
 -- One at a time, so that requests at the same moment cannot pass the limit together.
 perform pg_advisory_xact_lock(hashtext('place_ai_usage'));
 if coalesce((select calls from public.place_ai_usage where day=today and user_id=p_user),0)>=p_user_limit
  or coalesce((select sum(calls) from public.place_ai_usage where day=today),0)>=p_global_limit then return false; end if;
 insert into public.place_ai_usage(day,user_id,calls) values(today,p_user,1)
  on conflict(day,user_id) do update set calls=public.place_ai_usage.calls+1;
 return true;
end $$;
create function public.save_place_intro(p_key text,p_text text,p_user uuid,p_input integer,p_output integer) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 delete from public.place_intros where expires_at<now();
 insert into public.place_intros(key,text) values(p_key,nullif(p_text,''))
  on conflict(key) do update set text=excluded.text,created_at=now(),expires_at=now()+interval '30 days';
 update public.place_ai_usage set input_tokens=input_tokens+greatest(p_input,0),output_tokens=output_tokens+greatest(p_output,0)
  where day=(now() at time zone 'UTC')::date and user_id=p_user;
 return true;
end $$;
revoke all on function public.get_place_intro(text),public.take_place_intro(uuid,integer,integer),
 public.save_place_intro(text,text,uuid,integer,integer) from public,anon,authenticated;
grant execute on function public.get_place_intro(text),public.take_place_intro(uuid,integer,integer),
 public.save_place_intro(text,text,uuid,integer,integer) to service_role;
commit;
