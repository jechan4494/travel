begin;
-- Map-first game world.
-- Places may now come from OpenStreetMap vector tiles, OSM search, or a pin the
-- player drops on the map. Existing Google Place ID rows keep working.
alter table public.saved_places alter column place_id drop not null,
 add column name text check(length(trim(name)) between 1 and 80),
 add column category text not null default 'other' check(category in ('food','cafe','sight','shop','other')),
 add column lat double precision check(lat between -90 and 90),
 add column lng double precision check(lng between -180 and 180),
 add column osm_ref text check(length(osm_ref) between 1 and 96),
 add constraint saved_place_source check(place_id is not null or (name is not null and lat is not null)),
 add constraint saved_place_coords check((lat is null)=(lng is null));
create unique index saved_osm_ref on public.saved_places(trip_id,osm_ref) where osm_ref is not null;

-- Each player's character look, chosen per trip.
alter table public.trip_members add column avatar jsonb
 check(avatar is null or (jsonb_typeof(avatar)='object' and pg_column_size(avatar)<=512));

-- What actually happened at a place: meals, activities, purchases or free notes.
create table public.experiences(
 id uuid primary key default gen_random_uuid(),
 trip_id uuid not null references public.trips on delete cascade,
 user_id uuid not null,
 saved_id uuid, quest_id uuid,
 kind text not null check(kind in ('food','sight','shop','other')),
 together boolean not null default false,
 title text check(length(trim(title)) between 1 and 80),
 body text check(length(body)<=2000),
 rating smallint check(rating between 1 and 5),
 amount numeric(15,3) check(amount>=0 and amount<1000000000000),
 currency text check(currency ~ '^[A-Z]{3}$'),
 visited_at timestamptz not null default now(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(trip_id,id),
 check((amount is null)=(currency is null)),
 foreign key(trip_id,saved_id) references public.saved_places(trip_id,id) on delete set null (saved_id),
 foreign key(trip_id,quest_id) references public.quests(trip_id,id) on delete set null (quest_id)
);
create index experiences_trip on public.experiences(trip_id,visited_at desc);
alter table public.travel_photos add column experience_id uuid,
 add foreign key(trip_id,experience_id) references public.experiences(trip_id,id) on delete set null (experience_id);

do $$
declare tab text;
begin
 foreach tab in array array['experiences'] loop
   execute format('alter table public.%I enable row level security',tab);
   execute format('revoke all on public.%I from public, anon, authenticated',tab);
 end loop;
end $$;

alter table public.achievements drop constraint achievements_metric_check,
 add constraint achievements_metric_check check(metric in ('visit','quest','record','together'));
insert into public.achievements(name,metric,threshold) values
 ('첫 기록','record',1),('기록왕','record',15),('함께라서','together',1),('환상의 짝꿍','together',10)
 on conflict(name) do nothing;

-- Live positions are never stored. Members exchange them on a private Realtime
-- broadcast topic named trip:<trip id>, and only while each person opts in.
do $$
begin
 if exists(select from pg_catalog.pg_tables where schemaname='realtime' and tablename='messages') then
   execute $p$create policy trip_live_receive on realtime.messages for select to authenticated using(
     realtime.topic() like 'trip:%' and exists(select from public.trip_members m
       where m.user_id=(select auth.uid()) and m.trip_id::text=split_part(realtime.topic(),':',2)))$p$;
   execute $p$create policy trip_live_send on realtime.messages for insert to authenticated with check(
     realtime.topic() like 'trip:%' and exists(select from public.trip_members m
       where m.user_id=(select auth.uid()) and m.trip_id::text=split_part(realtime.topic(),':',2)))$p$;
 end if;
end $$;

create or replace function public.trip_snapshot(target uuid) returns jsonb language plpgsql stable security definer
set search_path='' as $$
begin
 if not exists(select from public.trip_members where trip_id=target and user_id=auth.uid())
 then raise insufficient_privilege; end if;
 return jsonb_build_object(
 'members',(select jsonb_agg(jsonb_build_object('user_id',user_id,'nickname',nickname,'avatar',avatar) order by created_at,user_id) from public.trip_members where trip_id=target),
 'quests',coalesce((select jsonb_agg(q order by priority desc,created_at) from public.quests q where trip_id=target),'[]'),
 'xp',(select coalesce(sum(delta),0) from public.xp_transactions where trip_id=target),
 'visits',coalesce((select jsonb_agg(v order by created_at desc) from public.checkins v where trip_id=target),'[]'),
 -- Personal badges plus every shared ('together') badge of the trip, so a partner who joins later sees them too.
 'badges',coalesce((select jsonb_agg(b.name order by b.first) from (select a.name,min(u.created_at) first
   from public.user_achievements u join public.achievements a on u.badge=a.id
   where u.trip_id=target and (u.user_id=auth.uid() or a.metric='together') group by a.name) b),'[]'),
 'places',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'label',s.label,'favorite',s.favorite,'google_id',p.google_id,
   'name',s.name,'category',s.category,'lat',s.lat,'lng',s.lng,'osm_ref',s.osm_ref,'created_by',s.created_by) order by s.created_at,s.id)
   from public.saved_places s left join public.places p on p.id=s.place_id where s.trip_id=target),'[]'),
 'experiences',coalesce((select jsonb_agg(e order by visited_at desc,created_at desc) from public.experiences e where trip_id=target),'[]'),
 'items',coalesce((select jsonb_agg(to_jsonb(i)||jsonb_build_object('day',d.day) order by d.day,i.position)
   from public.itinerary_items i join public.itineraries d on d.id=i.itinerary_id where i.trip_id=target),'[]'),
 'expenses',coalesce((select jsonb_agg(e order by created_at desc) from public.expenses e where trip_id=target),'[]'),
 'notes',coalesce((select jsonb_agg(n order by created_at desc) from public.travel_notes n where trip_id=target),'[]'),
 'photos',coalesce((select jsonb_agg(p order by created_at desc) from public.travel_photos p where trip_id=target),'[]'),
 'activity',coalesce((select jsonb_agg(a order by created_at desc) from (select * from public.trip_activity where trip_id=target order by created_at desc limit 100) a),'[]'),
 'radius',coalesce((select radius from public.trip_options where trip_id=target),100),
 'budget',coalesce((select budget from public.trip_options where trip_id=target),0));
end $$;

create or replace function public.trip_action(target uuid, request_id uuid, operation text, payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=auth.uid(); t public.trips; owner boolean; q public.quests; completion uuid;
 item uuid:=(payload->>'id')::uuid; place uuid:=(payload->>'saved_id')::uuid;
 planned date:=(payload->>'day')::date; itinerary uuid; invite text; new_status text;
 result jsonb:='{}'; recipients uuid[]; path_value text; is_cover boolean; created uuid;
begin
 select * into t from public.trips where id=target for update;
 if not found or not exists(select 1 from public.trip_members where trip_id=target and user_id=actor)
 then raise insufficient_privilege; end if;
 owner:=actor=t.owner_id;
 if exists(select from public.trip_activity where id=request_id and user_id=actor and trip_id=target and action=operation)
 then return '{"replayed":true}'::jsonb; end if;
 if planned is not null and planned not between t.start_date and t.end_date then raise sqlstate 'PT422'; end if;
 if operation in ('invite','remove_member','options') and not owner then raise insufficient_privilege; end if;

 case operation
 when 'invite' then
   invite:=substr(replace(gen_random_uuid()::text,'-',''),1,20);
   delete from public.trip_invites where trip_id=target;
   insert into public.trip_invites(trip_id,code_hash) values(target,sha256(convert_to(invite,'UTF8')));
   result:=jsonb_build_object('code',invite);
 when 'remove_member' then
   delete from public.trip_members where trip_id=target and user_id=item and item<>actor;
   if not found then raise sqlstate 'PT409'; end if;
 when 'nickname' then
   update public.trip_members set nickname=trim(payload->>'name') where trip_id=target and user_id=actor;
 when 'avatar' then
   update public.trip_members set avatar=payload->'avatar' where trip_id=target and user_id=actor;
 when 'options' then
   insert into public.trip_options(trip_id,radius,budget)
    values(target,coalesce((payload->>'radius')::int,100),coalesce((payload->>'budget')::bigint,0))
    on conflict(trip_id) do update set radius=coalesce((payload->>'radius')::int,public.trip_options.radius),
      budget=coalesce((payload->>'budget')::bigint,public.trip_options.budget);
 when 'spot' then
   insert into public.saved_places(trip_id,name,category,lat,lng,osm_ref,created_by)
    values(target,trim(payload->>'name'),payload->>'category',(payload->>'lat')::float8,(payload->>'lng')::float8,
     nullif(payload->>'osm_ref',''),actor)
    on conflict(trip_id,osm_ref) where osm_ref is not null do nothing returning id into created;
   if created is null then
     select id into created from public.saved_places where trip_id=target and osm_ref=payload->>'osm_ref';
   end if;
   result:=jsonb_build_object('id',created);
 when 'spot_delete' then
   delete from public.saved_places where trip_id=target and id=item and (owner or created_by=actor);
   if not found then raise insufficient_privilege; end if;
 when 'place' then
   update public.saved_places set label=nullif(trim(payload->>'label'),''),
     favorite=coalesce((payload->>'favorite')::boolean,favorite),
     category=coalesce(payload->>'category',category) where trip_id=target and id=item;
   if not found then raise sqlstate 'PT409'; end if;
 when 'visit' then
   insert into public.checkins(trip_id,saved_id,user_id,manual,memo)
     values(target,place,actor,(payload->>'manual')::boolean,payload->>'memo')
     on conflict do nothing;
   if not found then raise sqlstate 'PT409'; end if;
 when 'record' then
   insert into public.experiences(trip_id,user_id,saved_id,quest_id,kind,together,title,body,rating,amount,currency,visited_at)
    values(target,actor,place,(payload->>'quest_id')::uuid,payload->>'kind',(payload->>'together')::boolean,
     nullif(trim(payload->>'title'),''),nullif(payload->>'body',''),(payload->>'rating')::smallint,
     (payload->>'amount')::numeric,payload->>'currency',coalesce((payload->>'visited_at')::timestamptz,now()))
    returning id into created;
   if place is not null then
     insert into public.checkins(trip_id,saved_id,user_id,manual,memo)
      values(target,place,actor,coalesce((payload->>'manual')::boolean,true),null) on conflict do nothing;
   end if;
   result:=jsonb_build_object('id',created);
 when 'record_edit' then
   update public.experiences set kind=payload->>'kind',together=(payload->>'together')::boolean,
     title=nullif(trim(payload->>'title'),''),body=nullif(payload->>'body',''),rating=(payload->>'rating')::smallint,
     amount=(payload->>'amount')::numeric,currency=payload->>'currency',
     visited_at=coalesce((payload->>'visited_at')::timestamptz,visited_at),updated_at=now()
    where trip_id=target and id=item and (owner or user_id=actor or together);
   if not found then raise insufficient_privilege; end if;
 when 'record_delete' then
   delete from public.experiences where trip_id=target and id=item and (owner or user_id=actor or together);
   if not found then raise insufficient_privilege; end if;
 when 'quest_create' then
   insert into public.quests(trip_id,name,description,kind,priority,due,reward,saved_id)
    values(target,trim(payload->>'name'),payload->>'description',payload->>'kind',(payload->>'priority')::int,
     planned,(payload->>'reward')::int,place) returning id into created;
   result:=jsonb_build_object('id',created);
 when 'quest_edit','quest_delete','quest_status' then
   select * into q from public.quests where trip_id=target and id=item for update;
   if not found or q.revision is distinct from (payload->>'revision')::int then raise sqlstate 'PT409'; end if;
   if operation='quest_status' then
     new_status:=payload->>'status';
     if new_status=q.status then raise sqlstate 'PT409'; end if;
     if new_status='COMPLETED' then
       insert into public.quest_completions(trip_id,quest_id,user_id) values(target,item,actor) returning id into completion;
       insert into public.xp_transactions(trip_id,user_id,completion_id,delta) values(target,actor,completion,q.reward);
       result:=jsonb_build_object('delta',q.reward);
     elsif q.status='COMPLETED' then
       update public.quest_completions set reversed_at=now()
        where trip_id=target and quest_id=item and reversed_at is null returning id into completion;
       insert into public.xp_transactions(trip_id,user_id,completion_id,delta) values(target,actor,completion,-q.reward);
       result:=jsonb_build_object('delta',-q.reward);
     end if;
     update public.quests set status=new_status,revision=revision+1,updated_at=now() where id=item;
   elsif q.status='COMPLETED' then raise sqlstate 'PT409';
   elsif operation='quest_delete' then
     delete from public.quests where id=item;
   else
     update public.quests set name=trim(payload->>'name'),description=payload->>'description',kind=payload->>'kind',
      priority=(payload->>'priority')::int,due=planned,reward=(payload->>'reward')::int,saved_id=place,
      revision=revision+1,updated_at=now() where id=item;
   end if;
 when 'schedule' then
   insert into public.itineraries(trip_id,day) values(target,planned) on conflict do nothing;
   select id into itinerary from public.itineraries where trip_id=target and day=planned;
   insert into public.itinerary_items(trip_id,itinerary_id,saved_id,position,starts,minutes,memo)
     values(target,itinerary,place,(select coalesce(max(position),0)+1 from public.itinerary_items where itinerary_id=itinerary),
     (payload->>'starts')::time,(payload->>'minutes')::int,payload->>'memo');
 when 'reorder' then
   select id into itinerary from public.itineraries where trip_id=target and day=planned;
   if itinerary is null or (select array_agg(id order by position) from public.itinerary_items where itinerary_id=itinerary)
     is distinct from array(select jsonb_array_elements_text(payload->'before')::uuid)
     or (select array_agg(id order by id) from public.itinerary_items where itinerary_id=itinerary)
     is distinct from array(select v::uuid from jsonb_array_elements_text(payload->'ids') v order by v::uuid)
     then raise sqlstate 'PT409'; end if;
   update public.itinerary_items i set position=p.n from
     jsonb_array_elements_text(payload->'ids') with ordinality p(v,n)
     where i.itinerary_id=itinerary and i.id=p.v::uuid;
 when 'item_done' then
   update public.itinerary_items set done=(payload->>'done')::boolean where trip_id=target and id=item;
   if not found then raise sqlstate 'PT409'; end if;
 when 'item_delete' then
   delete from public.itinerary_items where trip_id=target and id=item;
   if not found then raise sqlstate 'PT409'; end if;
 when 'note' then
   insert into public.travel_notes(trip_id,user_id,body) values(target,actor,payload->>'body');
 when 'note_delete' then
   delete from public.travel_notes where trip_id=target and id=item and (owner or user_id=actor);
   if not found then raise insufficient_privilege; end if;
 when 'photo' then
   path_value:=payload->>'path';
   is_cover:=(payload->>'cover')::boolean;
   if is_cover and not owner then raise insufficient_privilege; end if;
   if split_part(path_value,'/',1)<>target::text or split_part(path_value,'/',2)<>actor::text
      or not exists(select from storage.objects where bucket_id='trip-photos' and name=path_value)
      then raise insufficient_privilege; end if;
   if is_cover then update public.travel_photos set cover=false where trip_id=target and cover; end if;
   insert into public.travel_photos(trip_id,user_id,path,saved_id,cover,experience_id)
    values(target,actor,path_value,place,is_cover,(payload->>'experience_id')::uuid);
 when 'expense' then
   select array_agg(user_id order by user_id) into recipients from public.trip_members where trip_id=target;
   insert into public.expenses(trip_id,user_id,category,amount,currency,rate,participants)
     values(target,actor,payload->>'category',(payload->>'amount')::numeric,payload->>'currency',
      (payload->>'rate')::numeric,recipients);
 when 'expense_delete' then
   delete from public.expenses where trip_id=target and id=item and (owner or user_id=actor);
   if not found then raise insufficient_privilege; end if;
 else raise sqlstate 'PT422';
 end case;
 if operation in ('visit','quest_status','record') then
   insert into public.user_achievements(trip_id,user_id,badge)
    select target,actor,a.id from public.achievements a where a.metric<>'together' and a.threshold<=case a.metric
     when 'visit' then (select count(*) from public.checkins where trip_id=target and user_id=actor)
     when 'record' then (select count(*) from public.experiences where trip_id=target and user_id=actor)
     else (select count(*) from public.quest_completions where trip_id=target and user_id=actor and reversed_at is null) end
    on conflict do nothing;
   -- Shared achievements belong to every member of the trip.
   insert into public.user_achievements(trip_id,user_id,badge)
    select target,m.user_id,a.id from public.achievements a cross join public.trip_members m
    where m.trip_id=target and a.metric='together'
      and a.threshold<=(select count(*) from public.experiences where trip_id=target and together)
    on conflict do nothing;
 end if;
 insert into public.trip_activity(id,trip_id,user_id,action) values(request_id,target,actor,operation);
 return result;
end $$;
revoke all on function public.trip_action(uuid,uuid,text,jsonb) from public,anon;
grant execute on function public.trip_action(uuid,uuid,text,jsonb) to authenticated;
revoke all on function public.trip_snapshot(uuid) from public,anon;
grant execute on function public.trip_snapshot(uuid) to authenticated;
commit;
