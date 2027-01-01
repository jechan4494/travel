-- What a traveller collects: titles, emblems and looks for the traveller card, the passport and the exploration map.
-- A thing is mine through my level, or through what my settled expeditions add up to. The app sends only which one it wants
-- to wear. Nothing here gives XP, and nobody else is shown any of it.
begin;
create table public.collectibles(
 id text primary key check(id ~ '^[a-z][a-z0-9-]{1,39}$'),
 slot text not null check(slot in ('title','background','icon','frame','passport','map','stamp','emblem','effect')),
 name text not null, hint text not null,
 -- From this level on, or once this count reaches the goal.
 level int check(level>=1), metric text, goal int check(goal>=1), sort int not null,
 check((level is null)<>(metric is null)), check((metric is null)=(goal is null))
);
insert into public.collectibles(id,slot,name,hint,level,metric,goal,sort) values
 ('title-food','title','미식 탐험가','음식점에 가거나 음식 기록 남기기',null,'food',10,1),
 ('title-cafe','title','카페 방랑자','서로 다른 카페에 발자국 남기기',null,'cafe',10,2),
 ('title-alley','title','골목 탐험가','서로 다른 장소에 발자국 남기기',null,'places',30,3),
 ('title-nature','title','자연 모험가','이름에 공원, 해변, 호수, 숲, 정원 등이 들어간 장소에 발자국 남기기',null,'nature',5,4),
 ('title-history','title','역사 여행자','서로 다른 명소에 발자국 남기기',null,'sights',15,5),
 ('title-memory','title','추억 수집가','일기나 사진을 남긴 날',null,'diary',10,6),
 ('title-solo','title','나홀로 여행자','혼자 떠난 원정 마치기',null,'solo',3,7),
 ('feat-first','emblem','첫 발걸음','첫 원정 마치기',null,'expeditions',1,11),
 ('feat-ten','emblem','열 번의 모험','원정 10번 마치기',null,'expeditions',10,12),
 ('feat-countries','emblem','다섯 나라','나라 5곳의 스탬프 모으기',null,'countries',5,13),
 ('feat-cities','emblem','열 도시','도시 10곳의 스탬프 모으기',null,'cities',10,14),
 ('feat-quests','emblem','백 개의 퀘스트','원정 퀘스트 100개 완료하기',null,'quests',100,15),
 ('feat-far','emblem','만 킬로미터','누적 원정 거리 10,000km',null,'km',10000,16),
 ('bg-dawn','background','새벽 하늘','여행자 카드의 배경',2,null,null,21),
 ('bg-forest','background','깊은 숲','여행자 카드의 배경',12,null,null,22),
 ('bg-world','background','세계 지도','특별한 여행자 카드',30,null,null,23),
 ('bg-aurora','background','오로라','특별한 여행자 카드',35,null,null,24),
 ('bg-legend','background','전설','전설의 여행자 카드',50,null,null,25),
 ('icon-compass','icon','나침반','이름 옆의 여행자 아이콘',3,null,null,31),
 ('icon-moon','icon','초승달','이름 옆의 여행자 아이콘',17,null,null,32),
 ('frame-wander','frame','방랑자의 테두리','캐릭터를 두르는 테두리',5,null,null,41),
 ('frame-leaf','frame','새잎 테두리','캐릭터를 두르는 테두리',7,null,null,42),
 ('pass-explorer','passport','탐험가의 여권','여권 디자인',10,null,null,51),
 ('pass-night','passport','밤하늘 여권','여권 디자인',15,null,null,52),
 ('map-parchment','map','양피지 지도','탐험 지도의 테마',20,null,null,61),
 ('stamp-gold','stamp','금빛 스탬프','여권 스탬프 장식',25,null,null,71),
 ('effect-sparkle','effect','반짝임','여행자 카드의 효과',40,null,null,81),
 ('emblem-honor','emblem','명예 엠블럼','마스터 탐험가의 증표',45,null,null,17);
-- Reached once, kept for good: deleting an old trip takes its places away, not the title.
create table public.traveler_awards(
 user_id uuid not null references auth.users on delete cascade,
 item text not null references public.collectibles,
 seen boolean not null default false, created_at timestamptz not null default now(),
 primary key(user_id,item)
);
-- What is worn in each slot, and the level up to which the new things have been looked at.
create table public.traveler_style(
 user_id uuid not null references auth.users on delete cascade,
 slot text not null, item text not null references public.collectibles, primary key(user_id,slot)
);
create table public.traveler_album(user_id uuid primary key references auth.users on delete cascade, level int not null);
do $$ declare tab text; begin
 foreach tab in array array['collectibles','traveler_awards','traveler_style','traveler_album'] loop
  execute format('alter table public.%I enable row level security',tab);
  execute format('revoke all on public.%I from public, anon, authenticated',tab);
 end loop;
end $$;

-- Everything counted, over settled expeditions only.
create function public.traveler_counts(person uuid) returns jsonb language sql stable security definer set search_path='' as $$
 with e as (select * from public.expeditions where user_id=person and settled_at is not null),
 a as (select x.*,s.name place from public.expedition_activities x join e on e.id=x.expedition_id left join public.saved_places s on s.id=x.saved_id)
 select jsonb_build_object(
  'food',(select count(distinct coalesce(saved_id::text,source)) from a where category='food' or topic='food'),
  'cafe',(select count(distinct saved_id) from a where category='cafe'),
  'places',(select count(distinct saved_id) from a),
  'nature',(select count(distinct saved_id) from a where place ~* '공원|해변|해수욕장|바닷가|호수|폭포|수목원|식물원|정원|오름|숲|계곡|公園|庭園|海岸|ビーチ|湖|滝|\y(park|beach|lake|garden|gardens|falls|forest)\y'),
  'sights',(select count(distinct saved_id) from a where category='sight'),
  'diary',(select count(distinct (created_at at time zone 'Asia/Seoul')::date) from a where kind='diary'),
  'solo',(select count(*) from e where (select count(*) from public.trip_members m where m.trip_id=e.trip_id)=1),
  'expeditions',(select count(*) from e),'km',(select coalesce(sum(round(km)),0) from e),
  'quests',(select count(*) from public.traveler_xp where user_id=person and kind='quest'),
  'cities',(select count(*) from public.stamps where user_id=person and place like 'city:%'),
  'countries',(select count(*) from public.stamps where user_id=person and place like 'country:%'))
$$;
create function public.grant_awards(person uuid) returns void language sql security definer set search_path='' as $$
 insert into public.traveler_awards(user_id,item) select person,c.id from public.collectibles c,(select public.traveler_counts(person) n) x
  where c.metric is not null and (x.n->>c.metric)::int>=c.goal on conflict do nothing
$$;
-- With the settlement that reaches it. A failure here never costs the settlement.
create function public.award_settled() returns trigger language plpgsql security definer set search_path='' as $$
begin
 begin perform public.grant_awards(new.user_id);
 exception when others then raise warning 'awards: % %',sqlstate,sqlerrm; end;
 return null;
end $$;
create trigger award_settled after update of settled_at on public.expeditions for each row
 when (old.settled_at is null and new.settled_at is not null) execute function public.award_settled();

create function public.owned(person uuid, lv int) returns setof public.collectibles language sql stable security definer set search_path='' as $$
 select c.* from public.collectibles c where c.level<=lv or exists(select from public.traveler_awards a where a.user_id=person and a.item=c.id)
$$;
-- What is worn, slot by slot, as far as it is (still) mine.
create function public.worn(person uuid, lv int) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_object_agg(s.slot,jsonb_build_object('id',o.id,'name',o.name)),'{}') from public.traveler_style s join public.owned(person,lv) o on o.id=s.item where s.user_id=person
$$;

-- The traveller of 202701020001, with what they wear, what comes next, and what is new.
alter function public.traveler() rename to traveler_core;
create function public.traveler() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me uuid:=auth.uid(); t jsonb:=public.traveler_core(); lv int:=(t->>'level')::int; upto int;
begin
 select coalesce((select level from public.traveler_album where user_id=me),1) into upto;
 return t||jsonb_build_object('style',public.worn(me,lv),
  'next_unlock',(select jsonb_build_object('level',level,'name',name) from public.collectibles where level>lv order by level,sort limit 1),
  'fresh',coalesce((select jsonb_agg(jsonb_build_object('name',c.name,'slot',c.slot) order by c.sort) from public.collectibles c
    where (c.level>upto and c.level<=lv) or exists(select from public.traveler_awards a where a.user_id=me and a.item=c.id and not a.seen)),'[]'))
  ||case when t->'news'<>'null' then jsonb_build_object('news',(t->'news')||jsonb_build_object('unlocks',coalesce((select jsonb_agg(name order by level,sort)
    from public.collectibles where level>(t#>>'{news,level_before}')::int and level<=lv),'[]'))) else '{}' end;
end $$;

create function public.collection() returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); lv int; upto int; n jsonb;
begin
 if me is null then raise insufficient_privilege; end if;
 perform public.grant_awards(me);
 lv:=(public.traveler_core()->>'level')::int; n:=public.traveler_counts(me);
 select coalesce((select level from public.traveler_album where user_id=me),1) into upto;
 return jsonb_build_object('level',lv,'style',public.worn(me,lv),
  'items',(select jsonb_agg(jsonb_build_object('id',c.id,'slot',c.slot,'name',c.name,'hint',c.hint,'level',c.level,'goal',c.goal,
     'count',case when a.item is not null then c.goal when c.metric is not null then least((n->>c.metric)::int,c.goal) end,
     'owned',a.item is not null or coalesce(c.level<=lv,false),'fresh',coalesce(not a.seen,c.level>upto and c.level<=lv,false)) order by c.sort)
    from public.collectibles c left join public.traveler_awards a on a.item=c.id and a.user_id=me),
  -- visits: how many expeditions. trip: the one that brought it, while it is known.
  'stamps',coalesce((select jsonb_agg(public.stamp_card(s.place)||jsonb_build_object('verified',s.verified,'visits',s.visits,'at',s.created_at,
     'trip',e.name,'lat',c.lat,'lng',c.lng) order by s.created_at,s.place) from public.stamps s left join public.expeditions e on e.id=s.expedition_id
     left join public.cities c on s.place='city:'||c.id where s.user_id=me),'[]'));
end $$;

-- Wear something I have, or nothing in that slot.
create function public.collection_wear(p_slot text, p_item text default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); lv int;
begin
 if me is null then raise insufficient_privilege; end if;
 lv:=(public.traveler_core()->>'level')::int;
 if p_item is null then delete from public.traveler_style where user_id=me and slot=p_slot;
 elsif not exists(select from public.owned(me,lv) o where o.id=p_item and o.slot=p_slot) then raise sqlstate 'PT422' using message='item';
 else insert into public.traveler_style(user_id,slot,item) values(me,p_slot,p_item) on conflict(user_id,slot) do update set item=excluded.item; end if;
 return public.worn(me,lv);
end $$;
-- I have looked at what is new.
create function public.collection_saw() returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); lv int;
begin
 if me is null then raise insufficient_privilege; end if;
 lv:=(public.traveler_core()->>'level')::int;
 update public.traveler_awards set seen=true where user_id=me and not seen;
 insert into public.traveler_album(user_id,level) values(me,lv) on conflict(user_id) do update set level=greatest(public.traveler_album.level,excluded.level);
end $$;

do $$ declare f record; begin
 for f in select p.oid::regprocedure sig,p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in
  ('traveler_counts','grant_awards','award_settled','owned','worn','traveler_core','traveler','collection','collection_wear','collection_saw') loop
  execute format('revoke all on function %s from public,anon,authenticated',f.sig);
  if f.proname in ('traveler','collection','collection_wear','collection_saw') then execute format('grant execute on function %s to authenticated',f.sig); end if;
 end loop;
end $$;
commit;
