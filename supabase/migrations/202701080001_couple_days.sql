-- Days 찬 and 찌스 celebrate (docs/hidden-couple.md). The dates are personal: they are put in by hand and never in this repository.
-- Undo: supabase/rollback/202701080001_couple_days_down.sql.
begin;
create table public.couple_days(
 kind text primary key check(kind in ('met','boy','girl')),
 month int not null check(month between 1 and 12),
 day int not null check(day between 1 and 31),
 year int check(year between 1900 and 2100)
);
alter table public.couple_days enable row level security;
revoke all on public.couple_days from public,anon,authenticated;
alter table public.couple_meetings add column day_seen date;

-- What they celebrate on this day, for someone who has met them; null on any other day. The phone says which day it is there,
-- at most one away from the server's, so the dates cannot be looked up. The years are only for those given the two by hand.
create function public.couple_day(p_day date) returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); m public.couple_meetings; d public.couple_days;
begin
 if me is null then raise insufficient_privilege; end if;
 if p_day is null or abs(p_day-(now() at time zone 'utc')::date)>1 or not public.find_couple(me) then return null; end if;
 select * into d from public.couple_days where month=extract(month from p_day) and day=extract(day from p_day) order by kind='met' desc,kind limit 1;
 if not found then return null; end if;
 select * into m from public.couple_meetings where user_id=me;
 return jsonb_build_object('kind',d.kind,'fresh',m.day_seen is distinct from p_day,
  'years',case when m.via='gift' and d.kind='met' and d.year<extract(year from p_day) then extract(year from p_day)::int-d.year end);
end $$;

create function public.couple_day_saw(p_day date) returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise insufficient_privilege; end if;
 update public.couple_meetings set day_seen=p_day where user_id=auth.uid() and abs(p_day-(now() at time zone 'utc')::date)<=1;
end $$;
revoke all on function public.couple_day(date),public.couple_day_saw(date) from public,anon;
grant execute on function public.couple_day(date),public.couple_day_saw(date) to authenticated;
commit;
