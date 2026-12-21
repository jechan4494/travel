begin;
-- Joining a trip needs the owner's approval.
--  * Opening an invite link (or typing its code) no longer adds the person to the trip: it files a
--    join request that shows the owner who is asking (their account email and profile name).
--  * The owner approves or declines. Approving adds the member, logs a 'join' activity (which the
--    partner's screen greets) and retires the invite link; other pending requests stay for the owner.
--  * A requester can see their own pending requests, so their app can wait for the answer.
-- The link itself works as before: one per trip, 24 hours, a new one replaces the old.

create table public.join_requests(
 trip_id uuid not null references public.trips on delete cascade,
 user_id uuid not null references auth.users on delete cascade,
 email text,
 created_at timestamptz not null default now(),
 primary key(trip_id,user_id)
);
create index join_requests_user on public.join_requests(user_id);
alter table public.join_requests enable row level security;
-- Read and written only through the functions below.
revoke all on public.join_requests from public,anon,authenticated;

drop function public.redeem_invite(text);
create function public.redeem_invite(code text) returns jsonb language plpgsql security definer set search_path='' as $$
declare target uuid; me uuid:=auth.uid(); t public.trips;
begin
 select trip_id into target from public.trip_invites
  where code_hash=sha256(convert_to(lower(trim(code)),'UTF8')) and expires_at>now();
 if target is null or me is null then raise insufficient_privilege; end if;
 select * into t from public.trips where id=target for update;
 if exists(select from public.trip_members where trip_id=target and user_id=me) then
   raise sqlstate 'PT409' using message='already a member';
 end if;
 -- A leaked link cannot flood the owner with requests.
 if not exists(select from public.join_requests where trip_id=target and user_id=me)
    and (select count(*) from public.join_requests where trip_id=target)>=5 then
   raise sqlstate 'PT429' using message='too many requests';
 end if;
 insert into public.join_requests(trip_id,user_id,email)
  values(target,me,(select email from auth.users where id=me)) on conflict do nothing;
 return jsonb_build_object('trip_id',target,'name',t.name,'pending',true);
end $$;
revoke all on function public.redeem_invite(text) from public,anon;
grant execute on function public.redeem_invite(text) to authenticated;

-- My own pending requests (the trips I am waiting to be let into).
create function public.my_join_requests() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('trip_id',r.trip_id,'name',t.name,'created_at',r.created_at)
   order by r.created_at),'[]'::jsonb)
 from public.join_requests r join public.trips t on t.id=r.trip_id where r.user_id=auth.uid();
$$;
revoke all on function public.my_join_requests() from public,anon;
grant execute on function public.my_join_requests() to authenticated;

-- Owner only: who is asking to join this trip.
create function public.join_requests(target uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select from public.trips where id=target and owner_id=auth.uid()) then raise insufficient_privilege; end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('user_id',r.user_id,'email',r.email,
   'name',(select display_name from public.profiles where id=r.user_id),'created_at',r.created_at)
   order by r.created_at),'[]'::jsonb) from public.join_requests r where r.trip_id=target);
end $$;
revoke all on function public.join_requests(uuid) from public,anon;
grant execute on function public.join_requests(uuid) to authenticated;

-- Owner only: approve (join) or decline one request.
create function public.answer_join(target uuid, requester uuid, accept boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare t public.trips;
begin
 select * into t from public.trips where id=target for update;
 if not found or t.owner_id is distinct from auth.uid() then raise insufficient_privilege; end if;
 delete from public.join_requests where trip_id=target and user_id=requester;
 if not found then raise sqlstate 'PT409' using message='no such request'; end if;
 if accept then
   insert into public.trip_members(trip_id,user_id) values(target,requester) on conflict do nothing;
   insert into public.trip_activity values(gen_random_uuid(),target,requester,'join',clock_timestamp());
   delete from public.trip_invites where trip_id=target;
 end if;
 return jsonb_build_object('accepted',accept);
end $$;
revoke all on function public.answer_join(uuid,uuid,boolean) from public,anon;
grant execute on function public.answer_join(uuid,uuid,boolean) to authenticated;
commit;
