-- Journey layer (202612200001): quest types, shared quest order, record extras and
-- idempotent XP under retries. Run after all migrations in a disposable database.
begin;
set constraints all immediate;
insert into auth.users(id) values ('00000000-0000-4000-8000-000000000031');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000031',true);
do $$
declare t uuid; a uuid; q1 uuid; q2 uuid; q3 uuid; rev int; s jsonb; order_now jsonb; req uuid:=gen_random_uuid();
 r jsonb; xp int;
begin
 insert into public.trips(name,country,city,start_date,end_date,timezone)
  values('오사카','일본','오사카',current_date,current_date+3,'Asia/Tokyo') returning id into t;
 a:=(public.trip_action(t,gen_random_uuid(),'spot','{"name":"도톤보리","category":"sight","lat":34.6687,"lng":135.5013}')->>'id')::uuid;
 q1:=(public.trip_action(t,gen_random_uuid(),'quest_create',jsonb_build_object('name','글리코상 앞에서 사진 찍기',
   'kind','SUB','priority',3,'reward',100,'saved_id',a,'category','photo'))->>'id')::uuid;
 q2:=(public.trip_action(t,gen_random_uuid(),'quest_create',jsonb_build_object('name','타코야키 먹기',
   'kind','SUB','priority',3,'reward',100,'saved_id',a,'category','food'))->>'id')::uuid;
 q3:=(public.trip_action(t,gen_random_uuid(),'quest_create',jsonb_build_object('name','산책',
   'kind','SUB','priority',3,'reward',50))->>'id')::uuid;
 s:=public.trip_snapshot(t);
 if (s->>'schema')::int<3 then raise exception 'schema marker'; end if;
 if s#>>'{quests,0,category}'<>'photo' or s#>>'{quests,2,category}'<>'free' then raise exception 'quest categories: %', s->'quests'; end if;
 if (s#>>'{quests,0,position}')::int<>1 or (s#>>'{quests,2,position}')::int<>3 then raise exception 'positions on create'; end if;

 -- Reorder needs the order the client saw; a stale order is a conflict.
 perform public.trip_action(t,gen_random_uuid(),'quest_reorder',jsonb_build_object(
   'before',jsonb_build_array(q1,q2,q3),'ids',jsonb_build_array(q3,q1,q2)));
 select jsonb_agg(x->>'id') into order_now from jsonb_array_elements(public.trip_snapshot(t)->'quests') x;
 if order_now<>jsonb_build_array(q3,q1,q2) then raise exception 'reorder result: %', order_now; end if;
 begin
   perform public.trip_action(t,gen_random_uuid(),'quest_reorder',jsonb_build_object(
     'before',jsonb_build_array(q1,q2,q3),'ids',jsonb_build_array(q1,q2,q3)));
   raise exception 'stale reorder accepted';
 exception when sqlstate 'PT409' then null;
 end;

 -- Completing twice with the same request id (a retry) grants XP once. The place-free quest is used
 -- because place, photo and food quests need an arrival or a photo first (202612210001, verified_arrival.sql).
 -- Read through the snapshot: authenticated users have no direct table access.
 -- A place-free quest is proven by its record (202612250001).
 perform public.trip_action(t,gen_random_uuid(),'record',jsonb_build_object('kind','other','together',true,'quest_id',q3,'manual',true));
 select (x->>'revision')::int into rev from jsonb_array_elements(public.trip_snapshot(t)->'quests') x where x->>'id'=q3::text;
 r:=public.trip_action(t,req,'quest_status',jsonb_build_object('id',q3,'revision',rev,'status','COMPLETED'));
 if (r->>'delta')::int<>50 then raise exception 'completion xp: %', r; end if;
 r:=public.trip_action(t,req,'quest_status',jsonb_build_object('id',q3,'revision',rev,'status','COMPLETED'));
 if r->>'replayed'<>'true' then raise exception 'retry not replayed: %', r; end if;
 xp:=(public.trip_snapshot(t)->>'xp')::int;
 if xp<>50 then raise exception 'xp after retry: %', xp; end if;

 -- Record extras round-trip, and an offline record replayed with its request id is not duplicated.
 req:=gen_random_uuid();
 perform public.trip_action(t,req,'record',jsonb_build_object('kind','sight','together',true,'saved_id',a,'quest_id',q1,
   'title','글리코상','activity','야경 보며 사진','revisit',true,'body','또 오자','manual',true));
 perform public.trip_action(t,req,'record',jsonb_build_object('kind','sight','together',true,'saved_id',a,'quest_id',q1,
   'title','글리코상','activity','야경 보며 사진','revisit',true,'body','또 오자','manual',true));
 s:=public.trip_snapshot(t);
 -- (q3 has its own record, the proof it was completed with; only q1's are counted here.)
 if (select count(*) from jsonb_array_elements(s->'experiences') x where x->>'quest_id'=q1::text)<>1
 then raise exception 'offline record duplicated'; end if;
 if not exists(select from jsonb_array_elements(s->'experiences') x where x->>'quest_id'=q1::text
   and x->>'activity'='야경 보며 사진' and (x->>'revisit')::boolean)
 then raise exception 'record extras: %', s->'experiences'; end if;
 begin
   perform public.trip_action(t,gen_random_uuid(),'quest_create',jsonb_build_object('name','x','kind','SUB',
     'priority',3,'reward',10,'category','dance'));
   raise exception 'unknown quest category accepted';
 exception when check_violation then null;
 end;
end $$;
rollback;
