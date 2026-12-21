begin;
-- A member's last shared location, so a partner who is apart shows where they really are even when
-- their app is closed.
--  * Only while that member shares their location (an explicit opt-in in the app); turning sharing off
--    deletes the row.
--  * One row per member and trip: the latest fix only, no history.
--  * Readable by members of the same trip only, through the functions below.

create table public.member_locations(
 trip_id uuid not null references public.trips on delete cascade,
 user_id uuid not null references auth.users on delete cascade,
 lat double precision not null check(lat between -90 and 90),
 lng double precision not null check(lng between -180 and 180),
 accuracy real check(accuracy>=0),
 at timestamptz not null default now(),
 primary key(trip_id,user_id)
);
alter table public.member_locations enable row level security;
revoke all on public.member_locations from public,anon,authenticated;

create function public.share_location(target uuid, lat double precision, lng double precision, accuracy real)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from public.trip_members where trip_id=target and user_id=auth.uid()) then raise insufficient_privilege; end if;
 insert into public.member_locations(trip_id,user_id,lat,lng,accuracy,at) values(target,auth.uid(),lat,lng,accuracy,now())
  on conflict(trip_id,user_id) do update set lat=excluded.lat,lng=excluded.lng,accuracy=excluded.accuracy,at=now();
end $$;
revoke all on function public.share_location(uuid,double precision,double precision,real) from public,anon;
grant execute on function public.share_location(uuid,double precision,double precision,real) to authenticated;

create function public.clear_location(target uuid) returns void language sql security definer set search_path='' as $$
 delete from public.member_locations where trip_id=target and user_id=auth.uid();
$$;
revoke all on function public.clear_location(uuid) from public,anon;
grant execute on function public.clear_location(uuid) to authenticated;

-- The other members' last locations (mine is on my own phone).
create function public.member_locations(target uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select from public.trip_members where trip_id=target and user_id=auth.uid()) then raise insufficient_privilege; end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('user_id',l.user_id,'lat',l.lat,'lng',l.lng,'accuracy',l.accuracy,'at',l.at)),'[]'::jsonb)
  from public.member_locations l
  where l.trip_id=target and l.user_id<>auth.uid()
    and exists(select from public.trip_members m where m.trip_id=target and m.user_id=l.user_id));
end $$;
revoke all on function public.member_locations(uuid) from public,anon;
grant execute on function public.member_locations(uuid) to authenticated;
commit;
