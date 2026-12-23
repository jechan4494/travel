-- Seed for the upgrade test: data as it exists on the live database before 202612240001 (everything up to
-- 202612230001 applied). Committed, so the social migration runs over it. Never run this against a real database.
insert into auth.users(id,email) values
 ('00000000-0000-4000-8000-0000000000a1','a@example.com'),
 ('00000000-0000-4000-8000-0000000000a2','b@example.com'),
 ('00000000-0000-4000-8000-0000000000a3','c@example.com');
insert into public.profiles(id) values('00000000-0000-4000-8000-0000000000a1') on conflict do nothing;
create table public.upgrade_ctx(trip uuid);
grant all on public.upgrade_ctx to authenticated;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000a1',false);
do $$
declare t uuid; code text;
begin
 insert into public.trips(name,country,city,start_date,end_date,timezone)
  values('오사카','일본','오사카',current_date,current_date+3,'Asia/Tokyo') returning id into t;
 insert into public.upgrade_ctx values(t);
 code:=public.trip_action(t,gen_random_uuid(),'invite','{}')->>'code';
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000a2',false);
 perform public.redeem_invite(code);
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000a1',false);
 perform public.answer_join(t,'00000000-0000-4000-8000-0000000000a2',true);
 perform public.trip_action(t,gen_random_uuid(),'spot','{"name":"글리코","lat":34.6687,"lng":135.5013,"category":"sight"}'::jsonb);
 -- B shares a location under the old switch (no consent record existed then).
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000a2',false);
 perform public.share_location(t,34.67,135.50,10);
end $$;
reset role;
select set_config('request.jwt.claim.sub','',false);
-- B had picked the girl sprite on the trip.
update public.trip_members set avatar='{"body":"#FFFFFF","accent":"#FF8FAB","hat":"none","model":"girl"}'
 where user_id='00000000-0000-4000-8000-0000000000a2';
