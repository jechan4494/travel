-- Map-first world: places, experience records, avatars, shared achievements and the
-- live-location topic policy. Run after all migrations in a disposable database.
begin;
set constraints all immediate;
insert into auth.users(id) values ('00000000-0000-4000-8000-000000000021'),
 ('00000000-0000-4000-8000-000000000022'), ('00000000-0000-4000-8000-000000000023');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000021',true);
create temp table ids(name text primary key, id uuid) on commit drop;
grant all on ids to authenticated;
do $$
declare t uuid; t2 uuid; a uuid; b uuid; dup uuid; q uuid; r uuid; mine uuid; code text; s jsonb;
begin
 insert into public.trips(name,country,city,start_date,end_date,timezone)
  values('오사카','일본','오사카',current_date,current_date+3,'Asia/Tokyo') returning id into t;
 insert into ids values('trip',t);
 a:=(public.trip_action(t,gen_random_uuid(),'spot','{"name":"도톤보리","category":"sight","lat":34.6687,"lng":135.5013,"osm_ref":"osm:N:4029007869"}')->>'id')::uuid;
 dup:=(public.trip_action(t,gen_random_uuid(),'spot','{"name":"도톤보리 다시","category":"food","lat":34.6687,"lng":135.5013,"osm_ref":"osm:N:4029007869"}')->>'id')::uuid;
 if a is null or a<>dup then raise exception 'same OSM place must map to one saved place'; end if;
 b:=(public.trip_action(t,gen_random_uuid(),'spot','{"name":"강가 벤치","category":"other","lat":34.67,"lng":135.50}')->>'id')::uuid;
 insert into ids values('spot_a',a),('spot_b',b);
 begin
   perform public.trip_action(t,gen_random_uuid(),'spot','{"category":"other","lat":34.67,"lng":135.50}');
   raise exception 'place without a name or Google id accepted';
 exception when check_violation or not_null_violation then null;
 end;

 -- Several free quests on the same place, no date required.
 q:=(public.trip_action(t,gen_random_uuid(),'quest_create',jsonb_build_object('name','라멘 먹기','kind','SUB','priority',3,'reward',100,'saved_id',a))->>'id')::uuid;
 perform public.trip_action(t,gen_random_uuid(),'quest_create',jsonb_build_object('name','둘이 사진 찍기','kind','SUB','priority',3,'reward',50,'saved_id',a));
 if (select count(*) from jsonb_array_elements(public.trip_snapshot(t)->'quests') x where x->>'saved_id'=a::text)<>2
 then raise exception 'multiple quests per place'; end if;

 r:=(public.trip_action(t,gen_random_uuid(),'record',jsonb_build_object('kind','food','together',true,'saved_id',a,'quest_id',q,
   'title','돈코츠 라멘','rating',5,'amount','980','currency','JPY','body','진했다','manual',true))->>'id')::uuid;
 mine:=(public.trip_action(t,gen_random_uuid(),'record','{"kind":"other","together":false,"body":"혼자 산책"}')->>'id')::uuid;
 insert into ids values('together',r),('mine',mine);
 s:=public.trip_snapshot(t);
 if jsonb_array_length(s->'experiences')<>2 then raise exception 'records missing from snapshot'; end if;
 if jsonb_array_length(s->'visits')<>1 or s#>>'{visits,0,saved_id}'<>a::text then raise exception 'record should stamp the place'; end if;
 if not (s->'badges' ? '첫 기록' and s->'badges' ? '함께라서') then raise exception 'record badges: %', s->'badges'; end if;
 if (s#>>'{places,0,lat}')::float8 is null or s#>>'{places,0,name}' is null then raise exception 'place coordinates'; end if;
 perform public.trip_action(t,gen_random_uuid(),'avatar','{"avatar":{"body":"#FFC6D9","accent":"#FF8FAB","hat":"ribbon"}}');
 if public.trip_snapshot(t)#>>'{members,0,avatar,hat}'<>'ribbon' then raise exception 'avatar'; end if;
 code:=public.trip_action(t,gen_random_uuid(),'invite','{}')->>'code';
 insert into ids values('code',null);
 update ids set name='code:'||code where name='code';

 -- A place with a visit cannot be deleted from under the history.
 begin
   perform public.trip_action(t,gen_random_uuid(),'spot_delete',jsonb_build_object('id',a));
   raise exception 'visited place deleted';
 exception when foreign_key_violation then null;
 end;
end $$;

-- Partner joins and shares the same world.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000022',true);
do $$
declare t uuid:=(select id from ids where name='trip'); code text:=(select substr(name,6) from ids where name like 'code:%');
 s jsonb; t2 uuid; q2 uuid;
begin
 begin
   perform public.trip_action(t,gen_random_uuid(),'record','{"kind":"other","together":false}');
   raise exception 'outsider wrote a record';
 exception when insufficient_privilege then null;
 end;
 -- Joining is a request the owner approves (202612220001).
 perform public.redeem_invite(code);
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000021',true);
 perform public.answer_join(t,'00000000-0000-4000-8000-000000000022',true);
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000022',true);
 s:=public.trip_snapshot(t);
 if not (s->'badges' ? '함께라서') then raise exception 'shared achievement not given to partner: %', s->'badges'; end if;
 if s ? 'badges' and s->'badges' ? '첫 기록' then raise exception 'personal badge leaked to partner'; end if;
 -- Together records are editable by both; personal ones only by their author.
 perform public.trip_action(t,gen_random_uuid(),'record_edit',jsonb_build_object('id',(select id from ids where name='together'),
   'kind','food','together',true,'title','돈코츠 라멘','rating',4));
 begin
   perform public.trip_action(t,gen_random_uuid(),'record_delete',jsonb_build_object('id',(select id from ids where name='mine')));
   raise exception 'partner deleted a personal record';
 exception when insufficient_privilege then null;
 end;
 begin
   perform public.trip_action(t,gen_random_uuid(),'spot_delete',jsonb_build_object('id',(select id from ids where name='spot_b')));
   raise exception 'partner deleted a place they did not add';
 exception when insufficient_privilege then null;
 end;
 -- Records cannot point at another trip's quest.
 insert into public.trips(name,country,city,start_date,end_date,timezone)
  values('다른 여행','한국','서울',current_date,current_date,'Asia/Seoul') returning id into t2;
 q2:=(public.trip_action(t2,gen_random_uuid(),'quest_create','{"name":"x","kind":"SUB","priority":1,"reward":10}')->>'id')::uuid;
 begin
   perform public.trip_action(t,gen_random_uuid(),'record',jsonb_build_object('kind','other','together',false,'quest_id',q2));
   raise exception 'cross-trip quest link accepted';
 exception when foreign_key_violation then null;
 end;
 -- Live location topic: members may send and receive on their trip topic only.
 perform set_config('realtime.topic','trip:'||t,true);
 insert into realtime.messages(topic,extension,event,payload) values('trip:'||t,'broadcast','pos','{}');
 if not exists(select from realtime.messages where topic='trip:'||t) then raise exception 'member cannot read own topic'; end if;
end $$;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000023',true);
do $$
declare t uuid:=(select id from ids where name='trip');
begin
 perform set_config('realtime.topic','trip:'||t,true);
 if exists(select from realtime.messages) then raise exception 'outsider read live positions'; end if;
 begin
   insert into realtime.messages(topic,extension,event,payload) values('trip:'||t,'broadcast','pos','{}');
   raise exception 'outsider broadcast to trip topic';
 exception when insufficient_privilege then null;
 end;
 begin
   perform public.trip_snapshot(t); raise exception 'snapshot leaked';
 exception when insufficient_privilege then null;
 end;
end $$;

-- Per-member XP: A earned 100 for the quest, B nothing.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000021',true);
do $$
declare t uuid:=(select id from ids where name='trip'); s jsonb; q jsonb;
begin
 s:=public.trip_snapshot(t);
 q:=(select x from jsonb_array_elements(s->'quests') x where x->>'name'='라멘 먹기');
 -- Since 202612210001 a quest at a mapped place needs a GPS-verified arrival; it upgrades the record's stamp (no new XP).
 perform public.trip_action(t,gen_random_uuid(),'visit',jsonb_build_object('saved_id',q->>'saved_id','manual',false,
   'gps',jsonb_build_object('lat',34.6687,'lng',135.5013,'accuracy',10)));
 perform public.trip_action(t,gen_random_uuid(),'quest_status',jsonb_build_object('id',q->>'id','revision',(q->>'revision')::int,'status','COMPLETED'));
 s:=public.trip_snapshot(t);
 if (select (m->>'xp')::int from jsonb_array_elements(s->'members') m where m->>'user_id'='00000000-0000-4000-8000-000000000021')<>130
   or (select (m->>'xp')::int from jsonb_array_elements(s->'members') m where m->>'user_id'='00000000-0000-4000-8000-000000000022')<>0
   or (s->>'xp')::int<>130 then raise exception 'member xp: %', s->'members'; end if;
end $$;

-- RPG layer: quest plans, simulated visits without XP, and one review per person.
do $$
declare t uuid:=(select id from ids where name='trip'); b uuid:=(select id from ids where name='spot_b');
 r uuid:=(select id from ids where name='together'); s jsonb; q uuid; before int;
begin
 q:=(public.trip_action(t,gen_random_uuid(),'quest_create',jsonb_build_object('name','시계 구경','kind','SUB','priority',3,
   'reward',50,'saved_id',b,'menu','타코야키','activity','빅카메라 시계 코너','budget','3000','budget_currency','JPY'))->>'id')::uuid;
 s:=public.trip_snapshot(t);
 if not exists(select from jsonb_array_elements(s->'quests') x where x->>'id'=q::text and x->>'menu'='타코야키'
   and x->>'activity'='빅카메라 시계 코너' and (x->>'budget')::numeric=3000 and x->>'budget_currency'='JPY')
 then raise exception 'quest plan fields'; end if;
 before:=(s->>'xp')::int;
 if (public.trip_action(t,gen_random_uuid(),'visit',jsonb_build_object('saved_id',b,'manual',true,'simulated',true))) ? 'delta'
 then raise exception 'simulated visit earned xp'; end if;
 s:=public.trip_snapshot(t);
 if (s->>'xp')::int<>before then raise exception 'simulated visit changed xp'; end if;
 if not exists(select from jsonb_array_elements(s->'visits') v where v->>'saved_id'=b::text and (v->>'simulated')::boolean)
 then raise exception 'simulated flag'; end if;
 perform public.trip_action(t,gen_random_uuid(),'comment',jsonb_build_object('experience_id',r,'body','국물 최고'));
 perform public.trip_action(t,gen_random_uuid(),'comment',jsonb_build_object('experience_id',r,'body','면이 쫄깃'));
 s:=public.trip_snapshot(t);
 if jsonb_array_length(s->'comments')<>1 or s#>>'{comments,0,body}'<>'면이 쫄깃' then raise exception 'one review per person: %', s->'comments'; end if;
 perform public.trip_action(t,gen_random_uuid(),'comment',jsonb_build_object('experience_id',r,'body',''));
 if jsonb_array_length(public.trip_snapshot(t)->'comments')<>0 then raise exception 'empty review should remove it'; end if;
end $$;
rollback;
