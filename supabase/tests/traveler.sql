-- A traveller's own level, home and expeditions (202701020001). Run after all migrations in a disposable database.
begin;
set local timezone='UTC';
insert into auth.users(id) select ('00000000-0000-4000-8000-0000000000'||n)::uuid from generate_series(70,89) n;
create function pg_temp.id(u int) returns uuid language sql as $$ select ('00000000-0000-4000-8000-0000000000'||u)::uuid $$;
create function pg_temp.me(u int) returns void language sql as $$ select set_config('request.jwt.claim.sub',pg_temp.id(u)::text,true) $$;
create function pg_temp.city(n text, c text) returns int language sql as $$ select id from public.cities where ko=n and country=c order by population desc limit 1 $$;
-- A trip of `len` days that began `ago` days ago.
create function pg_temp.trip(u int, country text, city text, ago int, len int) returns uuid language plpgsql as $$
declare t uuid; begin perform pg_temp.me(u);
 insert into public.trips(owner_id,name,country,city,start_date,end_date,timezone,relation)
  values(pg_temp.id(u),city,country,city,current_date-ago,current_date-ago+len-1,'UTC','friends') returning id into t; return t; end $$;
-- What is saved counts when its transaction commits. This test is one transaction, so each action is flushed by hand, and
-- moved back a little: things saved at the very same moment are one activity.
create function pg_temp.flush() returns void language plpgsql as $$ begin
 set constraints log_visit,log_record,log_note,log_photo immediate; set constraints log_visit,log_record,log_note,log_photo deferred;
 update public.checkins set created_at=created_at-interval '1 minute'; update public.experiences set created_at=created_at-interval '1 minute'; end $$;
create function pg_temp.act(t uuid, op text, p jsonb) returns jsonb language plpgsql as $$ declare r jsonb; begin
 r:=public.trip_action(t,gen_random_uuid(),op,p); perform pg_temp.flush(); return r; end $$;
create function pg_temp.spot(t uuid, cat text, p_lat float8, p_lng float8) returns uuid language sql as $$
 select (pg_temp.act(t,'spot',jsonb_build_object('name',cat||random(),'category',cat,'lat',p_lat,'lng',p_lng))->>'id')::uuid $$;
create function pg_temp.arrive(t uuid, p uuid, gps boolean) returns void language sql as $$
 select pg_temp.act(t,'visit',jsonb_build_object('saved_id',p,'manual',not gps,'gps',case when gps then
  (select jsonb_build_object('lat',lat,'lng',lng,'accuracy',5) from public.saved_places where trip_id=t and id=p) end)) $$;
create function pg_temp.tell(t uuid, p uuid, kind text, body text) returns jsonb language sql as $$
 select pg_temp.act(t,'record',jsonb_build_object('kind',kind,'together',false,'saved_id',p,'title','여기에서 본 것','body',body)) $$;
create function pg_temp.diary(t uuid) returns void language sql as $$ select pg_temp.act(t,'note',jsonb_build_object('body',repeat('가',30))) $$;
-- Templates that take anything, so a test does not depend on which quest the trip happens to recommend.
create function pg_temp.easy(t uuid) returns void language sql as $$
 update public.expedition_quests q set template=case slot when 'prep' then 'prep-plan' when 'explore' then 'explore-any' when 'local' then 'local-culture' else 'memory-diary' end
 from public.expeditions e where e.id=q.expedition_id and e.trip_id=t and q.done_at is null $$;
create function pg_temp.total(u int) returns int language sql as $$ select coalesce(sum(delta),0)::int from public.traveler_xp where user_id=pg_temp.id(u) $$;
create function pg_temp.kinds(t uuid, u int) returns jsonb language sql as $$
 select coalesce(jsonb_object_agg(kind,d),'{}') from (select l.kind,sum(l.delta) d from public.traveler_xp l join public.expeditions e on e.id=l.expedition_id
  where e.trip_id=t and l.user_id=pg_temp.id(u) group by 1) x $$;
create function pg_temp.quest(t uuid, s text) returns jsonb language sql as $$
 select q from jsonb_array_elements(public.my_expedition(t)->'quests') q where q->>'slot'=s $$;
create function pg_temp.refused(q text, code text) returns void language plpgsql as $$ begin
 begin execute q; exception when others then if sqlstate=code then return; end if; raise; end;
 raise exception 'not refused: %',q; end $$;

-- The numbers: levels, distances, ranks, and the most one expedition can give.
do $$ declare r jsonb; b jsonb:=public.balance(); x bigint; n int; begin
 if (select count(*) from public.cities)<7000 then raise exception 'city data missing'; end if;
 for lv in 2..500 loop x:=public.level_floor(lv);
   if public.traveler_level(x)<>lv or public.traveler_level(x-1)<>lv-1 then raise exception 'level %',lv; end if; end loop;
 if public.level_floor(2)<>100 or public.level_floor(5)<>700 or public.level_floor(50)<>63700 then raise exception 'curve'; end if;
 n:=public.km_between(37.566,126.978,34.694,135.502); if n not between 800 and 850 then raise exception 'seoul-osaka %',n; end if;
 for r in select * from jsonb_array_elements('[[0,0],[49.9,0],[50,60],[199.9,60],[200,150],[499.9,150],[500,300],[1499.9,300],[1500,450],[4999.9,450],[5000,600]]') loop
   if public.distance_xp((r->>0)::float8,b)<>(r->>1)::int then raise exception 'band %',r; end if; end loop;
 if (select sum(v::int) from jsonb_each_text(b->'quests') w(k,v))+(b->>'all')::int+600+100+100+50<>(b->>'cap')::int then raise exception 'cap'; end if;
 if (select array_agg((v->>0)::int) from jsonb_array_elements(b->'ranks') v)<>'{1,5,10,20,30,40,50}' then raise exception 'ranks'; end if;
end $$;

-- The plan's first trip, step by step: 0, 150, 225, 300, 800 XP and Lv. 1, 2, 2, 3, 5.
do $$ declare t uuid; p uuid; r jsonb; w jsonb; begin
 perform pg_temp.me(81);
 if public.expedition_preview('일본','오사카',current_date,current_date+2,'friends')->>'home'<>'false' then raise exception 'home'; end if;
 r:=public.set_home(pg_temp.city('서울','KR')); if r#>>'{home,name}'<>'서울' or (r->>'level')::int<>1 or r->>'rank'<>'새내기 여행자' or r->'news'<>'null' then raise exception '%',r; end if;
 perform pg_temp.refused(format('select public.set_home(%s)',pg_temp.city('파리','FR')),'PT409');
 w:=public.expedition_preview('일본','오사카',current_date-2,current_date+1,'friends');
 if (w->>'distance_xp')::int<>300 or (w->>'max_xp')::int<>800 or (w->>'first_xp')::int<>150 or jsonb_array_length(w->'quests')<>4 then raise exception 'preview %',w; end if;
 if public.expedition_preview('x','없는 도시',current_date,current_date,'solo')->>'known'<>'false' then raise exception 'unknown city'; end if;
 t:=pg_temp.trip(81,'일본','오사카',2,4); r:=public.my_expedition(t);
 if (select jsonb_agg(z->'name') from jsonb_array_elements(r->'quests') z) is distinct from (select jsonb_agg(z->'name') from jsonb_array_elements(w->'quests') z)
   then raise exception 'not as previewed: % %',w,r; end if;
 if r->>'state'<>'startable' or pg_temp.total(81)<>0 then raise exception 'made: %',r; end if;
 perform pg_temp.easy(t);
 perform pg_temp.refused(format('select public.expedition_plan(%L)',t),'PT409');
 p:=pg_temp.spot(t,'sight',34.69,135.50);
 r:=public.expedition_plan(t); if r#>>'{quests,0,reward}'<>'pending' or pg_temp.total(81)<>0 then raise exception 'planning paid: %',r; end if;
 if public.expedition_start(t)->>'state'<>'started' then raise exception 'start'; end if;
 perform pg_temp.arrive(t,p,true); if pg_temp.total(81)<>150 or (public.traveler()->>'level')::int<>2 then raise exception 'arrival %',pg_temp.total(81); end if;
 if not (pg_temp.quest(t,'explore')->>'verified')::boolean then raise exception 'verified'; end if;
 perform pg_temp.tell(t,p,'food','라멘'); if pg_temp.total(81)<>150 then raise exception 'another kind of record'; end if;
 perform pg_temp.act(t,'record',jsonb_build_object('kind','shop','together',false,'saved_id',p,'title','골목 가게 구경','body','')); if pg_temp.total(81)<>225 or (public.traveler()->>'level')::int<>2 then raise exception 'record %',pg_temp.total(81); end if;
 perform pg_temp.diary(t); if pg_temp.total(81)<>300 or (public.traveler()->>'level')::int<>3 then raise exception 'diary %',pg_temp.total(81); end if;
 r:=public.traveler()->'news'; if (r->>'xp')::int<>300 or (r->>'level_before')::int<>1 or jsonb_array_length(r->'rows')<>4 then raise exception 'news %',r; end if;
 perform public.traveler_saw((r->>'entry')::bigint); if public.traveler()->'news'<>'null' then raise exception 'news again'; end if;
 w:=public.my_expedition(t)->'settlement'; if (w->>'total')::int<>800 or (w->>'paid')::int<>300 or (w->>'due')::int<>500 then raise exception 'settlement %',w; end if;
 r:=public.expedition_finish(t); if (r->>'gained')::int<>500 or pg_temp.total(81)<>800 or (r->>'level')::int<>5 or r->>'state'<>'settled' then raise exception 'finish %',r; end if;
 if public.traveler()->>'rank'<>'방랑자' or public.traveler()#>>'{news,level_before}'<>'3' or jsonb_array_length(r->'stamps')<>2 then raise exception 'after %',public.traveler(); end if;
 if (public.expedition_finish(t)->>'gained')::int<>0 or pg_temp.total(81)<>800 then raise exception 'settled twice'; end if;
 -- Over for me: what I add now is kept, and earns nothing.
 perform pg_temp.arrive(t,pg_temp.spot(t,'sight',35.69,139.69),true); if pg_temp.total(81)<>800 then raise exception 'after the end'; end if;
 -- Deleting the trip keeps the XP, and the same days earn nothing again.
 delete from public.trips where id=t; if pg_temp.total(81)<>800 or (public.traveler()->>'expeditions')::int<>1 then raise exception 'deleted with the trip'; end if;
 t:=pg_temp.trip(81,'일본','오사카',1,2); perform pg_temp.easy(t); perform pg_temp.arrive(t,pg_temp.spot(t,'sight',34.69,135.5),true); perform pg_temp.diary(t);
 r:=public.expedition_finish(t); if r#>>'{settlement,block}'<>'overlap' or pg_temp.total(81)<>800 then raise exception 'overlap: %',r; end if;
end $$;

-- One thing done is one quest. A record that is also the visit, or edited, deleted and written again, never fills more.
do $$ declare t uuid; p uuid; r jsonb; id uuid; begin
 perform pg_temp.me(82); t:=pg_temp.trip(82,'일본','오사카',0,1); perform pg_temp.easy(t); p:=pg_temp.spot(t,'sight',34.69,135.5);
 r:=pg_temp.tell(t,p,'sight',repeat('가',40)); id:=(r->>'id')::uuid;
 if pg_temp.total(82)<>100 or (select count(*) from public.expedition_activities a join public.expeditions e on e.id=a.expedition_id where e.trip_id=t)<>1 then raise exception 'one record: %',pg_temp.kinds(t,82); end if;
 -- Too little to settle: refused, and ending anyway adds nothing.
 if (public.my_expedition(t)#>>'{settlement,ready}')::boolean then raise exception 'ready'; end if;
 perform pg_temp.refused(format('select public.expedition_finish(%L)',t),'PT409');
 update public.experiences x set body=repeat('나',50) where x.id=(r->>'id')::uuid; perform pg_temp.flush();
 if pg_temp.total(82)<>100 then raise exception 'edited'; end if;
 perform pg_temp.act(t,'record_delete',jsonb_build_object('id',id)); perform pg_temp.tell(t,p,'sight',repeat('다',40));
 if pg_temp.total(82)<>100 then raise exception 'written again: %',pg_temp.kinds(t,82); end if;
 perform pg_temp.refused(format('select public.expedition_swap(%L,%L,%L)',t,'explore','explore-sight'),'PT409');
 if public.expedition_finish(t,true)->>'state'<>'ended' or pg_temp.total(82)<>100 then raise exception 'ended'; end if;
end $$;

-- Two people on one trip: their own home, quest, start and end.
do $$ declare t uuid; p uuid; r jsonb; w jsonb; o text; begin
 perform pg_temp.me(83); perform public.set_home(pg_temp.city('서울','KR')); perform pg_temp.me(84); perform public.set_home(pg_temp.city('후쿠오카','JP'));
 t:=pg_temp.trip(83,'일본','오사카',1,2); insert into public.trip_members(trip_id,user_id) values(t,pg_temp.id(84));
 r:=public.my_expedition(t); perform pg_temp.me(84); w:=public.my_expedition(t);
 if (select jsonb_agg(z->'template') from jsonb_array_elements(r->'quests') z)<>(select jsonb_agg(z->'template') from jsonb_array_elements(w->'quests') z) then raise exception 'recommended apart'; end if;
 if jsonb_array_length(w#>'{quests,2,options}') not between 2 and 3 then raise exception 'options %',w; end if;
 o:=w#>>'{quests,2,options,0,id}'; r:=public.expedition_swap(t,'local',o);
 if r#>>'{quests,2,template}'<>o or r#>>'{quests,2,xp}'<>'75' or r is distinct from public.my_expedition(t) then raise exception 'swap %',r; end if;
 if not exists(select from jsonb_array_elements(r#>'{quests,2,options}') z where (z->>'common')::boolean) then raise exception 'no way back'; end if;
 perform pg_temp.refused(format('select public.expedition_swap(%L,%L,%L)',t,'local','explore-any'),'PT422');
 perform pg_temp.me(83); if pg_temp.quest(t,'local')->>'template'=o then raise exception 'mate changed too'; end if;
 perform pg_temp.easy(t); p:=pg_temp.spot(t,'sight',34.69,135.5);
 perform pg_temp.arrive(t,p,true); perform pg_temp.diary(t);
 if pg_temp.total(83)<>175 or pg_temp.total(84)<>0 then raise exception 'whose: % %',pg_temp.total(83),pg_temp.total(84); end if;
 perform public.expedition_finish(t); if (pg_temp.kinds(t,83)->>'distance')::int<>300 then raise exception 'mine %',pg_temp.kinds(t,83); end if;
 perform pg_temp.me(84); if public.my_expedition(t)->>'state'<>'startable' then raise exception 'ended for both'; end if;
 perform pg_temp.arrive(t,p,true); perform pg_temp.diary(t); perform public.expedition_finish(t);
 r:=pg_temp.kinds(t,84); if (r->>'distance')::int<>150 and (r->>'distance')::int<>300 or r?'country' then raise exception 'mate %',r; end if;
 if (r->>'distance')::int<>public.distance_xp((select km from public.expeditions where trip_id=t and user_id=pg_temp.id(84)),public.balance()) then raise exception 'mate km'; end if;
 perform pg_temp.me(85); perform pg_temp.refused(format('select public.my_expedition(%L)',t),'42501');
 perform pg_temp.refused(format('select public.expedition_finish(%L)',t),'42501');
end $$;

-- Home: as it was at the start. Set after the first activity it does not count for this expedition; between start and then it does.
do $$ declare t uuid; begin
 perform pg_temp.me(85); t:=pg_temp.trip(85,'일본','오사카',0,1); perform pg_temp.easy(t);
 if public.my_expedition(t)->>'home'<>'none' then raise exception 'none'; end if;
 perform pg_temp.arrive(t,pg_temp.spot(t,'sight',34.69,135.5),true); perform public.set_home(pg_temp.city('서울','KR'));
 if public.my_expedition(t)->>'home'<>'missed' then raise exception 'missed'; end if;
 perform pg_temp.diary(t); perform public.expedition_finish(t); if pg_temp.kinds(t,85)?'distance' then raise exception 'late home paid'; end if;
 perform pg_temp.me(86); t:=pg_temp.trip(86,'일본','오사카',0,1); perform pg_temp.easy(t); perform public.expedition_start(t); perform public.set_home(pg_temp.city('서울','KR'));
 update public.traveler_homes set city_id=pg_temp.city('파리','FR') where user_id=pg_temp.id(86);
 perform pg_temp.arrive(t,pg_temp.spot(t,'sight',34.69,135.5),true); perform pg_temp.diary(t); perform public.expedition_finish(t);
 if (pg_temp.kinds(t,86)->>'distance')::int<>300 then raise exception 'start home %',pg_temp.kinds(t,86); end if;
end $$;

-- Without GPS a far place earns the limit. Several places: the farthest counts, two cities and one country pay, all are stamped.
do $$ declare t uuid; r jsonb; q jsonb; begin
 perform pg_temp.me(87); perform public.set_home(pg_temp.city('서울','KR'));
 t:=pg_temp.trip(87,'호주','시드니',1,2); perform pg_temp.easy(t); perform pg_temp.arrive(t,pg_temp.spot(t,'sight',-33.86,151.2),false); perform pg_temp.diary(t);
 perform public.expedition_finish(t); q:=pg_temp.kinds(t,87); if (q->>'distance')::int<>300 then raise exception 'claimed Sydney %',q; end if;
 perform pg_temp.me(88); perform public.set_home(pg_temp.city('서울','KR')); t:=pg_temp.trip(88,'일본','오사카',3,4); perform pg_temp.easy(t);
 perform pg_temp.arrive(t,pg_temp.spot(t,'sight',35.18,129.07),true); perform pg_temp.arrive(t,pg_temp.spot(t,'sight',34.69,135.5),true);
 perform pg_temp.arrive(t,pg_temp.spot(t,'sight',48.85,2.35),true); r:=public.expedition_finish(t); q:=pg_temp.kinds(t,88);
 if (q->>'distance')::int<>600 or (q->>'city')::int<>100 or (q->>'country')::int<>100 or jsonb_array_length(r->'stamps')<>6 then raise exception 'many % %',q,r; end if;
end $$;

-- Another destination: before anybody began everyone is offered anew; a quest already done stays.
do $$ declare t uuid; a jsonb; b jsonb; begin
 perform pg_temp.me(70); t:=pg_temp.trip(70,'일본','오사카',0,2); perform pg_temp.spot(t,'sight',34.69,135.5);
 for i in 1..6 loop
  a:=public.my_expedition(t)->'quests'; update public.trips set city='도시'||i where id=t; b:=public.my_expedition(t)->'quests'; exit when a<>b; end loop;
 if a=b then raise exception 'not replanned'; end if;
 perform public.expedition_plan(t); a:=pg_temp.quest(t,'prep'); update public.trips set city='교토' where id=t;
 if pg_temp.quest(t,'prep')->>'template'<>a->>'template' or not (pg_temp.quest(t,'prep')->>'done')::boolean then raise exception 'done quest replaced'; end if;
 if exists(select from public.expedition_quests q join public.expeditions e on e.id=q.expedition_id where e.trip_id=t
   and (not q.template=any(q.options) or cardinality(q.options)<>(select count(distinct o) from unnest(q.options) o))) then raise exception 'options'; end if;
end $$;

-- Cancelled, future and long past trips; and how often: next door twice in 30 days, without GPS four times, with GPS always.
do $$ declare t uuid; r jsonb; begin
 perform pg_temp.me(71); perform public.set_home(pg_temp.city('서울','KR'));
 t:=pg_temp.trip(71,'대한민국','부산',0,2); perform pg_temp.easy(t); perform public.set_trip_status(t,'CANCELLED');
 insert into public.travel_notes(trip_id,user_id,body) values(t,pg_temp.id(71),repeat('가',40)); perform pg_temp.flush();
 if pg_temp.total(71)<>0 then raise exception 'cancelled'; end if;
 t:=pg_temp.trip(71,'대한민국','부산',-5,2); insert into public.travel_notes(trip_id,user_id,body) values(t,pg_temp.id(71),repeat('가',40)); perform pg_temp.flush();
 perform pg_temp.refused(format('select public.expedition_start(%L)',t),'PT409'); perform pg_temp.refused(format('select public.expedition_finish(%L)',t),'PT409');
 t:=pg_temp.trip(71,'대한민국','부산',20,2); insert into public.travel_notes(trip_id,user_id,body) values(t,pg_temp.id(71),repeat('가',40)); perform pg_temp.flush();
 if pg_temp.total(71)<>0 or exists(select from public.expedition_activities a join public.expeditions e on e.id=a.expedition_id where e.user_id=pg_temp.id(71)) then raise exception 'outside the trip'; end if;
 -- On the last days of the week after it, it still counts.
 t:=pg_temp.trip(71,'대한민국','부산',7,2); perform pg_temp.easy(t); insert into public.travel_notes(trip_id,user_id,body) values(t,pg_temp.id(71),repeat('가',40)); perform pg_temp.flush();
 if pg_temp.total(71)<>75 then raise exception 'late note'; end if;
 perform pg_temp.me(72); perform public.set_home(pg_temp.city('서울','KR'));
 for i in 1..3 loop t:=pg_temp.trip(72,'대한민국','서울',i-1,1); perform pg_temp.easy(t); perform pg_temp.arrive(t,pg_temp.spot(t,'sight',37.57,126.98),true); perform pg_temp.diary(t);
   r:=public.expedition_finish(t); if (i<3)<>(pg_temp.kinds(t,72)<>'{}') or (i=3 and r#>>'{settlement,block}'<>'near') then raise exception 'near %: %',i,r; end if; end loop;
 perform pg_temp.me(73); perform public.set_home(pg_temp.city('서울','KR'));
 for i in 1..5 loop t:=pg_temp.trip(73,'대한민국','부산',i-1,1); perform pg_temp.easy(t); perform pg_temp.arrive(t,pg_temp.spot(t,'sight',35.18,129.07),false); perform pg_temp.diary(t);
   r:=public.expedition_finish(t); if (i<5)<>(pg_temp.kinds(t,73)<>'{}') or (i=5 and r#>>'{settlement,block}'<>'month') then raise exception 'month %: %',i,r; end if; end loop;
 perform pg_temp.me(74); perform public.set_home(pg_temp.city('서울','KR'));
 for i in 1..6 loop t:=pg_temp.trip(74,'대한민국','부산',i-1,1); perform pg_temp.easy(t); perform pg_temp.arrive(t,pg_temp.spot(t,'sight',35.18,129.07),true); perform pg_temp.diary(t);
   r:=public.expedition_finish(t); if r#>>'{settlement,block}' is not null or pg_temp.kinds(t,74)='{}' then raise exception 'real trip %: %',i,r; end if; end loop;
end $$;

-- A failure in the game never costs what the person wrote.
do $$ declare t uuid; begin
 perform pg_temp.me(75); t:=pg_temp.trip(75,'일본','오사카',0,1); drop table public.stamps cascade; alter table public.traveler_xp rename to gone;
 perform pg_temp.diary(t); if not exists(select from public.travel_notes where trip_id=t) then raise exception 'note lost'; end if;
 raise sqlstate 'ZZ001'; exception when sqlstate 'ZZ001' then null;
end $$;

-- Every destination the app offers has a theme and its own quests, recommended first; a repeat visit brings others.
do $$ declare t uuid; r jsonb; p jsonb; begin
 if (select count(*) from public.city_themes)<>33 or exists(select from public.city_themes c where (select count(*) from public.expedition_templates x
   where x.country=c.country and x.city=c.city)<>3 or public.city_named(c.country,c.city) is null) then raise exception 'themes'; end if;
 perform pg_temp.me(76); t:=pg_temp.trip(76,'일본','오사카',0,2); r:=public.my_expedition(t); p:=public.expedition_preview('일본','오사카',current_date+9,current_date+10,'friends');
 if r->>'theme'<>'미식과 네온의 도시' or p->>'theme'<>r->>'theme' or r#>>'{quests,1,template}'<>'osaka-explore' or r#>>'{quests,2,template}'<>'osaka-local' then raise exception 'osaka %',r; end if;
 if p#>>'{quests,1,name}'<>r#>>'{quests,1,name}' then raise exception 'only planned, and already used up'; end if;
 perform public.expedition_start(t); p:=public.expedition_preview('일본','오사카',current_date+9,current_date+10,'friends');
 if p#>>'{quests,1,name}'=r#>>'{quests,1,name}' then raise exception 'same again'; end if;
 if exists(select from jsonb_array_elements(r->'quests') q,jsonb_array_elements(q->'options') o join public.expedition_templates x on x.id=o->>'id' where x.city is distinct from null) then raise exception 'foreign option'; end if;
 if (r->>'met')::boolean or (r->>'mate')::boolean then raise exception 'met'; end if;
 perform public.expedition_meet(t); if not (public.my_expedition(t)->>'met')::boolean then raise exception 'not met'; end if;
 insert into public.trip_members(trip_id,user_id) values(t,pg_temp.id(77)); perform pg_temp.me(77); r:=public.my_expedition(t);
 if (r->>'met')::boolean or not (r->>'mate')::boolean then raise exception 'mate met'; end if;
 t:=pg_temp.trip(77,'일본','나고야',20,2); if public.my_expedition(t)->'theme'<>'null' or public.my_expedition(t)#>>'{quests,1,template}' like 'osaka%' then raise exception 'general'; end if;
end $$;

-- The hidden quest: three kinds of places find one, once; told after the introduction; paid with the settlement and only then.
do $$ declare t uuid; r jsonb; h text; begin
 perform pg_temp.me(78); perform public.set_home(pg_temp.city('서울','KR')); t:=pg_temp.trip(78,'일본','오사카',0,1); perform pg_temp.easy(t);
 perform pg_temp.arrive(t,pg_temp.spot(t,'sight',34.69,135.5),true); perform pg_temp.arrive(t,pg_temp.spot(t,'cafe',34.69,135.5),true);
 if public.my_expedition(t)->'hidden'<>'null' then raise exception 'found too soon'; end if;
 perform pg_temp.arrive(t,pg_temp.spot(t,'shop',34.69,135.5),true); r:=public.my_expedition(t);
 if r#>>'{hidden,name}'<>'도시의 세 가지 얼굴' or (r#>>'{hidden,told}')::boolean or pg_temp.kinds(t,78)?'hidden' then raise exception 'hidden %',r->'hidden'; end if;
 perform public.expedition_meet(t); if (public.my_expedition(t)#>>'{hidden,told}')::boolean then raise exception 'told with the introduction'; end if;
 perform public.expedition_meet(t,true); if not (public.my_expedition(t)#>>'{hidden,told}')::boolean then raise exception 'not told'; end if;
 select hidden into h from public.expeditions where trip_id=t; perform pg_temp.arrive(t,pg_temp.spot(t,'sight',34.7,135.5),true); perform pg_temp.arrive(t,pg_temp.spot(t,'sight',34.71,135.5),true);
 if (select hidden from public.expeditions where trip_id=t)<>h then raise exception 'found another'; end if;
 perform public.expedition_finish(t); perform public.expedition_finish(t); if (pg_temp.kinds(t,78)->>'hidden')::int<>50 then raise exception 'hidden pay %',pg_temp.kinds(t,78); end if;
end $$;

-- What is collected: by level, and by what settled expeditions add up to. Kept when the trip goes. Only what is mine can be worn.
do $$ declare t uuid; r jsonb; w jsonb; begin
 r:=public.collection(); if jsonb_array_length(r->'items')<>28 or jsonb_array_length(r->'stamps')<>2 or (r#>>'{stamps,0,visits}')::int<>1 then raise exception 'collection %',r; end if;
 w:=public.traveler(); if not (w->'fresh') @> '[{"name":"첫 발걸음"}]' or not (w#>'{news,unlocks}') @> '["새벽 하늘"]' or (w#>>'{next_unlock,level}')::int<=(w->>'level')::int then raise exception 'traveler %',w; end if;
 if exists(select from jsonb_array_elements(r->'items') i where (i->>'owned')::boolean and (i->>'level')::int>(r->>'level')::int) then raise exception 'owned too soon'; end if;
 if (select (i->>'count')::int from jsonb_array_elements(r->'items') i where i->>'id'='title-history')<>3 then raise exception 'progress'; end if;
 perform pg_temp.refused('select public.collection_wear(''title'',''title-food'')','PT422'); perform pg_temp.refused('select public.collection_wear(''title'',''bg-dawn'')','PT422');
 perform pg_temp.refused('select public.collection_wear(''background'',''bg-legend'')','PT422');
 if public.collection_wear('background','bg-dawn')#>>'{background,id}'<>'bg-dawn' or public.traveler()#>>'{style,background,name}'<>'새벽 하늘' then raise exception 'wear'; end if;
 if public.collection_wear('background')<>'{}' then raise exception 'take off'; end if;
 perform public.collection_saw(); if public.traveler()->'fresh'<>'[]' or exists(select from jsonb_array_elements(public.collection()->'items') i where (i->>'fresh')::boolean) then raise exception 'still new'; end if;
 -- Ten cafes on one trip, settled: a title, and it stays when the trip is deleted. Before the settlement it is not counted.
 perform pg_temp.me(79); t:=pg_temp.trip(79,'일본','오사카',0,1); for i in 1..10 loop perform pg_temp.arrive(t,pg_temp.spot(t,'cafe',34.69,135.5),false); end loop;
 if (select (i->>'count')::int from jsonb_array_elements(public.collection()->'items') i where i->>'id'='title-cafe')<>0 then raise exception 'before the end'; end if;
 perform public.expedition_finish(t); if public.collection_wear('title','title-cafe')#>>'{title,name}'<>'카페 방랑자' then raise exception 'cafe'; end if;
 if (select count(*) from public.traveler_awards where user_id=pg_temp.id(79))<>2 then raise exception 'awards'; end if;
 delete from public.trips where id=t; if public.traveler()#>>'{style,title,name}'<>'카페 방랑자' then raise exception 'lost with the trip'; end if;
 if public.collection()->'level' is null or (select count(*) from public.traveler_style where user_id=pg_temp.id(78))<>0 then raise exception 'whose'; end if;
 -- Losing the level takes the look off again.
 insert into public.traveler_xp(user_id,key,kind,delta) values(pg_temp.id(79),'t','all',900); perform public.collection_wear('frame','frame-wander');
 insert into public.traveler_xp(user_id,key,kind,delta) values(pg_temp.id(79),'t2','correction',-900); if public.traveler()->'style'?'frame' then raise exception 'kept a look'; end if;
end $$;

-- The browser role can neither read nor write any of it, and nobody is told where anyone lives.
do $$ begin
 perform pg_temp.me(81); set local role authenticated;
 perform pg_temp.refused($q$insert into public.traveler_xp(user_id,key,kind,delta) values(auth.uid(),'x','quest',999)$q$,'42501');
 perform pg_temp.refused('select 1 from public.traveler_homes','42501'); perform pg_temp.refused('select 1 from public.expedition_activities','42501');
 perform pg_temp.refused($q$select public.pay(auth.uid(),'x',null,'quest',999,'')$q$,'42501');
 perform pg_temp.refused($q$select public.log_activity(auth.uid(),gen_random_uuid(),'diary','x',null,null,true,'{memory}')$q$,'42501');
 perform pg_temp.refused('select 1 from public.traveler_awards','42501'); perform pg_temp.refused('select public.traveler_core()','42501');
 perform pg_temp.refused('select public.grant_awards(auth.uid())','42501'); perform public.collection(); perform public.traveler(); reset role;
 if exists(select from pg_proc where proname='trip_snapshot' and prosrc~'home') then raise exception 'home in snapshot'; end if;
end $$;
rollback;
