-- Quest proposals, stays (묵을곳) and the day summary (202612260001). Run after all migrations in a disposable database.
begin;
set constraints all immediate;
insert into auth.users(id,email) values
 ('00000000-0000-4000-8000-000000000071','chan@example.com'),
 ('00000000-0000-4000-8000-000000000072','hyeji@example.com'),
 ('00000000-0000-4000-8000-000000000073','friend@example.com');
create temporary table ctx(trip uuid, proposal uuid, place uuid);
grant all on ctx to authenticated;
set local role authenticated;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000071',true);
do $$
declare t uuid; code text; place uuid;
begin
 insert into public.trips(name,country,city,start_date,end_date,timezone)
  values('우리의 오사카','일본','오사카',current_date,current_date+3,'Asia/Tokyo') returning id into t;
 code:=public.trip_action(t,gen_random_uuid(),'invite','{}')->>'code';
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000072',true);
 perform public.redeem_invite(code);
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000071',true);
 perform public.answer_join(t,'00000000-0000-4000-8000-000000000072',true);
 place:=(public.trip_action(t,gen_random_uuid(),'spot','{"name":"도톤보리 글리코상","category":"sight","lat":34.66876,"lng":135.50102}')->>'id')::uuid;
 insert into ctx values(t,null,place);
end $$;

-- 찬이 suggests a quest to 혜지: nothing is assigned yet, 혜지 is told, and asking again is the same proposal.
do $$
declare t uuid:=(select trip from ctx); r jsonb; again jsonb;
begin
 r:=public.propose_quest(t,'00000000-0000-4000-8000-000000000072',jsonb_build_object('name','글리코상 앞에서 같이 사진 찍기',
   'category','photo','saved_id',(select place from ctx),'reward',99999));
 update ctx set proposal=(r->>'id')::uuid;
 again:=public.propose_quest(t,'00000000-0000-4000-8000-000000000072',jsonb_build_object('name','글리코상 앞에서 같이 사진 찍기',
   'category','photo','saved_id',(select place from ctx)));
 if again->>'id'<>r->>'id' or (again->>'replayed')::boolean is not true then raise exception 'second proposal: %', again; end if;
 if jsonb_array_length(public.trip_snapshot(t)->'quests')<>0 then raise exception 'quest assigned before acceptance'; end if;
 if (select e->'draft' ? 'reward' from jsonb_array_elements(public.trip_proposals(t)) e where e->>'id'=r->>'id') then raise exception 'proposer chose the reward'; end if;
 begin perform public.propose_quest(t,'00000000-0000-4000-8000-000000000071','{"name":"혼자"}'); raise exception 'proposed to myself';
 exception when sqlstate 'PT422' then null; end;
 begin perform public.propose_quest(t,'00000000-0000-4000-8000-000000000072','{"name":"이상한","category":"bogus"}'); raise exception 'bad kind';
 exception when sqlstate 'PT422' then null; end;
 begin perform public.answer_quest_proposal((r->>'id')::uuid,true); raise exception 'proposer answered own proposal';
 exception when insufficient_privilege then null; end;
end $$;

-- Someone outside the trip can neither suggest nor read.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000073',true);
do $$
begin
 begin perform public.propose_quest((select trip from ctx),'00000000-0000-4000-8000-000000000072','{"name":"x"}'); raise exception 'outsider proposed';
 exception when insufficient_privilege then null; end;
 begin perform public.trip_proposals((select trip from ctx)); raise exception 'outsider read proposals';
 exception when insufficient_privilege then null; end;
 begin perform public.trip_stays((select trip from ctx)); raise exception 'outsider read stays';
 exception when insufficient_privilege then null; end;
end $$;

-- 혜지 sees it waiting, with a notification, and accepts: one together quest for the two of them, normal reward.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000072',true);
do $$
declare t uuid:=(select trip from ctx); list jsonb:=public.trip_proposals(t); r jsonb; q jsonb;
begin
 if jsonb_array_length(list)<>1 or list#>>'{0,status}'<>'pending' then raise exception 'inbox: %', list; end if;
 if not exists(select from public.notifications where user_id='00000000-0000-4000-8000-000000000072' and kind='quest_proposed')
 then raise exception 'not told'; end if;
 r:=public.answer_quest_proposal((select proposal from ctx),true);
 select e into q from jsonb_array_elements(public.trip_snapshot(t)->'quests') e where e->>'id'=r->>'quest_id';
 if q is null or (q->>'together')::boolean is not true or q->>'audience'<>'members' or (q->>'reward')::int<>100 or q->>'category'<>'photo'
    or q->>'saved_id' is distinct from (select place from ctx)::text
    or not (q->'assignees' @> '["00000000-0000-4000-8000-000000000071","00000000-0000-4000-8000-000000000072"]'::jsonb)
 then raise exception 'quest: %', q; end if;
 if (public.answer_quest_proposal((select proposal from ctx),true)->>'replayed')::boolean is not true then raise exception 'answered twice'; end if;
 if jsonb_array_length(public.trip_snapshot(t)->'quests')<>1 then raise exception 'second quest made'; end if;
 if jsonb_array_length(public.trip_proposals(t))<>0 then raise exception 'answered proposal still waiting'; end if;
end $$;

-- A declined proposal makes no quest; 찬이 hears the answer.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000071',true);
do $$
declare t uuid:=(select trip from ctx); r jsonb;
begin
 r:=public.propose_quest(t,'00000000-0000-4000-8000-000000000072','{"name":"라멘 먹고 별점 매기기","category":"food"}');
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000072',true);
 perform public.answer_quest_proposal((r->>'id')::uuid,false);
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000071',true);
 if jsonb_array_length(public.trip_snapshot(t)->'quests')<>1 then raise exception 'declined proposal made a quest'; end if;
 if (select count(*) from public.notifications where user_id='00000000-0000-4000-8000-000000000071' and kind='quest_answered')<>2
 then raise exception 'answers not told'; end if;
 if not exists(select from jsonb_array_elements(public.trip_proposals(t)) e where e->>'status'='declined')
 then raise exception 'answer not listed for the proposer'; end if;
end $$;

-- Stays: a saved place becomes our 묵을곳 with dates and booking; members only; wrong dates and stale edits are refused.
do $$
declare t uuid:=(select trip from ctx); hotel uuid; r jsonb; s jsonb;
begin
 hotel:=(public.trip_action(t,gen_random_uuid(),'spot','{"name":"난바 호텔","category":"other","lat":34.667,"lng":135.503}')->>'id')::uuid;
 r:=public.stay_save(t,jsonb_build_object('saved_id',hotel,'check_in',current_date,'check_out',current_date+3,
   'check_in_time','15:00','check_out_time','11:00','booking','AB-1234','memo','프런트 24시간'));
 if (select e->>'category' from jsonb_array_elements(public.trip_snapshot(t)->'places') e where e->>'id'=hotel::text)<>'stay'
 then raise exception 'place did not become a stay'; end if;
 begin perform public.stay_save(t,jsonb_build_object('saved_id',hotel,'check_in',current_date+2,'check_out',current_date+1));
   raise exception 'check-out before check-in';
 exception when sqlstate 'PT422' then null; end;
 begin perform public.stay_save(t,jsonb_build_object('saved_id',hotel,'check_in',current_date-5)); raise exception 'outside the trip';
 exception when sqlstate 'PT422' then null; end;
 begin perform public.stay_save(t,jsonb_build_object('saved_id',hotel,'revision',99)); raise exception 'stale edit';
 exception when sqlstate 'PT409' then null; end;
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000072',true);
 s:=public.trip_stays(t);
 if jsonb_array_length(s)<>1 or s#>>'{0,booking}'<>'AB-1234' or s#>>'{0,check_in_time}'<>'15:00' then raise exception 'stays: %', s; end if;
 r:=public.stay_save(t,jsonb_build_object('saved_id',hotel,'revision',1,'check_in',current_date,'check_out',current_date+2,'booking','AB-1234'));
 if (r->>'revision')::int<>2 then raise exception 'revision: %', r; end if;
end $$;

-- The day summary counts in the trip's time zone and only for members.
do $$
declare s jsonb:=public.day_summary((select trip from ctx),(now() at time zone 'Asia/Tokyo')::date);
begin
 if s->>'xp' is null or jsonb_typeof(s->'places')<>'array' or jsonb_typeof(s->'quests')<>'array' then raise exception 'summary: %', s; end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000073',true);
do $$
begin
 begin perform public.day_summary((select trip from ctx),current_date); raise exception 'outsider summary';
 exception when insufficient_privilege then null; end;
end $$;

rollback;
