-- Last shared location (202612230001). Run after all migrations in a disposable database.
begin;
set constraints all immediate;
insert into auth.users(id,email) values
 ('00000000-0000-4000-8000-000000000061','chan@example.com'),
 ('00000000-0000-4000-8000-000000000062','hyeji@example.com'),
 ('00000000-0000-4000-8000-000000000063','other@example.com');
create temporary table ctx(trip uuid);
grant all on ctx to authenticated;
set local role authenticated;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000061',true);
do $$
declare t uuid; code text;
begin
 insert into public.trips(name,country,city,start_date,end_date,timezone)
  values('우리의 오사카','일본','오사카',current_date,current_date+3,'Asia/Tokyo') returning id into t;
 insert into ctx values(t);
 code:=public.trip_action(t,gen_random_uuid(),'invite','{}')->>'code';
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000062',true);
 perform public.redeem_invite(code);
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000061',true);
 perform public.answer_join(t,'00000000-0000-4000-8000-000000000062',true);
end $$;

-- 혜지 shares from Gumi, twice: one row, the latest fix.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000062',true);
-- Since 202612240001 sharing needs the member's consent on this trip.
select public.location_prefs((select trip from ctx),'{"consent":true}');
select public.share_location((select trip from ctx),36.12,128.34,30);
select public.share_location((select trip from ctx),36.13,128.35,12);
do $$
begin
 if jsonb_array_length(public.member_locations((select trip from ctx)))<>0 then raise exception 'my own location listed'; end if;
end $$;

-- 찬이 sees it; an outsider cannot read or write.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000061',true);
do $$
declare l jsonb:=public.member_locations((select trip from ctx));
begin
 if jsonb_array_length(l)<>1 or (l#>>'{0,lat}')::float8<>36.13 or l#>>'{0,user_id}'<>'00000000-0000-4000-8000-000000000062'
 then raise exception 'locations: %', l; end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000063',true);
do $$
begin
 begin perform public.member_locations((select trip from ctx)); raise exception 'outsider read';
 exception when insufficient_privilege then null; end;
 begin perform public.share_location((select trip from ctx),1,1,1); raise exception 'outsider wrote';
 exception when insufficient_privilege then null; end;
 begin perform public.share_location((select trip from ctx),91,1,1); raise exception 'bad latitude';
 exception when insufficient_privilege then null; end;
end $$;

-- 혜지 stops sharing: the row is gone.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000062',true);
select public.clear_location((select trip from ctx));
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000061',true);
do $$
begin
 if jsonb_array_length(public.member_locations((select trip from ctx)))<>0 then raise exception 'location kept after stop'; end if;
end $$;
-- A bad fix from a member is refused by the table.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000062',true);
do $$
begin
 begin perform public.share_location((select trip from ctx),91,1,1); raise exception 'bad latitude stored';
 exception when check_violation then null; end;
end $$;
rollback;
