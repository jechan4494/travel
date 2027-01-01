-- A traveller's own level (2027-01-02). XP that belongs to a person and survives the trip it came from.
--   * cities, countries: where home and the places of a trip are (data: 202701020002_cities).
--   * traveler_homes: my home town, never shown to anyone else, changed at most every 90 days.
--   * expeditions: one person's side of a trip: their home when they joined, and four quests of their own.
--   * traveler_xp: the ledger. One row per (person, key), so nothing is paid twice; levels are computed from its sum.
--   * stamps: the cities a person has been to, first time only.
-- Quests are judged from what is already recorded (places, check-ins, records, photos, notes). Without GPS they count as
-- the traveller's own record and are not called verified. Every function answers about the caller only.
begin;

-- ------------------------------------------------------------------------------------------ balance
-- All numbers in one row, so they can be tuned without touching code.
create table public.traveler_balance(
 one boolean primary key default true check(one),
 rules jsonb not null
);
insert into public.traveler_balance(rules) values('{
 "quests":{"prep":50,"explore":100,"local":75,"memory":75}, "all":50,
 "bands":[[50,40],[200,80],[500,120],[1500,160],[5000,200]], "unverified":80,
 "city":50, "country":100, "firsts":100, "own":10, "own_max":5,
 "month":4, "near_km":50, "near_month":2, "join_days":3, "late_days":7, "home_days":90, "activities":2, "swaps":3,
 "ranks":[[1,"새내기 여행자"],[3,"방랑자"],[6,"탐험가"],[10,"개척자"],[15,"세계 여행자"],[20,"마스터 탐험가"],[30,"전설의 여행자"]]
}');
create function public.balance() returns jsonb language sql stable security definer set search_path='' as $$
 select rules from public.traveler_balance
$$;

-- Level L starts at 25*(L-1)*(L+2) XP.
create function public.traveler_level(xp bigint) returns int language sql immutable set search_path='' as $$
 select floor((sqrt(9+0.16*greatest(xp,0)::numeric)-1)/2)::int
$$;
create function public.level_floor(level int) returns bigint language sql immutable set search_path='' as $$
 select 25::bigint*(level-1)*(level+2)
$$;

-- ------------------------------------------------------------------------------------------ places in the world
create table public.countries(code text primary key check(code ~ '^[A-Z]{2}$'), ko text not null);
create table public.cities(
 id int primary key, name text not null, ko text, country text not null references public.countries,
 lat double precision not null, lng double precision not null, population int not null
);
create index cities_lat on public.cities(lat);
create index cities_ko on public.cities(ko);

create function public.km_between(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision)
returns double precision language sql immutable set search_path='' as $$
 select 2*6371*asin(least(1,sqrt(power(sin(radians(lat2-lat1)/2),2)
  +cos(radians(lat1))*cos(radians(lat2))*power(sin(radians(lng2-lng1)/2),2))))
$$;
-- The city a point belongs to: the nearest one within 60 km.
create function public.city_at(p_lat double precision, p_lng double precision) returns int language sql stable
security definer set search_path='' as $$
 select id from public.cities c where c.lat between p_lat-0.6 and p_lat+0.6 and public.km_between(p_lat,p_lng,c.lat,c.lng)<=60
 order by public.km_between(p_lat,p_lng,c.lat,c.lng) limit 1
$$;
create function public.city_card(target int) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',c.id,'name',coalesce(c.ko,c.name),'country',n.ko,'code',c.country)
 from public.cities c join public.countries n on n.code=c.country where c.id=target
$$;
-- The city a trip names ("일본", "오사카"), if it is one we know.
create function public.city_named(p_country text, p_city text) returns int language sql stable security definer set search_path='' as $$
 select c.id from public.cities c join public.countries n on n.code=c.country
 where (c.ko=trim(p_city) or lower(c.name)=lower(trim(p_city)))
   and (n.ko=trim(p_country) or n.code=upper(trim(p_country)) or (n.code='KR' and trim(p_country)='한국'))
 order by c.population desc limit 1
$$;
create function public.find_cities(q text) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare text_ text:=replace(replace(replace(trim(q),'\','\\'),'%','\%'),'_','\_');
begin
 if auth.uid() is null then raise insufficient_privilege; end if;
 if length(text_)<1 or length(text_)>60 then return '[]'; end if;
 return coalesce((select jsonb_agg(public.city_card(id) order by population desc) from (
  select id,population from public.cities where ko like text_||'%' or name ilike text_||'%' order by population desc limit 12) c),'[]');
end $$;

-- ------------------------------------------------------------------------------------------ a person's own
create table public.traveler_homes(
 user_id uuid primary key references auth.users on delete cascade,
 city_id int not null references public.cities,
 changed_at timestamptz not null default now()
);
alter table public.trips add column if not exists started_at timestamptz;

create table public.expeditions(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users on delete cascade,
 -- Kept when the trip is deleted: what was earned stays, and the same days cannot be rewarded again.
 trip_id uuid references public.trips on delete set null,
 name text not null, start_date date not null, end_date date not null,
 home_city int references public.cities,
 km int, far_city int references public.cities, far_verified boolean not null default false,
 settled_at timestamptz,
 created_at timestamptz not null default now(),
 unique(user_id,trip_id)
);
create index expeditions_trip on public.expeditions(trip_id);

create table public.expedition_templates(
 id text primary key, slot text not null check(slot in ('prep','explore','local','memory')),
 name text not null, description text not null,
 -- What counts: place categories, record kinds; empty means any.
 categories text[] not null default '{}', kinds text[] not null default '{}',
 relations text[] not null default '{}', min_days int not null default 1
);
insert into public.expedition_templates values
 ('prep-plan','prep','나만의 원정 계획','가고 싶은 곳을 저장하거나 일정을 넣어요.','{}','{}','{}',1),
 ('prep-wish','prep','지도에 깃발 꽂기','궁금한 곳을 지도에 저장해요.','{}','{}','{}',1),
 ('prep-route','prep','모험의 동선 그리기','저장한 곳을 일정에 넣어 동선을 만들어요.','{}','{}','{}',2),
 ('explore-sight','explore','새로운 명소 발견','명소에 도착해서 도착을 누르거나, 다녀온 이야기를 한 줄 남겨요.','{sight}','{}','{}',1),
 ('explore-any','explore','낯선 곳에 첫 발자국','어디든 좋아요. 새로운 곳에 도착하거나 이야기를 남겨요.','{}','{}','{}',1),
 ('explore-walk','explore','현지 거리 탐험','시장이나 가게 거리를 걸어요. 사지 않고 구경만 해도 돼요.','{shop,sight}','{}','{}',1),
 ('explore-together','explore','함께 찾은 풍경','일행과 들른 곳에 도착하거나 이야기를 남겨요.','{}','{}','{couple,friends,family}',1),
 ('local-food','local','현지의 맛 기록','무엇을 먹었는지 기록해요. 편의점 간식이나 길거리 음식도 좋아요.','{}','{food}','{}',1),
 ('local-cafe','local','쉬어 가는 한 모금','카페나 벤치에서 쉬어 간 순간을 기록해요.','{cafe,food}','{food,other}','{}',1),
 ('local-culture','local','이 동네만의 장면','이곳에서만 본 것, 들은 것을 기록해요.','{}','{sight,shop,other}','{}',1),
 ('local-market','local','가게 구경 일지','기억에 남는 가게나 물건을 기록해요. 사지 않아도 돼요.','{}','{shop,other}','{}',1),
 ('memory-photo','memory','추억 한 장','사진을 한 장 올리거나, 30자 이상 글로 남겨요.','{}','{}','{}',1),
 ('memory-diary','memory','오늘의 여행 일기','기억하고 싶은 순간을 30자 이상 적거나 사진으로 남겨요.','{}','{}','{}',1),
 ('memory-letter','memory','미래의 나에게','다음에 다시 읽을 이야기를 30자 이상 적거나 사진으로 남겨요.','{}','{}','{}',2);

create table public.expedition_quests(
 expedition_id uuid not null references public.expeditions on delete cascade,
 slot text not null check(slot in ('prep','explore','local','memory')),
 template text not null references public.expedition_templates,
 swaps int not null default 0,
 primary key(expedition_id,slot)
);

create table public.traveler_xp(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users on delete cascade,
 key text not null check(length(key) between 1 and 120),
 expedition_id uuid references public.expeditions on delete set null,
 kind text not null check(kind in ('quest','all','distance','city','country','own','correction')),
 delta int not null check(delta<>0 and (delta>0 or kind='correction')),
 label text,
 created_at timestamptz not null default now(),
 unique(user_id,key)
);
create index traveler_xp_expedition on public.traveler_xp(expedition_id);

create table public.stamps(
 user_id uuid not null references auth.users on delete cascade,
 city_id int not null references public.cities,
 expedition_id uuid references public.expeditions on delete set null,
 verified boolean not null,
 created_at timestamptz not null default now(),
 primary key(user_id,city_id)
);

do $$ declare tab text; begin
 foreach tab in array array['traveler_balance','countries','cities','traveler_homes','expeditions','expedition_templates',
  'expedition_quests','traveler_xp','stamps'] loop
  execute format('alter table public.%I enable row level security',tab);
  execute format('revoke all on public.%I from public, anon, authenticated',tab);
 end loop;
end $$;

-- ------------------------------------------------------------------------------------------ starting an expedition
create function public.trip_started() returns trigger language plpgsql set search_path='' as $$
begin
 if new.status='ACTIVE' and old.status<>'ACTIVE' then new.started_at:=now();
 elsif new.status='PLANNING' then new.started_at:=null; end if;
 return new;
end $$;
create trigger trip_started before update of status on public.trips for each row execute function public.trip_started();

-- Same person, city and first day: the same quests, so the preview while making a trip shows what it will get.
create function public.pick_template(p_slot text, seed text, days int, relation text, recent text[], skip text[])
returns text language sql stable security definer set search_path='' as $$
 select id from public.expedition_templates t
 where t.slot=p_slot and days>=t.min_days and (t.relations='{}' or relation=any(t.relations)) and t.id<>all(skip)
 order by (id=any(recent)),md5(seed||id) limit 1
$$;
create function public.recent_templates(person uuid) returns text[] language sql stable security definer set search_path='' as $$
 select coalesce(array_agg(q.template),'{}') from public.expedition_quests q
 where q.expedition_id in (select id from public.expeditions where user_id=person order by created_at desc limit 2)
$$;

create function public.expedition_of(target uuid, person uuid) returns public.expeditions language plpgsql security definer
set search_path='' as $$
declare e public.expeditions; t public.trips; recent text[];
begin
 select * into t from public.trips where id=target;
 if not found or not exists(select from public.trip_members where trip_id=target and user_id=person) then
   raise insufficient_privilege; end if;
 select * into e from public.expeditions where trip_id=target and user_id=person;
 if found then return e; end if;
 recent:=public.recent_templates(person);
 -- A trip that is already over gets no home: its distance cannot be chosen afterwards.
 insert into public.expeditions(user_id,trip_id,name,start_date,end_date,home_city)
  values(person,target,t.name,t.start_date,t.end_date,case when now()<public.trip_closed_at(t) then
    (select city_id from public.traveler_homes where user_id=person) end)
  on conflict(user_id,trip_id) do nothing returning * into e;
 if e.id is null then select * into e from public.expeditions where trip_id=target and user_id=person; return e; end if;
 insert into public.expedition_quests(expedition_id,slot,template)
  select e.id,s,public.pick_template(s,person::text||t.city||t.start_date,t.end_date-t.start_date+1,t.relation,recent,'{}')
  from unnest(array['prep','explore','local','memory']) s;
 return e;
end $$;
create function public.begin_expedition() returns trigger language plpgsql security definer set search_path='' as $$
begin perform public.expedition_of(new.trip_id,new.user_id); return null; end $$;
create trigger begin_expedition after insert on public.trip_members for each row execute function public.begin_expedition();

-- ------------------------------------------------------------------------------------------ what was really done
-- My activities on the trip, between its start and a week after its end. One row per place or placeless record.
create function public.expedition_activity(e public.expeditions) returns table(ref text, saved_id uuid, lat double precision,
 lng double precision, category text, verified boolean, told boolean, kind text)
language sql stable security definer set search_path='' as $$
 with w as (select t.id,least(t.start_date::timestamp at time zone t.timezone,coalesce(t.started_at,'infinity')) since,
   public.trip_closed_at(t)+make_interval(days=>(public.balance()->>'late_days')::int) until
  from public.trips t where t.id=e.trip_id)
 select 'place:'||c.saved_id,c.saved_id,s.lat,s.lng,s.category,not c.manual,false,null
  from w join public.checkins c on c.trip_id=w.id and c.user_id=e.user_id and not c.simulated and c.created_at>=w.since and c.created_at<w.until
  join public.saved_places s on s.id=c.saved_id where s.category not in ('stay','transport')
 union all
 select coalesce('place:'||x.saved_id,'record:'||x.id),x.saved_id,s.lat,s.lng,s.category,false,true,x.kind
  from w join public.experiences x on x.trip_id=w.id and x.user_id=e.user_id and x.created_at>=w.since and x.created_at<w.until
  left join public.saved_places s on s.id=x.saved_id
  where length(regexp_replace(concat(x.title,x.body,x.activity),'\s','','g'))>=5
   or exists(select from public.travel_photos p where p.experience_id=x.id and p.user_id=e.user_id)
 union all
 select 'note:'||n.id,null,null,null,null,false,false,'note'
  from w join public.travel_notes n on n.trip_id=w.id and n.user_id=e.user_id and n.created_at>=w.since and n.created_at<w.until
  where length(regexp_replace(n.body,'\s','','g'))>=30
$$;

create function public.expedition_progress(e public.expeditions) returns jsonb language plpgsql stable security definer
set search_path='' as $$
declare t public.trips; b jsonb:=public.balance(); q record; n int; goal int; ok boolean; rows_ jsonb:='[]'; since timestamptz; until timestamptz;
begin
 select * into t from public.trips where id=e.trip_id;
 since:=least(t.start_date::timestamp at time zone t.timezone,coalesce(t.started_at,'infinity'));
 until:=public.trip_closed_at(t)+make_interval(days=>(b->>'late_days')::int);
 for q in select x.slot,x.swaps,m.* from public.expedition_quests x join public.expedition_templates m on m.id=x.template
   where x.expedition_id=e.id order by array_position(array['prep','explore','local','memory'],x.slot) loop
   goal:=1; ok:=false;
   if q.slot='prep' then
     goal:=case when t.end_date>t.start_date then 3 else 1 end;
     select (select count(*) from public.saved_places where trip_id=t.id and created_by=e.user_id and category<>'stay' and created_at<public.trip_closed_at(t))
      +(select count(*) from public.itinerary_items where trip_id=t.id and updated_by=e.user_id and created_at<public.trip_closed_at(t))
      +(select count(*) from public.place_votes where trip_id=t.id and user_id=e.user_id) into n;
   elsif q.slot='explore' then
     select count(distinct a.ref),coalesce(bool_or(a.verified),false) into n,ok from public.expedition_activity(e) a
      where a.saved_id is not null and (a.verified or a.told) and (q.categories='{}' or a.category=any(q.categories));
   elsif q.slot='local' then
     select count(*) into n from public.expedition_activity(e) a where a.told
      and (a.kind=any(q.kinds) or a.category=any(q.categories));
   else
     select (select count(*) from public.travel_photos p where p.trip_id=t.id and p.user_id=e.user_id and p.created_at>=since and p.created_at<until)
      +(select count(*) from public.experiences x where x.trip_id=t.id and x.user_id=e.user_id and x.created_at>=since and x.created_at<until
         and length(regexp_replace(coalesce(x.body,''),'\s','','g'))>=30)
      +(select count(*) from public.expedition_activity(e) a where a.kind='note') into n;
   end if;
   rows_:=rows_||jsonb_build_object('slot',q.slot,'template',q.id,'name',q.name,'description',q.description,
     'xp',(b->'quests'->>q.slot)::int,'value',least(n,goal),'goal',goal,'done',n>=goal,'verified',ok,
     'paid',exists(select from public.traveler_xp where user_id=e.user_id and key='quest:'||e.id||':'||q.slot),
     'swaps',greatest(0,(b->>'swaps')::int-q.swaps));
 end loop;
 return rows_;
end $$;

-- How far from home: the farthest place with a record. Only a GPS arrival earns more than the unverified limit.
create function public.expedition_reach(e public.expeditions) returns table(km int, city int, sure boolean, xp int)
language sql stable security definer set search_path='' as $$
 with b as (select public.balance() r),
 spots as (select public.km_between(h.lat,h.lng,a.lat,a.lng) d,a.lat,a.lng,bool_or(a.verified) ok
  from public.expedition_activity(e) a join public.cities h on h.id=e.home_city where a.lat is not null group by 1,2,3),
 worth as (select s.*,(select case when s.ok then x else least(x,(b.r->>'unverified')::int) end
   from (select coalesce(max((v->>1)::int) filter(where s.d>=(v->>0)::float8),0) x from b,jsonb_array_elements(b.r->'bands') v) y,b) x from spots s)
 select round(d)::int,public.city_at(lat,lng),ok,x from worth order by x desc,d desc limit 1
$$;

-- Why this expedition earns nothing, or null. Looks at what other expeditions of the same person already earned.
create function public.expedition_block(e public.expeditions) returns text language sql stable security definer set search_path='' as $$
 with b as (select public.balance() r),
 o as (select x.* from public.expeditions x where x.user_id=e.user_id and x.id<>e.id
   and exists(select from public.traveler_xp l where l.expedition_id=x.id and l.delta>0)),
 t as (select * from public.trips where id=e.trip_id)
 select case
  when (select status from t)='CANCELLED' then 'cancelled'
  -- Two trips may share a travelling day, not more.
  when exists(select from o where (o.start_date<e.end_date and e.start_date<o.end_date) or o.start_date=e.start_date
    or (e.start_date=e.end_date and e.start_date between o.start_date and o.end_date)
    or (o.start_date=o.end_date and o.start_date between e.start_date and e.end_date)) then 'overlap'
  when (select count(*) from o where o.start_date>e.start_date-30 and o.start_date<e.start_date+30)>=(select (r->>'month')::int from b) then 'month'
  -- A trip whose distance is not known counts as near: leaving out the home or the places must not pay more.
  when coalesce(e.km,0)<(select (r->>'near_km')::int from b) and (select count(*) from o where coalesce(o.km,0)<(select (r->>'near_km')::int from b)
    and o.start_date>e.start_date-30 and o.start_date<e.start_date+30)>=(select (r->>'near_month')::int from b) then 'near'
 end
$$;

create function public.pay(person uuid, p_key text, expedition uuid, p_kind text, amount int, p_label text) returns int
language plpgsql security definer set search_path='' as $$
declare got uuid;
begin
 if coalesce(amount,0)<=0 then return 0; end if;
 insert into public.traveler_xp(user_id,key,expedition_id,kind,delta,label) values(person,p_key,expedition,p_kind,amount,p_label)
  on conflict(user_id,key) do nothing returning id into got;
 return case when got is null then 0 else amount end;
end $$;

-- ------------------------------------------------------------------------------------------ for the app
create function public.expedition_view(e public.expeditions) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare t public.trips; b jsonb:=public.balance(); reach record; goal public.cities; home public.cities; ahead int; total bigint; mine int; acts int;
begin
 select * into t from public.trips where id=e.trip_id;
 select * into reach from public.expedition_reach(e);
 select * into home from public.cities where id=e.home_city;
 select * into goal from public.cities where id=public.city_named(t.country,t.city);
 ahead:=case when home.id is not null and goal.id is not null then round(public.km_between(home.lat,home.lng,goal.lat,goal.lng))::int end;
 select coalesce(sum(delta),0) into total from public.traveler_xp where user_id=e.user_id;
 select coalesce(sum(delta),0) into mine from public.traveler_xp where expedition_id=e.id;
 select count(distinct ref) into acts from public.expedition_activity(e);
 return jsonb_build_object('id',e.id,'phase',public.trip_phase(t),'quests',public.expedition_progress(e),
  'home',e.home_city is not null,'ahead_km',ahead,
  'ahead_xp',(select coalesce(max((v->>1)::int),0) from jsonb_array_elements(b->'bands') v where ahead>=(v->>0)::int),
  'km',coalesce(e.km,reach.km),'verified',coalesce(reach.sure,false),
  'activities',acts,'activities_needed',(b->>'activities')::int,
  'placed',exists(select from public.expedition_activity(e) a where a.saved_id is not null),
  -- Too near is only said once there is a place to tell it from.
  'block',(select case when k='near' and e.km is null and reach.km is null and acts=0 then null else k end from public.expedition_block(e) k),'settled',e.settled_at is not null,'earned',mine,
  'rows',coalesce((select jsonb_agg(jsonb_build_object('kind',kind,'delta',delta,'label',label) order by created_at,key)
    from public.traveler_xp where expedition_id=e.id),'[]'),
  'stamps',coalesce((select jsonb_agg(public.city_card(city_id)||jsonb_build_object('verified',verified)) from public.stamps where expedition_id=e.id),'[]'),
  'xp',total,'level',public.traveler_level(total),'level_before',public.traveler_level(total-mine),'all_bonus',(b->>'all')::int);
end $$;

create function public.my_expedition(target uuid) returns jsonb language plpgsql security definer set search_path='' as $$
begin return public.expedition_view(public.expedition_of(target,auth.uid())); end $$;

-- Pays whatever is due now: finished quests once the trip is under way, and everything else once it is over.
-- Safe to call at any time and from several phones at once.
create function public.expedition_claim(target uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); e public.expeditions; t public.trips; b jsonb:=public.balance(); reach record; q jsonb; got int:=0;
 acts int; placed boolean; phase text; n int; spot record; home_country text; cities_paid int; countries_paid int; near_before boolean;
begin
 if me is null then raise insufficient_privilege; end if;
 perform pg_advisory_xact_lock(hashtextextended('traveler:'||me,0));
 e:=public.expedition_of(target,me);
 select * into t from public.trips where id=target;
 phase:=public.trip_phase(t);
 select * into reach from public.expedition_reach(e);
 if e.settled_at is null then
   update public.expeditions set name=t.name,start_date=t.start_date,end_date=t.end_date,km=reach.km,far_city=reach.city,
     far_verified=coalesce(reach.sure,false) where id=e.id returning * into e;
 end if;
 select count(distinct a.ref),coalesce(bool_or(a.saved_id is not null),false) into acts,placed from public.expedition_activity(e) a;
 if phase in ('ACTIVE','COMPLETED') and acts>0 and public.expedition_block(e) is null then
   for q in select * from jsonb_array_elements(public.expedition_progress(e)) loop
     if (q->>'done')::boolean then
       got:=got+public.pay(me,'quest:'||e.id||':'||(q->>'slot'),e.id,'quest',(q->>'xp')::int,q->>'name'); end if;
   end loop;
   if phase='COMPLETED' and acts>=(b->>'activities')::int and placed then
     if (select count(*) from public.traveler_xp where expedition_id=e.id and kind='quest')=4 then
       got:=got+public.pay(me,'all:'||e.id,e.id,'all',(b->>'all')::int,'퀘스트 모두 완료'); end if;
     if e.settled_at is null then
       -- The same journey cut in two: the second part, straight after and in the same city, gets no distance again.
       near_before:=exists(select from public.expeditions x where x.user_id=me and x.id<>e.id and x.settled_at is not null
         and x.far_city=e.far_city and x.start_date<=e.end_date+(b->>'join_days')::int and x.end_date>=e.start_date-(b->>'join_days')::int);
       if not near_before then
         got:=got+public.pay(me,'distance:'||e.id,e.id,'distance',reach.xp,'원정 거리'); end if;
       -- Quests the travellers made themselves: a little each.
       select least(count(*),(b->>'own_max')::int) into n from (select 1 from public.xp_transactions x left join public.quest_completions c on c.id=x.completion_id
         where x.trip_id=target and x.user_id=me and x.delta>0 and (x.participant_id is not null or c.id is not null and c.reversed_at is null)) y;
       got:=got+public.pay(me,'own:'||e.id,e.id,'own',n*(b->>'own')::int,'직접 만든 퀘스트');
       select country into home_country from public.cities where id=e.home_city;
       cities_paid:=0; countries_paid:=0;
       for spot in select z.city,bool_or(z.verified) ok,c.country,coalesce(c.ko,c.name) label,n_.ko country_name
         from (select public.city_at(a.lat,a.lng) city,a.verified from public.expedition_activity(e) a where a.lat is not null) z
         join public.cities c on c.id=z.city join public.countries n_ on n_.code=c.country
         where z.city is distinct from e.home_city group by 1,3,4,5 order by 2 desc,1 loop
         -- A country counts from the first GPS arrival there. Without a home town nobody can tell which one is abroad.
         if spot.ok and home_country is not null and spot.country<>home_country and countries_paid<(b->>'firsts')::int then
           n:=public.pay(me,'country:'||spot.country,e.id,'country',(b->>'country')::int,spot.country_name);
           countries_paid:=countries_paid+n; got:=got+n; end if;
         insert into public.stamps(user_id,city_id,expedition_id,verified) values(me,spot.city,e.id,spot.ok) on conflict do nothing;
         if found and cities_paid<(b->>'firsts')::int then
           n:=public.pay(me,'city:'||spot.city,e.id,'city',(b->>'city')::int,spot.label);
           cities_paid:=cities_paid+n; got:=got+n; end if;
       end loop;
       update public.expeditions set settled_at=now() where id=e.id returning * into e;
     end if;
   end if;
 end if;
 return public.expedition_view(e)||jsonb_build_object('gained',got);
end $$;

-- Another quest of the same kind, worth the same.
create function public.expedition_swap(target uuid, p_slot text) returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); e public.expeditions; t public.trips; q public.expedition_quests; next_ text;
begin
 if me is null then raise insufficient_privilege; end if;
 e:=public.expedition_of(target,me);
 select * into t from public.trips where id=target;
 select * into q from public.expedition_quests where expedition_id=e.id and slot=p_slot for update;
 if not found then raise sqlstate 'PT422' using message='slot'; end if;
 if q.swaps>=(public.balance()->>'swaps')::int or public.trip_phase(t) in ('COMPLETED','CANCELLED')
   or exists(select from public.traveler_xp where user_id=me and key='quest:'||e.id||':'||p_slot) then raise sqlstate 'PT409' using message='swap'; end if;
 next_:=public.pick_template(p_slot,e.id::text||q.swaps,t.end_date-t.start_date+1,t.relation,'{}',array[q.template]);
 if next_ is null then raise sqlstate 'PT409' using message='swap'; end if;
 update public.expedition_quests set template=next_,swaps=swaps+1 where expedition_id=e.id and slot=p_slot;
 return public.expedition_view(e);
end $$;

-- What a trip there would be worth to me, before it is made.
create function public.expedition_preview(p_country text, p_city text, p_start date, p_end date, p_relation text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me uuid:=auth.uid(); b jsonb:=public.balance(); home public.cities; goal public.cities; far int; bonus int; recent text[]; quests jsonb; first_city boolean; first_country boolean;
begin
 if me is null then raise insufficient_privilege; end if;
 if p_end<p_start then raise sqlstate 'PT422' using message='dates'; end if;
 select c.* into home from public.traveler_homes h join public.cities c on c.id=h.city_id where h.user_id=me;
 select * into goal from public.cities where id=public.city_named(p_country,p_city);
 far:=case when home.id is not null and goal.id is not null then round(public.km_between(home.lat,home.lng,goal.lat,goal.lng))::int end;
 select coalesce(max((v->>1)::int),0) into bonus from jsonb_array_elements(b->'bands') v where far>=(v->>0)::int;
 recent:=public.recent_templates(me);
 select jsonb_agg(jsonb_build_object('slot',s,'name',m.name,'description',m.description,'xp',(b->'quests'->>s)::int) order by n) into quests
  from unnest(array['prep','explore','local','memory']) with ordinality x(s,n)
  join public.expedition_templates m on m.id=public.pick_template(s,me::text||p_city||p_start,p_end-p_start+1,p_relation,recent,'{}');
 first_city:=goal.id is not null and goal.id is distinct from home.id and not exists(select from public.stamps where user_id=me and city_id=goal.id);
 first_country:=goal.id is not null and home.id is not null and goal.country<>home.country
  and not exists(select from public.traveler_xp where user_id=me and key='country:'||goal.country);
 return jsonb_build_object('home',home.id is not null,'known',goal.id is not null,'km',far,'distance_xp',bonus,'quests',quests,
  'all_bonus',(b->>'all')::int,'first_city',first_city,'first_country',first_country,
  'max_xp',(select sum(v::int) from jsonb_each_text(b->'quests') w(k,v))+(b->>'all')::int+bonus
    +case when first_city then (b->>'city')::int else 0 end+case when first_country then (b->>'country')::int else 0 end);
end $$;

create function public.traveler() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me uuid:=auth.uid(); b jsonb:=public.balance(); total bigint; lv int; h public.traveler_homes; rank_ jsonb; next_rank jsonb;
begin
 if me is null then raise insufficient_privilege; end if;
 select coalesce(sum(delta),0) into total from public.traveler_xp where user_id=me;
 total:=greatest(total,0); lv:=public.traveler_level(total);
 select * into h from public.traveler_homes where user_id=me;
 select r into rank_ from jsonb_array_elements(b->'ranks') r where (r->>0)::int<=lv order by (r->>0)::int desc limit 1;
 select r into next_rank from jsonb_array_elements(b->'ranks') r where (r->>0)::int>lv order by (r->>0)::int limit 1;
 return jsonb_build_object('xp',total,'level',lv,'floor',public.level_floor(lv),'next',public.level_floor(lv+1),
  'rank',rank_->>1,'rank_level',(rank_->>0)::int,'next_rank',next_rank->>1,'next_rank_level',(next_rank->>0)::int,
  'home',case when h.user_id is not null then public.city_card(h.city_id)||jsonb_build_object('change_after',
    h.changed_at+make_interval(days=>(b->>'home_days')::int)) end,
  'expeditions',(select count(*) from public.expeditions where user_id=me and settled_at is not null),
  -- One way, straight line, home to the farthest place of each expedition.
  'km',(select coalesce(sum(km),0) from public.expeditions where user_id=me and settled_at is not null),
  'cities',(select count(*) from public.stamps where user_id=me),
  'countries',(select count(distinct c.country) from public.stamps s join public.cities c on c.id=s.city_id where s.user_id=me),
  'recent',coalesce((select jsonb_agg(x) from (select l.kind,l.delta,l.label,l.created_at at,e.name expedition from public.traveler_xp l
    left join public.expeditions e on e.id=l.expedition_id where l.user_id=me order by l.created_at desc,l.key limit 12) x),'[]'));
end $$;

create function public.set_home(p_city int) returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); h public.traveler_homes;
begin
 if me is null then raise insufficient_privilege; end if;
 if not exists(select from public.cities where id=p_city) then raise sqlstate 'PT422' using message='city'; end if;
 perform pg_advisory_xact_lock(hashtextextended('traveler:'||me,0));
 select * into h from public.traveler_homes where user_id=me;
 if h.city_id=p_city then return public.traveler(); end if;
 if h.user_id is null then
   insert into public.traveler_homes(user_id,city_id) values(me,p_city);
   -- The first answer also counts for trips that are not over yet. Later ones only for new trips.
   update public.expeditions e set home_city=p_city from public.trips t where t.id=e.trip_id and e.user_id=me and e.home_city is null
     and e.settled_at is null and now()<public.trip_closed_at(t);
 elsif h.changed_at+make_interval(days=>(public.balance()->>'home_days')::int)>now() then raise sqlstate 'PT409' using message='home';
 else update public.traveler_homes set city_id=p_city,changed_at=now() where user_id=me; end if;
 return public.traveler();
end $$;

do $$ declare f record; begin
 for f in select p.oid::regprocedure sig,p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in
  ('balance','traveler_level','level_floor','km_between','city_at','city_card','city_named','find_cities','trip_started','pick_template','recent_templates',
   'expedition_of','begin_expedition','expedition_activity','expedition_progress','expedition_reach','expedition_block','pay','expedition_view',
   'my_expedition','expedition_claim','expedition_swap','expedition_preview','traveler','set_home') loop
  execute format('revoke all on function %s from public,anon,authenticated',f.sig);
  if f.proname in ('find_cities','my_expedition','expedition_claim','expedition_swap','expedition_preview','traveler','set_home') then
    execute format('grant execute on function %s to authenticated',f.sig); end if;
 end loop;
end $$;
commit;
