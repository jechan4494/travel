-- A traveller's own level (2027-01-02). XP that belongs to a person and survives the trip it came from.
--   * cities, countries: where home and the places of a trip are (data: 202701020002_cities).
--   * traveler_homes: my home town, never shown to anyone else, changed at most every 90 days.
--   * trip_quests: what the trip recommends, one per slot, the same for everybody on it.
--   * expeditions, expedition_quests: one person's side of a trip: their start, home, end, and the quest they chose per slot.
--   * expedition_activities: what they did, written down once by triggers. One activity serves one slot at most, and
--     deleting the record later neither frees the slot nor earns it again.
--   * traveler_xp: the ledger. One row per (person, key), so nothing is paid twice; levels are computed from its sum.
--   * stamps: the cities and countries a person has been to.
-- Quest XP is paid in the transaction that saves the activity; distance, firsts and the bonus when the person ends their
-- expedition. Without GPS a visit counts as the traveller's own record. Every function answers about the caller only.
begin;

-- ------------------------------------------------------------------------------------------ balance
-- All numbers in one row per version, so they can be tuned without touching code. An expedition keeps the version it began with.
create table public.traveler_balance(version int primary key, rules jsonb not null);
insert into public.traveler_balance(version,rules) values(1,'{
 "quests":{"prep":50,"explore":100,"local":75,"memory":75}, "all":50,
 "bands":[[50,60],[200,150],[500,300],[1500,450],[5000,600]], "unverified":300,
 "city":50, "cities":2, "country":100, "countries":1, "hidden":50, "cap":1200,
 "month":4, "near_km":50, "near_month":2, "join_days":1, "late_days":7, "home_days":90, "activities":2,
 "ranks":[[1,"새내기 여행자"],[5,"방랑자"],[10,"탐험가"],[20,"개척자"],[30,"세계 여행자"],[40,"마스터 탐험가"],[50,"전설의 여행자"]]
}');
create function public.balance(v int default null) returns jsonb language sql stable security definer set search_path='' as $$
 select rules from public.traveler_balance where v is null or version=v order by version desc limit 1
$$;

-- Level L starts at 25*(L-1)*(L+2) XP.
create function public.traveler_level(xp bigint) returns int language sql immutable set search_path='' as $$
 select floor((sqrt(9+0.16*greatest(xp,0)::numeric)-1)/2)::int
$$;
create function public.level_floor(level int) returns bigint language sql immutable set search_path='' as $$
 select 25::bigint*(level-1)*(level+2)
$$;
-- XP for a distance, before rounding it.
create function public.distance_xp(km double precision, b jsonb) returns int language sql immutable set search_path='' as $$
 select coalesce(max((v->>1)::int),0) from jsonb_array_elements(b->'bands') v where km>=(v->>0)::float8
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
 select id from public.cities c where c.lat between p_lat-0.6 and p_lat+0.6
  and (abs(p_lat)>85 or abs(p_lng)>179 or c.lng between p_lng-0.6/cos(radians(p_lat)) and p_lng+0.6/cos(radians(p_lat))) and public.km_between(p_lat,p_lng,c.lat,c.lng)<=60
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

create table public.expedition_templates(
 id text primary key, slot text not null check(slot in ('prep','explore','local','memory')),
 name text not null, description text not null,
 -- What counts: place categories, record kinds; empty means any. Preparing: what there must be to look over.
 categories text[] not null default '{}', kinds text[] not null default '{}',
 need text check(need in ('place','item','own')), relations text[] not null default '{}', min_days int not null default 1,
 check((slot='prep')=(need is not null)),
 -- Written for one destination (202701020004); null fits anywhere.
 country text, city text, check((country is null)=(city is null))
);
create table public.city_themes(country text not null, city text not null, title text not null, primary key(country,city));
insert into public.expedition_templates(id,slot,name,description,categories,kinds,need,relations,min_days) values
 ('prep-plan','prep','나만의 원정 계획','일행이 모아 둔 곳을 살펴보고 내 계획을 확인해요.','{}','{}','place','{}',1),
 ('prep-wish','prep','지도에 깃발 꽂기','내가 가고 싶은 곳을 하나 저장하고 내 계획을 확인해요.','{}','{}','own','{}',1),
 ('prep-route','prep','모험의 동선 그리기','일정에 장소를 넣고 내 계획을 확인해요.','{}','{}','item','{}',1),
 ('prep-look','prep','첫 장면 그려 보기','저장한 곳 가운데 가장 기대되는 곳을 떠올리며 계획을 확인해요.','{}','{}','place','{}',1),
 ('explore-sight','explore','새로운 명소 발견','명소 한 곳에 도착하거나 다녀온 이야기를 남겨요.','{sight}','{}',null,'{}',1),
 ('explore-any','explore','낯선 곳에 첫 발자국','어디든 한 곳에 도착하거나 다녀온 이야기를 남겨요.','{}','{}',null,'{}',1),
 ('explore-walk','explore','현지 거리 탐험','시장이나 가게 거리 한 곳을 걸어요. 사지 않고 구경만 해도 돼요.','{shop,sight}','{}',null,'{}',1),
 ('explore-together','explore','함께 찾은 풍경','일행과 들른 곳 하나에 도착하거나 이야기를 남겨요.','{}','{}',null,'{couple,friends,family}',1),
 ('explore-rest','explore','동네의 쉼터','카페나 식당처럼 머물다 간 곳에 도착하거나 이야기를 남겨요.','{cafe,food}','{}',null,'{}',1),
 ('local-food','local','현지의 맛 기록','무엇을 먹었는지 기록해요. 편의점 간식이나 길거리 음식도 좋아요.','{}','{food}',null,'{}',1),
 ('local-cafe','local','쉬어 가는 한 모금','카페나 벤치에서 쉬어 간 순간을 기록해요.','{cafe}','{food,other}',null,'{}',1),
 ('local-culture','local','이 동네만의 장면','이곳에서만 본 것, 들은 것을 기록해요.','{}','{sight,shop,other}',null,'{}',1),
 ('local-market','local','가게 구경 일지','기억에 남는 가게나 물건을 기록해요. 사지 않아도 돼요.','{}','{shop,other}',null,'{}',1),
 ('memory-photo','memory','추억 한 장','사진을 한 장 올리거나 30자 이상 글로 남겨요.','{}','{}',null,'{}',1),
 ('memory-diary','memory','오늘의 여행 일기','기억하고 싶은 순간을 30자 이상 적거나 사진으로 남겨요.','{}','{}',null,'{}',1),
 ('memory-letter','memory','미래의 나에게','다음에 다시 읽을 이야기를 30자 이상 적거나 사진으로 남겨요.','{}','{}',null,'{}',1),
 ('memory-scene','memory','오늘의 한 장면','하루에서 한 장면을 골라 30자 이상 적거나 사진으로 남겨요.','{}','{}',null,'{}',1);

-- What the trip recommends to everybody.
-- Found by what somebody does on a trip, never announced before. At most one each expedition; paid when it is settled.
create table public.hidden_quests(id text primary key, name text not null, description text not null);
insert into public.hidden_quests(id,name,description) values
 ('faces','도시의 세 가지 얼굴','음식점, 카페, 명소, 가게 가운데 세 종류의 장소에 발자국을 남겼어요.'),
 ('sights','시간의 수집가','서로 다른 명소 세 곳에 발자국을 남겼어요.'),
 ('taste','하루의 맛 지도','음식점과 카페를 합쳐 서로 다른 세 곳에 발자국을 남겼어요.'),
 ('days','사흘의 이야기','여행하는 동안 사흘에 걸쳐 기록을 남겼어요.');
create table public.trip_quests(
 trip_id uuid not null references public.trips on delete cascade,
 slot text not null check(slot in ('prep','explore','local','memory')),
 template text not null references public.expedition_templates,
 primary key(trip_id,slot)
);

create table public.expeditions(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users on delete cascade,
 -- Kept when the trip is deleted: what was earned stays, and the same days cannot be rewarded again.
 trip_id uuid references public.trips on delete set null,
 name text not null, start_date date not null, end_date date not null,
 policy int not null references public.traveler_balance,
 started_at timestamptz,
 -- When this person was shown the expedition for the first time, on any device.
 met_at timestamptz,
 -- Home as it was at the start. Fixed without one: no distance reward for this expedition.
 home_city int references public.cities, home_fixed_at timestamptz,
 km double precision, far_city int references public.cities, far_verified boolean not null default false,
 -- Ended without being settled: too little was recorded for the rest of the rewards.
 ended_at timestamptz, settled_at timestamptz,
 -- The hidden quest this expedition came upon, kept from then on, and when the person was told.
 hidden text references public.hidden_quests, hidden_told_at timestamptz,
 created_at timestamptz not null default now(),
 unique(user_id,trip_id), check(settled_at is null or ended_at is not null)
);
create index expeditions_trip on public.expeditions(trip_id);

create table public.expedition_quests(
 expedition_id uuid not null references public.expeditions on delete cascade,
 slot text not null check(slot in ('prep','explore','local','memory')),
 template text not null references public.expedition_templates,
 -- The trip's recommendation first, then the others to choose from. Stored, so opening the screen again changes nothing.
 options text[] not null,
 -- Set once and never cleared: from then on the quest cannot be changed.
 done_at timestamptz,
 primary key(expedition_id,slot)
);

create table public.expedition_activities(
 id bigint generated always as identity primary key,
 expedition_id uuid not null references public.expeditions on delete cascade,
 -- Places and times go with the trip; only the totals of a settled expedition stay.
 trip_id uuid not null references public.trips on delete cascade,
 source text not null check(length(source)<=80),
 kind text not null check(kind in ('visit','record','diary')),
 saved_id uuid, lat double precision, lng double precision, city int references public.cities, category text, topic text,
 verified boolean not null default false,
 slot text check(slot in ('explore','local','memory')),
 created_at timestamptz not null default now(),
 unique(expedition_id,source), unique(expedition_id,slot)
);

create table public.traveler_xp(
 id bigint generated always as identity primary key,
 user_id uuid not null references auth.users on delete cascade,
 key text not null check(length(key) between 1 and 120),
 expedition_id uuid references public.expeditions on delete set null,
 kind text not null check(kind in ('quest','all','distance','city','country','hidden','correction')),
 delta int not null check(delta<>0 and (delta>0 or kind='correction')),
 label text,
 created_at timestamptz not null default now(),
 unique(user_id,key)
);
create index traveler_xp_expedition on public.traveler_xp(expedition_id);
-- The last ledger row whose celebration this person has seen, on any device.
create table public.traveler_seen(user_id uuid primary key references auth.users on delete cascade, entry bigint not null);

create table public.stamps(
 user_id uuid not null references auth.users on delete cascade,
 -- 'city:1853909' or 'country:JP'
 place text not null check(place ~ '^(city:[0-9]+|country:[A-Z]{2})$'),
 expedition_id uuid references public.expeditions on delete set null,
 verified boolean not null, visits int not null default 1,
 created_at timestamptz not null default now(),
 primary key(user_id,place)
);

do $$ declare tab text; begin
 foreach tab in array array['traveler_balance','countries','cities','traveler_homes','expeditions','expedition_templates','hidden_quests','city_themes','trip_quests',
  'expedition_quests','expedition_activities','traveler_xp','traveler_seen','stamps'] loop
  execute format('alter table public.%I enable row level security',tab);
  execute format('revoke all on public.%I from public, anon, authenticated',tab);
 end loop;
end $$;

-- ------------------------------------------------------------------------------------------ the quests of a trip
-- The same seed gives the same quests, so the preview while making a trip shows what it will get.
create function public.pick_templates(p_slot text, seed text, days int, relation text, recent text[], skip text[], n int,
 p_country text, p_city text) returns text[] language sql stable security definer set search_path='' as $$
 select coalesce(array_agg(id order by seen,general,rank),'{}') from (
  select id,id=any(recent) seen,t.city is null general,md5(seed||id) rank from public.expedition_templates t
  where t.slot=p_slot and days>=t.min_days and (t.relations='{}' or relation=any(t.relations)) and t.id<>all(skip)
   and (t.city is null or (t.country=trim(p_country) and t.city=trim(p_city)))
  order by 2,3,4 limit n) x
$$;
create function public.recent_templates(person uuid) returns text[] language sql stable security definer set search_path='' as $$
 select coalesce(array_agg(q.template),'{}') from public.expedition_quests q
 where q.expedition_id in (select id from public.expeditions where user_id=person and started_at is not null order by created_at desc limit 2)
$$;
create function public.quest_seed(owner uuid, city text, starts date) returns text language sql immutable set search_path='' as $$
 select owner::text||trim(city)||to_char(starts,'YYYYMMDD')
$$;
-- The trip's own choice for a slot and up to three others for this person.
create function public.quest_options(t public.trips, person uuid, p_slot text, common text, recent text[]) returns text[] language sql stable
security definer set search_path='' as $$
 select array[common]||public.pick_templates(p_slot,person::text||t.city||t.id,t.end_date-t.start_date+1,t.relation,recent,array[common],3,t.country,t.city)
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
 insert into public.trip_quests(trip_id,slot,template)
  select target,s,(public.pick_templates(s,public.quest_seed(t.owner_id,t.city,t.start_date),t.end_date-t.start_date+1,t.relation,
    public.recent_templates(t.owner_id),'{}',1,t.country,t.city))[1]
  from unnest(array['prep','explore','local','memory']) s on conflict do nothing;
 insert into public.expeditions(user_id,trip_id,name,start_date,end_date,policy)
  values(person,target,t.name,t.start_date,t.end_date,(select max(version) from public.traveler_balance))
  on conflict(user_id,trip_id) do nothing returning * into e;
 if e.id is null then select * into e from public.expeditions where trip_id=target and user_id=person; return e; end if;
 insert into public.expedition_quests(expedition_id,slot,template,options)
  select e.id,q.slot,q.template,public.quest_options(t,person,q.slot,q.template,recent) from public.trip_quests q where q.trip_id=target;
 return e;
end $$;
create function public.begin_expedition() returns trigger language plpgsql security definer set search_path='' as $$
begin perform public.expedition_of(new.trip_id,new.user_id); return null; end $$;
create trigger begin_expedition after insert on public.trip_members for each row execute function public.begin_expedition();

-- Another destination. Before anybody began, the trip recommends anew, and only those who chose their own keep it. Afterwards
-- what was recommended stays, and slots not done yet are offered others.
create function public.replan_quests() returns trigger language plpgsql security definer set search_path='' as $$
declare fresh boolean; r record;
begin
 fresh:=not exists(select from public.expeditions e left join public.expedition_quests q on q.expedition_id=e.id
  where e.trip_id=new.id and (e.started_at is not null or q.done_at is not null));
 for r in select q.*,e.user_id,c.template common from public.expedition_quests q join public.expeditions e on e.id=q.expedition_id
   join public.trip_quests c on c.trip_id=e.trip_id and c.slot=q.slot where e.trip_id=new.id and q.done_at is null and e.ended_at is null loop
   if fresh then
     update public.trip_quests set template=(public.pick_templates(r.slot,public.quest_seed(new.owner_id,new.city,new.start_date),
       new.end_date-new.start_date+1,new.relation,'{}','{}',1,new.country,new.city))[1] where trip_id=new.id and slot=r.slot;
   end if;
   update public.expedition_quests q set options=public.quest_options(new,r.user_id,r.slot,c.template,'{}')
      ||case when r.template=any(public.quest_options(new,r.user_id,r.slot,c.template,'{}')) or r.template=r.common then '{}'::text[] else array[r.template] end,
     template=case when r.template=r.common then c.template else r.template end
    from public.trip_quests c where c.trip_id=new.id and c.slot=r.slot and q.expedition_id=r.expedition_id and q.slot=r.slot;
 end loop;
 return null;
end $$;
create trigger replan_quests after update of country,city on public.trips for each row
 when (old.city is distinct from new.city or old.country is distinct from new.country) execute function public.replan_quests();

-- ------------------------------------------------------------------------------------------ what it is worth
create function public.pay(person uuid, p_key text, expedition uuid, p_kind text, amount int, p_label text) returns int
language plpgsql security definer set search_path='' as $$
declare got bigint;
begin
 if coalesce(amount,0)<=0 then return 0; end if;
 insert into public.traveler_xp(user_id,key,expedition_id,kind,delta,label) values(person,p_key,expedition,p_kind,amount,p_label)
  on conflict(user_id,key) do nothing returning id into got;
 return case when got is null then 0 else amount end;
end $$;

-- How far from home: the farthest place with an activity. Without a GPS arrival there it earns up to the unverified limit.
create function public.expedition_reach(e public.expeditions) returns table(km double precision, city int, sure boolean, xp int)
language sql stable security definer set search_path='' as $$
 with b as (select public.balance(e.policy) r),
 spots as (select public.km_between(h.lat,h.lng,a.lat,a.lng) d,a.city,bool_or(a.verified) ok
  from public.expedition_activities a join public.cities h on h.id=e.home_city where a.expedition_id=e.id and a.lat is not null group by 1,2)
 select d,spots.city,ok,case when ok then public.distance_xp(d,b.r) else least(public.distance_xp(d,b.r),(b.r->>'unverified')::int) end x
 from spots,b order by x desc,d desc limit 1
$$;

-- Why this expedition earns nothing now, or null. Looks at what the same person's other expeditions already earned.
-- Trips with a GPS arrival and a known home are never counted against a monthly limit, except those next door.
create function public.expedition_block(e public.expeditions) returns text language sql stable security definer set search_path='' as $$
 with b as (select public.balance(e.policy) r),
 o as (select x.*,x.km is not null and exists(select from public.expedition_activities a where a.expedition_id=x.id and a.verified) sure
  from public.expeditions x where x.user_id=e.user_id and x.id<>e.id
   and exists(select from public.traveler_xp l where l.expedition_id=x.id and l.delta>0)),
 near as (select * from o where o.start_date>e.start_date-30 and o.start_date<e.start_date+30)
 select case
  when (select status from public.trips where id=e.trip_id)='CANCELLED' then 'cancelled'
  -- Two trips may share a travelling day, not more.
  when exists(select from o where (o.start_date<e.end_date and e.start_date<o.end_date) or o.start_date=e.start_date
    or (e.start_date=e.end_date and e.start_date between o.start_date and o.end_date)
    or (o.start_date=o.end_date and o.start_date between e.start_date and e.end_date)) then 'overlap'
  when e.km<(select (r->>'near_km')::int from b)
    and (select count(*) from near where km<(select (r->>'near_km')::int from b))>=(select (r->>'near_month')::int from b) then 'near'
  when (e.km is null or not exists(select from public.expedition_activities a where a.expedition_id=e.id and a.verified))
    and (select count(*) from near where not sure)>=(select (r->>'month')::int from b) then 'month'
 end
$$;

-- Which hidden quest the activities amount to, or null. Every one asks for more than the four quests do.
create function public.hidden_find(e public.expeditions) returns text language sql stable security definer set search_path='' as $$
 with a as (select * from public.expedition_activities where expedition_id=e.id),
 n as (select count(distinct category) filter(where category in ('food','cafe','sight','shop')) faces,
   count(distinct saved_id) filter(where category='sight') sights,
   count(distinct saved_id) filter(where category in ('food','cafe')) taste,count(distinct category) filter(where category in ('food','cafe')) tables,
   count(distinct (created_at at time zone coalesce((select timezone from public.trips where id=e.trip_id),'UTC'))::date) days from a)
 select h.id from public.hidden_quests h,n where (h.id='faces' and faces>=3) or (h.id='sights' and sights>=3) or (h.id='taste' and taste>=3 and tables=2)
  or (h.id='days' and days>=3) order by md5(e.id||h.id) limit 1
$$;

-- Finished quests are paid from the first activity on. Preparing waits for that activity too.
create function public.pay_quests(e public.expeditions) returns int language plpgsql security definer set search_path='' as $$
declare q record; got int:=0;
begin
 if e.ended_at is not null or not exists(select from public.expedition_activities where expedition_id=e.id)
   or public.expedition_block(e) is not null then return 0; end if;
 for q in select x.slot,m.name from public.expedition_quests x join public.expedition_templates m on m.id=x.template
   where x.expedition_id=e.id and x.done_at is not null order by x.slot='prep',x.done_at loop
   got:=got+public.pay(e.user_id,'quest:'||e.id||':'||q.slot,e.id,'quest',(public.balance(e.policy)->'quests'->>q.slot)::int,q.name);
 end loop;
 return got;
end $$;

-- Everything this expedition comes to if it ended now. The preview and the payment both read this, so they cannot differ.
create function public.settlement(e public.expeditions) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare b jsonb:=public.balance(e.policy); lines jsonb:='[]'; reach record; spot record; acts int; visits int; why text:=public.expedition_block(e);
 home_country text; n int; paid int; total int; near_before boolean; cities_ int:=0; countries_ int:=0; worth int;
begin
 select count(*),count(*) filter(where saved_id is not null) into acts,visits from public.expedition_activities where expedition_id=e.id;
 select coalesce(sum(delta),0) into paid from public.traveler_xp where expedition_id=e.id;
 select coalesce(jsonb_agg(jsonb_build_object('kind','quest','key','quest:'||e.id||':'||q.slot,'label',m.name,'amount',(b->'quests'->>q.slot)::int)
   order by array_position(array['prep','explore','local','memory'],q.slot)),'[]'),count(*) into lines,n
  from public.expedition_quests q join public.expedition_templates m on m.id=q.template where q.expedition_id=e.id and q.done_at is not null;
 if n=4 then lines:=lines||jsonb_build_object('kind','all','key','all:'||e.id,'label','퀘스트 모두 완료','amount',(b->>'all')::int); end if;
 select * into reach from public.expedition_reach(e);
 -- The same journey cut in two: the second part, straight after and in the same city, gets no distance again.
 near_before:=exists(select from public.expeditions x where x.user_id=e.user_id and x.id<>e.id and x.settled_at is not null
   and x.far_city=reach.city and x.start_date<=e.end_date+(b->>'join_days')::int and x.end_date>=e.start_date-(b->>'join_days')::int);
 if coalesce(reach.xp,0)>0 and not near_before then
   lines:=lines||jsonb_build_object('kind','distance','key','distance:'||e.id,'label','원정 거리','amount',reach.xp); end if;
 select country into home_country from public.cities where id=e.home_city;
 for spot in select z.city,c.country,coalesce(c.ko,c.name) label,n_.ko country_name,min(z.at) at
   from (select a.city,a.id at from public.expedition_activities a where a.expedition_id=e.id and a.city is not null) z
   join public.cities c on c.id=z.city join public.countries n_ on n_.code=c.country group by 1,2,3,4 order by 5,1 loop
   if spot.city is distinct from e.home_city and cities_<(b->>'cities')::int
     and not exists(select from public.stamps where user_id=e.user_id and place='city:'||spot.city) then
     cities_:=cities_+1;
     lines:=lines||jsonb_build_object('kind','city','key','city:'||spot.city,'label',spot.label,'amount',(b->>'city')::int); end if;
   if spot.country is distinct from home_country and countries_<(b->>'countries')::int
     and not exists(select from public.stamps where user_id=e.user_id and place='country:'||spot.country) then
     countries_:=countries_+1;
     lines:=lines||jsonb_build_object('kind','country','key','country:'||spot.country,'label',spot.country_name,'amount',(b->>'country')::int); end if;
 end loop;
 if e.hidden is not null then lines:=lines||jsonb_build_object('kind','hidden','key','hidden:'||e.id,
   'label',(select name from public.hidden_quests where id=e.hidden),'amount',(b->>'hidden')::int); end if;
 select coalesce(sum((l->>'amount')::int),0) into total from jsonb_array_elements(lines) l;
 if why is not null then total:=paid; end if;
 total:=least(greatest(total,paid),(b->>'cap')::int);
 return jsonb_build_object('lines',lines,'total',total,'paid',paid,'due',greatest(0,total-paid),'km',round(reach.km),'verified',coalesce(reach.sure,false),
  'activities',acts,'activities_needed',(b->>'activities')::int,'visits',visits,'ready',acts>=(b->>'activities')::int and visits>0,'block',why);
end $$;

-- ------------------------------------------------------------------------------------------ what was done
-- Writes an activity down, gives it to the first open slot it fits, and pays what is due. Nothing outside the trip counts:
-- not before it, not later than a week after it, not once the person has ended their expedition.
create function public.log_activity(person uuid, target uuid, p_kind text, p_source text, place uuid, p_topic text, sure boolean, slots text[])
returns void language plpgsql security definer set search_path='' as $$
declare e public.expeditions; t public.trips; s public.saved_places; a public.expedition_activities; q record; wanted text; reach record;
begin
 if not exists(select from public.trip_members where trip_id=target and user_id=person) then return; end if;
 if place is not null then
   select * into s from public.saved_places where trip_id=target and id=place;
   if s.category in ('stay','transport') then return; end if;
 end if;
 perform pg_advisory_xact_lock(hashtextextended('traveler:'||person,0));
 e:=public.expedition_of(target,person);
 select * into t from public.trips where id=target;
 if e.ended_at is not null or public.trip_phase(t) not in ('ACTIVE','COMPLETED')
   or now()>=public.trip_closed_at(t)+make_interval(days=>(public.balance(e.policy)->>'late_days')::int) then return; end if;
 insert into public.expedition_activities(expedition_id,trip_id,source,kind,saved_id,lat,lng,city,category,topic,verified)
  values(e.id,target,p_source,p_kind,place,s.lat,s.lng,case when s.lat is not null then public.city_at(s.lat,s.lng) end,s.category,p_topic,sure)
  on conflict(expedition_id,source) do update set verified=public.expedition_activities.verified or excluded.verified,topic=excluded.topic returning * into a;
 -- The first activity begins the expedition if nobody pressed the button, and settles where it began.
 update public.expeditions set started_at=coalesce(started_at,now()),name=t.name,start_date=t.start_date,end_date=t.end_date,
   home_city=case when started_at is null then (select city_id from public.traveler_homes where user_id=person) else home_city end,
   home_fixed_at=coalesce(home_fixed_at,now()) where id=e.id returning * into e;
 if a.slot is null then
   foreach wanted in array slots loop
     select x.slot,m.* into q from public.expedition_quests x join public.expedition_templates m on m.id=x.template
      where x.expedition_id=e.id and x.slot=wanted and x.done_at is null for update of x;
     continue when not found;
     continue when wanted='explore' and (place is null or q.categories<>'{}' and not coalesce(s.category=any(q.categories),false));
     continue when wanted='local' and not (coalesce(p_topic=any(q.kinds),false) or coalesce(s.category=any(q.categories),false));
     update public.expedition_quests set done_at=now() where expedition_id=e.id and slot=wanted;
     update public.expedition_activities set slot=wanted where id=a.id;
     exit;
   end loop;
 end if;
 select * into reach from public.expedition_reach(e);
 update public.expeditions set km=reach.km,far_city=reach.city,far_verified=coalesce(reach.sure,false),
   hidden=coalesce(hidden,public.hidden_find(e)) where id=e.id returning * into e;
 perform public.pay_quests(e);
end $$;

create function public.squeezed(txt text) returns int language sql immutable set search_path='' as $$
 select length(regexp_replace(coalesce(txt,''),'\s','','g'))
$$;
create function public.log_record(x public.experiences) returns void language plpgsql security definer set search_path='' as $$
declare been boolean;
begin
 if public.squeezed(concat(x.title,x.body,x.activity))<5 then return; end if;
 been:=x.saved_id is not null and exists(select from public.checkins c where c.trip_id=x.trip_id and c.saved_id=x.saved_id and c.user_id=x.user_id
   and not c.simulated and c.created_at<>x.created_at);
 -- A record that is itself the visit explores first. Where I already arrived, it tells what I did there.
 perform public.log_activity(x.user_id,x.trip_id,case when x.saved_id is null and public.squeezed(x.body)>=30 then 'diary' else 'record' end,
  'record:'||coalesce(x.saved_id,x.id),x.saved_id,x.kind,false,
  case when x.saved_id is null then array['local'] when been then array['local','explore'] else array['explore','local'] end
   ||case when public.squeezed(x.body)>=30 then array['memory'] else '{}'::text[] end);
end $$;

-- Runs at commit, when everything one action saved is there: a record at a new place also saves an arrival, and both are
-- one activity. What someone wrote is never lost because of the game: a failure here is logged and the record stays.
create function public.log_from_row() returns trigger language plpgsql security definer set search_path='' as $$
declare x public.experiences;
begin
 begin
   if tg_table_name='checkins' then
     if not new.simulated and not exists(select from public.experiences r where r.trip_id=new.trip_id and r.saved_id=new.saved_id
       and r.user_id=new.user_id and r.created_at=new.created_at and public.squeezed(concat(r.title,r.body,r.activity))>=5) then
       perform public.log_activity(new.user_id,new.trip_id,'visit','visit:'||new.saved_id,new.saved_id,null,not new.manual,array['explore']); end if;
   elsif tg_table_name='experiences' then
     select * into x from public.experiences where id=new.id;
     if found then perform public.log_record(x); end if;
   elsif tg_table_name='travel_notes' then
     if public.squeezed(new.body)>=30 then
       perform public.log_activity(new.user_id,new.trip_id,'diary','note:'||new.id,null,null,false,array['memory']); end if;
   else
     perform public.log_activity(new.user_id,new.trip_id,'diary','photo:'||new.id,null,null,false,array['memory']);
   end if;
 exception when others then raise warning 'expedition: % %',sqlstate,sqlerrm; end;
 return null;
end $$;
create constraint trigger log_visit after insert or update of manual,simulated on public.checkins deferrable initially deferred
 for each row execute function public.log_from_row();
create constraint trigger log_record after insert or update of title,body,activity,kind on public.experiences deferrable initially deferred
 for each row execute function public.log_from_row();
create constraint trigger log_note after insert on public.travel_notes deferrable initially deferred for each row execute function public.log_from_row();
create constraint trigger log_photo after insert on public.travel_photos deferrable initially deferred for each row execute function public.log_from_row();

-- ------------------------------------------------------------------------------------------ for the app
create function public.expedition_view(e public.expeditions) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare t public.trips; b jsonb:=public.balance(e.policy); s jsonb:=public.settlement(e); goal public.cities; home public.cities; ahead double precision;
 total bigint; phase text; quests jsonb; home_now int;
begin
 select * into t from public.trips where id=e.trip_id;
 phase:=public.trip_phase(t);
 select city_id into home_now from public.traveler_homes where user_id=e.user_id;
 select * into home from public.cities where id=case when e.started_at is null or e.home_fixed_at is null then home_now else e.home_city end;
 select * into goal from public.cities where id=public.city_named(t.country,t.city);
 ahead:=case when home.id is not null and goal.id is not null then public.km_between(home.lat,home.lng,goal.lat,goal.lng) end;
 select coalesce(sum(delta),0) into total from public.traveler_xp where user_id=e.user_id;
 select jsonb_agg(jsonb_build_object('slot',q.slot,'template',q.template,'name',m.name,'description',m.description,'xp',(b->'quests'->>q.slot)::int,
   'done',q.done_at is not null,
   'reward',case when q.done_at is null then 'none' when l.id is not null then 'paid' when s->>'block' is null and e.ended_at is null then 'pending' else 'none' end,
   'verified',coalesce(a.verified,false),
   'ready',case m.need when 'item' then exists(select from public.itinerary_items where trip_id=t.id)
     when 'own' then exists(select from public.saved_places where trip_id=t.id and created_by=e.user_id and category<>'stay')
     when 'place' then exists(select from public.saved_places where trip_id=t.id and category<>'stay') end,
   'options',case when q.done_at is null and e.ended_at is null and phase in ('PLANNING','ACTIVE') then
     (select jsonb_agg(jsonb_build_object('id',o.id,'name',o.name,'description',o.description,'common',o.id=c.template) order by z.n)
      from unnest(q.options) with ordinality z(id,n) join public.expedition_templates o on o.id=z.id where o.id<>q.template) else '[]' end)
   order by array_position(array['prep','explore','local','memory'],q.slot)) into quests
  from public.expedition_quests q join public.expedition_templates m on m.id=q.template
  left join public.trip_quests c on c.trip_id=e.trip_id and c.slot=q.slot
  left join public.expedition_activities a on a.expedition_id=e.id and a.slot=q.slot
  left join public.traveler_xp l on l.user_id=e.user_id and l.key='quest:'||e.id||':'||q.slot where q.expedition_id=e.id;
 return jsonb_build_object('id',e.id,'phase',phase,'quests',quests,'name',t.name,'country',t.country,'city',t.city,
  'theme',(select title from public.city_themes where country=trim(t.country) and city=trim(t.city)),'mate',t.owner_id<>e.user_id,'met',e.met_at is not null,
  'home_name',coalesce(home.ko,home.name),
  'hidden',(select jsonb_build_object('name',h.name,'description',h.description,'xp',(b->>'hidden')::int,'told',e.hidden_told_at is not null) from public.hidden_quests h where h.id=e.hidden),
  'state',case when e.settled_at is not null then 'settled' when e.ended_at is not null then 'ended' when e.started_at is not null then 'started'
    when phase='ACTIVE' then 'startable' else 'waiting' end,
  'open',e.ended_at is null and phase<>'CANCELLED' and now()<public.trip_closed_at(t)+make_interval(days=>(b->>'late_days')::int),
  -- none: can still be set for this expedition; fixed: counted; missed: too late for this one.
  'home',case when home.id is not null then 'set' when e.home_fixed_at is not null then 'missed' else 'none' end,
  'ahead_km',round(ahead),'ahead_xp',coalesce(public.distance_xp(ahead,b),0),'all_bonus',(b->>'all')::int,
  'settlement',s,'earned',(s->>'paid')::int,
  'rows',coalesce((select jsonb_agg(jsonb_build_object('kind',kind,'delta',delta,'label',label) order by id) from public.traveler_xp where expedition_id=e.id),'[]'),
  'stamps',coalesce((select jsonb_agg(public.stamp_card(place)||jsonb_build_object('verified',verified) order by created_at,place)
    from public.stamps where expedition_id=e.id),'[]'),
  'xp',total,'level',public.traveler_level(total));
end $$;
create function public.stamp_card(p_place text) returns jsonb language sql stable security definer set search_path='' as $$
 select case when p_place like 'city:%' then public.city_card(substr(p_place,6)::int)||'{"kind":"city"}'
  else (select jsonb_build_object('kind','country','code',code,'name',ko,'country',ko) from public.countries where code=substr(p_place,9)) end
$$;

create function public.my_expedition(target uuid) returns jsonb language plpgsql security definer set search_path='' as $$
begin return public.expedition_view(public.expedition_of(target,auth.uid())); end $$;

-- Mine, locked against everything else that changes what I earn.
create function public.own_expedition(target uuid) returns public.expeditions language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise insufficient_privilege; end if;
 perform pg_advisory_xact_lock(hashtextextended('traveler:'||auth.uid(),0));
 return public.expedition_of(target,auth.uid());
end $$;

create function public.expedition_start(target uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare e public.expeditions:=public.own_expedition(target); home int;
begin
 if e.started_at is null then
   if (select public.trip_phase(t) from public.trips t where t.id=target)<>'ACTIVE' then raise sqlstate 'PT409' using message='not under way'; end if;
   select city_id into home from public.traveler_homes where user_id=e.user_id;
   update public.expeditions set started_at=now(),home_city=home,home_fixed_at=case when home is not null then now() end where id=e.id returning * into e;
 end if;
 return public.expedition_view(e);
end $$;

-- I have been shown it: the expedition itself, or with p_hidden the hidden quest it came upon.
create function public.expedition_meet(target uuid, p_hidden boolean default false) returns void language plpgsql security definer set search_path='' as $$
declare e public.expeditions:=public.own_expedition(target);
begin
 update public.expeditions set met_at=coalesce(met_at,now()),hidden_told_at=case when p_hidden and hidden is not null then coalesce(hidden_told_at,now()) else hidden_told_at end where id=e.id;
end $$;

-- I have looked over the plan myself. What the others arranged does not do it for me.
create function public.expedition_plan(target uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare e public.expeditions:=public.own_expedition(target); q jsonb;
begin
 q:=public.expedition_view(e)#>'{quests,0}';
 if (q->>'done')::boolean then return public.expedition_view(e); end if;
 if e.ended_at is not null or not (q->>'ready')::boolean
   or (select public.trip_phase(t) from public.trips t where t.id=target) not in ('PLANNING','ACTIVE') then raise sqlstate 'PT409' using message='plan'; end if;
 update public.expedition_quests set done_at=now() where expedition_id=e.id and slot='prep';
 perform public.pay_quests(e);
 return public.expedition_view(e);
end $$;

-- Another quest of the same kind, worth the same, for me alone. Not once it is done.
create function public.expedition_swap(target uuid, p_slot text, p_template text) returns jsonb language plpgsql security definer set search_path='' as $$
declare e public.expeditions:=public.own_expedition(target); q public.expedition_quests;
begin
 select * into q from public.expedition_quests where expedition_id=e.id and slot=p_slot for update;
 if q.done_at is not null or e.ended_at is not null
   or (select public.trip_phase(t) from public.trips t where t.id=target) not in ('PLANNING','ACTIVE') then raise sqlstate 'PT409' using message='swap'; end if;
 if not found or p_template<>all(q.options) then raise sqlstate 'PT422' using message='quest'; end if;
 update public.expedition_quests set template=p_template where expedition_id=e.id and slot=p_slot;
 return public.expedition_view(e);
end $$;

-- I end my own expedition, whoever closes the trip. With enough recorded everything left is paid, once; otherwise only with
-- p_anyway, and then nothing is added. Safe to repeat.
create function public.expedition_finish(target uuid, p_anyway boolean default false) returns jsonb language plpgsql security definer set search_path='' as $$
declare e public.expeditions:=public.own_expedition(target); s jsonb; l jsonb; reach record; spot record; room int; got int:=0;
begin
 if e.ended_at is not null then return public.expedition_view(e)||'{"gained":0}'; end if;
 if (select public.trip_phase(t) from public.trips t where t.id=target) not in ('ACTIVE','COMPLETED') then raise sqlstate 'PT409' using message='not under way'; end if;
 s:=public.settlement(e);
 if not (s->>'ready')::boolean then
   if not p_anyway then raise sqlstate 'PT409' using message='activities'; end if;
   update public.expeditions set ended_at=now(),started_at=coalesce(started_at,now()),home_fixed_at=coalesce(home_fixed_at,now()) where id=e.id returning * into e;
   return public.expedition_view(e)||'{"gained":0}';
 end if;
 if s->>'block' is null then
   room:=(public.balance(e.policy)->>'cap')::int-(s->>'paid')::int;
   for l in select * from jsonb_array_elements(s->'lines') loop
     got:=got+public.pay(e.user_id,l->>'key',e.id,l->>'kind',least((l->>'amount')::int,room-got),l->>'label');
   end loop;
 end if;
 for spot in select z.place,bool_or(z.ok) ok from (
    select 'city:'||c.id place,a.verified ok from public.expedition_activities a join public.cities c on c.id=a.city
     where a.expedition_id=e.id and a.lat is not null and c.id is distinct from e.home_city
    union all select 'country:'||c.country,a.verified from public.expedition_activities a join public.cities c on c.id=a.city
     where a.expedition_id=e.id and a.lat is not null) z group by 1 loop
   insert into public.stamps(user_id,place,expedition_id,verified) values(e.user_id,spot.place,e.id,spot.ok)
    on conflict(user_id,place) do update set visits=public.stamps.visits+1,verified=public.stamps.verified or excluded.verified;
 end loop;
 update public.expeditions set ended_at=now(),settled_at=now() where id=e.id returning * into e;
 return public.expedition_view(e)||jsonb_build_object('gained',got);
end $$;

-- What a trip there would be worth to me, before it is made.
create function public.expedition_preview(p_country text, p_city text, p_start date, p_end date, p_relation text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me uuid:=auth.uid(); b jsonb:=public.balance(); home public.cities; goal public.cities; far double precision; bonus int; quests jsonb; first_city boolean; first_country boolean;
begin
 if me is null then raise insufficient_privilege; end if;
 if p_end<p_start then raise sqlstate 'PT422' using message='dates'; end if;
 select c.* into home from public.traveler_homes h join public.cities c on c.id=h.city_id where h.user_id=me;
 select * into goal from public.cities where id=public.city_named(p_country,p_city);
 far:=case when home.id is not null and goal.id is not null then public.km_between(home.lat,home.lng,goal.lat,goal.lng) end;
 bonus:=coalesce(public.distance_xp(far,b),0);
 select jsonb_agg(jsonb_build_object('slot',s,'name',m.name,'description',m.description,'xp',(b->'quests'->>s)::int) order by n) into quests
  from unnest(array['prep','explore','local','memory']) with ordinality x(s,n)
  join public.expedition_templates m on m.id=(public.pick_templates(s,public.quest_seed(me,p_city,p_start),p_end-p_start+1,p_relation,public.recent_templates(me),'{}',1,p_country,p_city))[1];
 first_city:=goal.id is not null and goal.id is distinct from home.id and not exists(select from public.stamps where user_id=me and place='city:'||goal.id);
 first_country:=goal.id is not null and goal.country is distinct from home.country and not exists(select from public.stamps where user_id=me and place='country:'||goal.country);
 return jsonb_build_object('theme',(select title from public.city_themes where country=trim(p_country) and city=trim(p_city)),
  'home',home.id is not null,'known',goal.id is not null,'km',round(far),'distance_xp',bonus,'quests',quests,
  'quest_xp',(select sum(v::int) from jsonb_each_text(b->'quests') w(k,v)),'all_bonus',(b->>'all')::int,
  'first_city',first_city,'first_country',first_country,'first_xp',case when first_city then (b->>'city')::int else 0 end+case when first_country then (b->>'country')::int else 0 end,
  'max_xp',(select sum(v::int) from jsonb_each_text(b->'quests') w(k,v))+(b->>'all')::int+bonus
    +case when first_city then (b->>'city')::int else 0 end+case when first_country then (b->>'country')::int else 0 end);
end $$;

create function public.traveler() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me uuid:=auth.uid(); b jsonb:=public.balance(); total bigint; old bigint; seen bigint; lv int; h public.traveler_homes; rank_ jsonb; next_rank jsonb;
begin
 if me is null then raise insufficient_privilege; end if;
 select coalesce((select entry from public.traveler_seen where user_id=me),0) into seen;
 select greatest(coalesce(sum(delta),0),0),greatest(coalesce(sum(delta) filter(where id<=seen),0),0) into total,old from public.traveler_xp where user_id=me;
 lv:=public.traveler_level(total);
 select * into h from public.traveler_homes where user_id=me;
 select r into rank_ from jsonb_array_elements(b->'ranks') r where (r->>0)::int<=lv order by (r->>0)::int desc limit 1;
 select r into next_rank from jsonb_array_elements(b->'ranks') r where (r->>0)::int>lv order by (r->>0)::int limit 1;
 return jsonb_build_object('xp',total,'level',lv,'floor',public.level_floor(lv),'next',public.level_floor(lv+1),
  'rank',rank_->>1,'rank_level',(rank_->>0)::int,'next_rank',next_rank->>1,'next_rank_level',(next_rank->>0)::int,
  'home',case when h.user_id is not null then public.city_card(h.city_id)||jsonb_build_object('change_after',
    h.changed_at+make_interval(days=>(b->>'home_days')::int)) end,
  'expeditions',(select count(*) from public.expeditions where user_id=me and settled_at is not null),
  -- One way, straight line, home to the farthest place of each expedition.
  'km',(select coalesce(sum(round(km)),0) from public.expeditions where user_id=me and settled_at is not null),
  'quests',(select count(*) from public.traveler_xp where user_id=me and kind='quest'),
  'cities',(select count(*) from public.stamps where user_id=me and place like 'city:%'),
  'countries',(select count(*) from public.stamps where user_id=me and place like 'country:%'),
  -- Earned but not celebrated yet, on any device.
  'news',case when exists(select from public.traveler_xp where user_id=me and id>seen) then jsonb_build_object(
    'entry',(select max(id) from public.traveler_xp where user_id=me),'xp',total-old,'level_before',public.traveler_level(old),
    'rows',(select jsonb_agg(jsonb_build_object('kind',kind,'delta',delta,'label',label) order by id) from public.traveler_xp where user_id=me and id>seen)) end,
  'recent',coalesce((select jsonb_agg(x) from (select l.kind,l.delta,l.label,l.created_at at,e.name expedition from public.traveler_xp l
    left join public.expeditions e on e.id=l.expedition_id where l.user_id=me order by l.id desc limit 12) x),'[]'));
end $$;
create function public.traveler_saw(p_entry bigint) returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); top bigint;
begin
 if me is null then raise insufficient_privilege; end if;
 select least(p_entry,max(id)) into top from public.traveler_xp where user_id=me;
 if top is null then return; end if;
 insert into public.traveler_seen(user_id,entry) values(me,top) on conflict(user_id) do update set entry=greatest(public.traveler_seen.entry,excluded.entry);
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
   -- Begun without one and nothing done yet: it still counts.
   update public.expeditions set home_city=p_city,home_fixed_at=now() where user_id=me and started_at is not null and home_fixed_at is null and ended_at is null;
 elsif h.changed_at+make_interval(days=>(public.balance()->>'home_days')::int)>now() then raise sqlstate 'PT409' using message='home';
 else update public.traveler_homes set city_id=p_city,changed_at=now() where user_id=me; end if;
 return public.traveler();
end $$;

do $$ declare f record; begin
 for f in select p.oid::regprocedure sig,p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in
  ('balance','traveler_level','level_floor','distance_xp','km_between','city_at','city_card','city_named','find_cities','pick_templates','recent_templates',
   'quest_seed','quest_options','expedition_of','begin_expedition','replan_quests','pay','expedition_reach','expedition_block','hidden_find','pay_quests','settlement',
   'log_activity','squeezed','log_record','log_from_row','expedition_view','stamp_card','my_expedition','own_expedition','expedition_meet','expedition_start','expedition_plan',
   'expedition_swap','expedition_finish','expedition_preview','traveler','traveler_saw','set_home') loop
  execute format('revoke all on function %s from public,anon,authenticated',f.sig);
  if f.proname in ('find_cities','my_expedition','expedition_meet','expedition_start','expedition_plan','expedition_swap','expedition_finish','expedition_preview','traveler',
    'traveler_saw','set_home') then execute format('grant execute on function %s to authenticated',f.sig); end if;
 end loop;
end $$;
commit;
