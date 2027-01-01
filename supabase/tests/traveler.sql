-- A traveller's own level, home and expeditions (202701020001). Run after all migrations in a disposable database.
begin;
insert into auth.users(id) select ('00000000-0000-4000-8000-0000000000'||n)::uuid from generate_series(81,86) n;
create function pg_temp.id(u int) returns uuid language sql as $$ select ('00000000-0000-4000-8000-0000000000'||u)::uuid $$;
create function pg_temp.me(u int) returns void language sql as $$ select set_config('request.jwt.claim.sub',pg_temp.id(u)::text,true) $$;
create function pg_temp.city(n text, c text) returns int language sql as $$ select id from public.cities where ko=n and country=c order by population desc limit 1 $$;
create function pg_temp.act(t uuid, op text, p jsonb) returns jsonb language sql as $$ select public.trip_action(t,gen_random_uuid(),op,p) $$;
-- A trip of `len` days that began `ago` days ago.
create function pg_temp.trip(u int, country text, city text, ago int, len int) returns uuid language plpgsql as $$
declare t uuid; begin perform pg_temp.me(u);
 insert into public.trips(owner_id,name,country,city,start_date,end_date,timezone,relation)
  values(pg_temp.id(u),city,country,city,current_date-ago,current_date-ago+len-1,'UTC','friends') returning id into t; return t; end $$;
-- Everything the four quests ask, at a point, with or without GPS.
create function pg_temp.play(t uuid, p_lat float8, p_lng float8, gps boolean, n int default 3) returns void language plpgsql as $$
declare p uuid; begin
 for i in 1..n loop
  p:=(pg_temp.act(t,'spot',jsonb_build_object('name','s'||i||random(),'category',case i when 1 then 'sight' when 2 then 'food' else 'shop' end,'lat',p_lat,'lng',p_lng+i*0.001))->>'id')::uuid;
  perform pg_temp.act(t,'visit',jsonb_build_object('saved_id',p,'manual',not gps,'gps',case when gps then jsonb_build_object('lat',p_lat,'lng',p_lng+i*0.001,'accuracy',5) end));
  perform pg_temp.act(t,'record',jsonb_build_object('kind',case i when 1 then 'sight' when 2 then 'food' else 'shop' end,'together',false,'saved_id',p,
   'title','여기에서 본 것','body','아침 일찍 나와서 천천히 걸으며 골목과 가게를 하나씩 구경한 날, 오래 기억하고 싶다.'));
 end loop; end $$;
create function pg_temp.total(u int) returns int language sql as $$ select coalesce(sum(delta),0)::int from public.traveler_xp where user_id=pg_temp.id(u) $$;
create function pg_temp.kinds(t uuid, u int) returns jsonb language sql as $$
 select coalesce(jsonb_object_agg(kind,d),'{}') from (select l.kind,sum(l.delta) d from public.traveler_xp l join public.expeditions e on e.id=l.expedition_id
  where e.trip_id=t and l.user_id=pg_temp.id(u) group by 1) x $$;

do $$
declare t uuid; t2 uuid; r jsonb; q jsonb; n int; x bigint; before int; d date;
begin
 if (select count(*) from public.cities)<7000 then raise exception 'city data missing'; end if;
 -- The curve: every boundary up to level 500, and one XP below it.
 for lv in 2..500 loop
   x:=public.level_floor(lv);
   if public.traveler_level(x)<>lv or public.traveler_level(x-1)<>lv-1 then raise exception 'level %',lv; end if;
 end loop;
 if public.level_floor(2)<>100 or public.level_floor(5)<>700 or public.level_floor(50)<>63700 then raise exception 'curve'; end if;
 n:=public.km_between(37.566,126.978,34.694,135.502); if n not between 800 and 850 then raise exception 'seoul-osaka %',n; end if;
 -- Distance bands at their edges.
 for r in select * from jsonb_array_elements('[[49,0],[50,40],[199,40],[200,80],[499,80],[500,120],[1499,120],[1500,160],[4999,160],[5000,200]]') loop
   select coalesce(max((v->>1)::int),0) into n from jsonb_array_elements(public.balance()->'bands') v where (r->>0)::float8>=(v->>0)::float8;
   if n<>(r->>1)::int then raise exception 'band % %',r,n; end if;
 end loop;

 -- Home: first set, then kept for 90 days; never told to others; the preview knows it.
 perform pg_temp.me(81);
 if public.expedition_preview('일본','오사카',current_date,current_date+2,'friends')->>'home'<>'false' then raise exception 'home'; end if;
 r:=public.set_home(pg_temp.city('서울','KR')); if r#>>'{home,name}'<>'서울' or (r->>'level')::int<>1 or r->>'rank'<>'새내기 여행자' then raise exception '%',r; end if;
 begin perform public.set_home(pg_temp.city('파리','FR')); raise exception 'moved'; exception when sqlstate 'PT409' then null; end;
 r:=public.expedition_preview('일본','오사카',current_date,current_date+2,'friends');
 if (r->>'distance_xp')::int<>120 or (r->>'max_xp')::int<>620 or jsonb_array_length(r->'quests')<>4 then raise exception 'preview %',r; end if;
 if public.expedition_preview('x','없는 도시',current_date,current_date,'solo')->>'known'<>'false' then raise exception 'unknown city'; end if;
 if jsonb_array_length(public.find_cities('서울'))<1 or jsonb_array_length(public.find_cities('%'))<>0 then raise exception 'search'; end if;

 -- A trip under way: nothing is given for planning alone; quests pay as they are done; the rest waits for the end.
 perform pg_temp.me(81); q:=public.expedition_preview('일본','오사카',current_date-2,current_date+1,'friends')->'quests';
 t:=pg_temp.trip(81,'일본','오사카',2,4);
 insert into public.trip_members(trip_id,user_id) values(t,pg_temp.id(82));
 r:=public.my_expedition(t);
 if (select jsonb_agg(z->'name' order by z->>'slot') from jsonb_array_elements(r->'quests') z)
   is distinct from (select jsonb_agg(z->'name' order by z->>'slot') from jsonb_array_elements(q) z) then raise exception 'not as previewed: % %',q,r->'quests'; end if;
 for i in 1..3 loop perform pg_temp.act(t,'spot',jsonb_build_object('name','w'||i,'category','sight','lat',34.69,'lng',135.5+i*0.01)); end loop;
 r:=public.expedition_claim(t); if (r->>'gained')::int<>0 or not (r#>>'{quests,0,done}')::boolean then raise exception 'planning paid: %',r; end if;
 perform pg_temp.play(t,34.69,135.50,true);
 r:=public.expedition_claim(t); if (r->>'gained')::int<>300 or (r->>'settled')::boolean then raise exception 'quests: %',r; end if;
 if not (r#>>'{quests,1,verified}')::boolean then raise exception 'verified'; end if;
 r:=public.expedition_claim(t); if (r->>'gained')::int<>0 then raise exception 'twice: %',r; end if;
 begin perform public.expedition_swap(t,'local'); raise exception 'swapped a paid quest'; exception when sqlstate 'PT409' then null; end;
 perform public.set_trip_status(t,'COMPLETED');
 r:=public.expedition_claim(t);
 -- 50 all + 120 distance + 50 city + 100 country
 if (r->>'gained')::int<>320 or not (r->>'settled')::boolean or pg_temp.total(81)<>620 or (r->>'level')::int<>4 or (r->>'level_before')::int<>1
   then raise exception 'settle: %',r; end if;
 if (public.expedition_claim(t)->>'gained')::int<>0 then raise exception 'settled twice'; end if;
 -- The mate did nothing and gets nothing; their expedition is their own, and has no home.
 perform pg_temp.me(82); r:=public.expedition_claim(t);
 if pg_temp.total(82)<>0 or (r->>'home')::boolean or (r->>'settled')::boolean then raise exception 'mate: %',r; end if;
 -- The mate writes late notes within the week: self-recorded quests pay (not preparing, which is over), distance without a home does not.
 perform pg_temp.play(t,34.69,135.50,false); r:=public.expedition_claim(t);
 if pg_temp.kinds(t,82)?'distance' or pg_temp.kinds(t,82)?'country' or (pg_temp.kinds(t,82)->>'quest')::int<>250 or (r#>>'{quests,1,verified}')::boolean
   then raise exception 'late mate: % %',pg_temp.kinds(t,82),r; end if;
 -- A home chosen after the trip does not reach back.
 perform public.set_home(pg_temp.city('파리','FR')); if (public.my_expedition(t)->>'home')::boolean then raise exception 'home reached back'; end if;
 -- Strangers and the browser role get nothing.
 perform pg_temp.me(83); begin perform public.my_expedition(t); raise exception 'stranger'; exception when insufficient_privilege then null; end;

 -- Deleting the trip keeps the XP, and the same days earn nothing again, in a new trip or another one.
 perform pg_temp.me(81); delete from public.trips where id=t;
 if pg_temp.total(81)<>620 or (public.traveler()->>'expeditions')::int<>1 then raise exception 'deleted with the trip'; end if;
 t:=pg_temp.trip(81,'일본','오사카',1,2); perform pg_temp.play(t,34.69,135.50,true); perform public.set_trip_status(t,'COMPLETED');
 r:=public.expedition_claim(t); if r->>'block'<>'overlap' or pg_temp.total(81)<>620 then raise exception 'overlap: %',r; end if;

 -- Far places without GPS earn the unverified limit, and no country. With a real one nearer, the better of the two.
 perform pg_temp.me(84); perform public.set_home(pg_temp.city('서울','KR'));
 t:=pg_temp.trip(84,'호주','시드니',1,2); perform pg_temp.play(t,-33.86,151.2,false); perform public.set_trip_status(t,'COMPLETED');
 r:=public.expedition_claim(t); q:=pg_temp.kinds(t,84);
 if (q->>'distance')::int<>80 or q?'country' or (q->>'city')::int<>50 then raise exception 'claimed Sydney: %',q; end if;

 -- Several destinations: the farthest verified one counts; cities pay for two at most, all get a stamp.
 perform pg_temp.me(85); perform public.set_home(pg_temp.city('서울','KR'));
 t:=pg_temp.trip(85,'일본','오사카',3,4); perform pg_temp.play(t,35.18,129.07,true,1); perform pg_temp.play(t,34.69,135.50,true,1);
 perform pg_temp.play(t,35.69,139.69,true,1);
 -- Swapping keeps the worth and runs out.
 n:=(public.my_expedition(t)#>>'{quests,2,xp}')::int;
 for i in 1..3 loop r:=public.expedition_swap(t,'local'); if (r#>>'{quests,2,xp}')::int<>n then raise exception 'swap worth'; end if; end loop;
 begin perform public.expedition_swap(t,'local'); raise exception 'swaps'; exception when sqlstate 'PT409' then null; end;
 perform public.set_trip_status(t,'COMPLETED'); r:=public.expedition_claim(t); q:=pg_temp.kinds(t,85);
 if (r->>'km')::int not between 1100 and 1200 or (q->>'distance')::int<>120 or (q->>'city')::int<>100 or jsonb_array_length(r->'stamps')<>3 then
   raise exception 'many: % %',q,r; end if;

 -- Cancelled trips, trips with too little, and too many trips in a month.
 perform pg_temp.me(86); perform public.set_home(pg_temp.city('서울','KR'));
 t:=pg_temp.trip(86,'대한민국','부산',0,2); perform pg_temp.play(t,35.18,129.07,true); perform public.set_trip_status(t,'CANCELLED');
 if (public.expedition_claim(t)->>'gained')::int<>0 then raise exception 'cancelled'; end if;
 perform public.set_trip_status(t,'PLANNING'); delete from public.trips where id=t;
 before:=pg_temp.total(86);
 for i in 1..3 loop
   t:=pg_temp.trip(86,'대한민국','서울',i*2-1,1); perform pg_temp.act(t,'note',jsonb_build_object('body',repeat('가',40)));
   perform pg_temp.play(t,37.57,126.98,true,2); r:=public.expedition_claim(t);
   if (i<3)<>((r->>'gained')::int>0) or (i=3 and r->>'block'<>'near') then raise exception 'near %: %',i,r; end if;
 end loop;
 for i in 4..6 loop
   t:=pg_temp.trip(86,'대한민국','부산',(i-3)*2,1);
   -- As if it had been made before it began.
   update public.expeditions set home_city=pg_temp.city('서울','KR') where trip_id=t; perform pg_temp.play(t,35.18,129.07,true,2); r:=public.expedition_claim(t);
   if (i<6)<>((r->>'gained')::int>0) or (i=6 and r->>'block'<>'month') then raise exception 'month %: %',i,r; end if;
 end loop;
 -- Ledger: the client cannot write or read the tables.
 set local role authenticated;
 begin insert into public.traveler_xp(user_id,key,kind,delta) values(pg_temp.id(86),'x','quest',999); raise exception 'wrote'; exception when insufficient_privilege then null; end;
 begin perform 1 from public.traveler_homes; raise exception 'read homes'; exception when insufficient_privilege then null; end;
 begin perform public.pay(pg_temp.id(86),'x',null,'quest',999,''); raise exception 'paid itself'; exception when insufficient_privilege then null; end;
 perform public.traveler();
 reset role;
end $$;
-- A snapshot never says where anyone lives.
do $$ begin if exists(select from pg_proc where proname='trip_snapshot' and prosrc~'home') then raise exception 'home in snapshot'; end if; end $$;
rollback;
