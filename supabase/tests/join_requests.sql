-- Joining needs the owner's approval (202612220001). Run after all migrations in a disposable database.
begin;
set constraints all immediate;
insert into auth.users(id,email) values
 ('00000000-0000-4000-8000-000000000051','owner@example.com'),
 ('00000000-0000-4000-8000-000000000052','partner@example.com'),
 ('00000000-0000-4000-8000-000000000053','stranger@example.com');
create temporary table ctx(trip uuid, code text);
grant all on ctx to authenticated;
set local role authenticated;

-- Owner makes a trip and an invite link.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000051',true);
do $$
declare t uuid;
begin
 insert into public.trips(name,country,city,start_date,end_date,timezone)
  values('우리의 오사카','일본','오사카',current_date,current_date+3,'Asia/Tokyo') returning id into t;
 insert into ctx values(t,public.trip_action(t,gen_random_uuid(),'invite','{}')->>'code');
 -- Opening my own link: already a member.
 begin
   perform public.redeem_invite((select code from ctx));
   raise exception 'owner joined own trip';
 exception when sqlstate 'PT409' then null;
 end;
end $$;

-- Partner and a stranger open the link: both only file requests.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000052',true);
do $$
declare r jsonb;
begin
 r:=public.redeem_invite((select code from ctx));
 if not (r->>'pending')::boolean or r->>'name'<>'우리의 오사카' then raise exception 'request: %', r; end if;
 r:=public.redeem_invite((select code from ctx)); -- asking twice is fine
 if jsonb_array_length(public.my_join_requests())<>1 then raise exception 'my requests: %', public.my_join_requests(); end if;
 begin
   perform public.trip_snapshot((select trip from ctx));
   raise exception 'pending partner can read the trip';
 exception when insufficient_privilege then null;
 end;
 begin
   perform public.join_requests((select trip from ctx));
   raise exception 'partner listed requests';
 exception when insufficient_privilege then null;
 end;
 begin
   perform public.answer_join((select trip from ctx),'00000000-0000-4000-8000-000000000052',true);
   raise exception 'partner approved herself';
 exception when insufficient_privilege then null;
 end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000053',true);
select public.redeem_invite((select code from ctx));

-- Owner sees who is asking, declines the stranger and approves the partner.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000051',true);
do $$
declare list jsonb; r jsonb; s jsonb;
begin
 list:=public.join_requests((select trip from ctx));
 if jsonb_array_length(list)<>2 or list#>>'{0,email}'<>'partner@example.com' then raise exception 'requests: %', list; end if;
 r:=public.answer_join((select trip from ctx),'00000000-0000-4000-8000-000000000053',false);
 r:=public.answer_join((select trip from ctx),'00000000-0000-4000-8000-000000000052',true);
 if not (r->>'accepted')::boolean then raise exception 'approve: %', r; end if;
 begin
   perform public.answer_join((select trip from ctx),'00000000-0000-4000-8000-000000000052',true);
   raise exception 'answered twice';
 exception when sqlstate 'PT409' then null;
 end;
 s:=public.trip_snapshot((select trip from ctx));
 if jsonb_array_length(s->'members')<>2 then raise exception 'members: %', s->'members'; end if;
 if s#>>'{activity,0,action}'<>'join' or s#>>'{activity,0,user_id}'<>'00000000-0000-4000-8000-000000000052'
 then raise exception 'join activity: %', s->'activity'; end if;
 if jsonb_array_length(public.join_requests((select trip from ctx)))<>0 then raise exception 'requests left'; end if;
end $$;

-- The partner is in; the stranger is not, and the link is retired.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000052',true);
do $$
begin
 perform public.trip_snapshot((select trip from ctx));
 if jsonb_array_length(public.my_join_requests())<>0 then raise exception 'still pending'; end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000053',true);
do $$
begin
 begin
   perform public.trip_snapshot((select trip from ctx));
   raise exception 'declined stranger can read the trip';
 exception when insufficient_privilege then null;
 end;
 begin
   perform public.redeem_invite((select code from ctx));
   raise exception 'retired link still works';
 exception when insufficient_privilege then null;
 end;
end $$;
rollback;
