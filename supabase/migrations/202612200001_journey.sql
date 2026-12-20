begin;
-- Journey layer for the map-first redesign. Extends existing tables only; nothing is dropped or reset.
--  * quests get a type (visit, food, photo, shop, experience, free) and a shared order;
--    "arrived" is not a stored status: it is derived from a check-in at the quest's place.
--  * records gain what we did and whether we want to come back.
--  * trip_action gains quest_reorder; every write stays idempotent on request_id
--    (trip_activity primary key), so retried or offline-queued commands never grant XP twice.
--  * trip_snapshot reports schema 3 so clients can tell this migration is applied.
alter table public.quests
 add column category text not null default 'free'
   check(category in ('visit','food','photo','shop','experience','free')),
 add column position integer check(position>0);
-- Existing quests keep their current order (priority, then creation).
update public.quests q set position=o.n from (
  select id,row_number() over(partition by trip_id order by priority desc,created_at,id) n from public.quests) o
 where q.id=o.id;
create index quests_trip_order on public.quests(trip_id,position);

alter table public.experiences
 add column activity text check(length(trim(activity)) between 1 and 120),
 add column revisit boolean;

create or replace function public.trip_snapshot(target uuid) returns jsonb language plpgsql stable security definer
set search_path='' as $$
begin
 if not exists(select from public.trip_members where trip_id=target and user_id=auth.uid())
 then raise insufficient_privilege; end if;
 return jsonb_build_object(
 'members',(select jsonb_agg(jsonb_build_object('user_id',m.user_id,'nickname',m.nickname,'avatar',m.avatar,
   'xp',(select coalesce(sum(x.delta),0) from public.xp_transactions x where x.trip_id=target and x.user_id=m.user_id))
   order by m.created_at,m.user_id) from public.trip_members m where m.trip_id=target),
 'quests',coalesce((select jsonb_agg(q order by position nulls last,priority desc,created_at) from public.quests q where trip_id=target),'[]'),
 'xp',(select coalesce(sum(delta),0) from public.xp_transactions where trip_id=target),
 'visits',coalesce((select jsonb_agg(v order by created_at desc) from public.checkins v where trip_id=target),'[]'),
 -- Personal badges plus every shared ('together') badge of the trip, so a partner who joins later sees them too.
 'badges',coalesce((select jsonb_agg(b.name order by b.first) from (select a.name,min(u.created_at) first
   from public.user_achievements u join public.achievements a on u.badge=a.id
   where u.trip_id=target and (u.user_id=auth.uid() or a.metric='together') group by a.name) b),'[]'),
 'places',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'label',s.label,'favorite',s.favorite,'google_id',p.google_id,
   'name',s.name,'category',s.category,'lat',s.lat,'lng',s.lng,'osm_ref',s.osm_ref,'created_by',s.created_by) order by s.created_at,s.id)
   from public.saved_places s left join public.places p on p.id=s.place_id where s.trip_id=target),'[]'),
 'comments',coalesce((select jsonb_agg(c order by created_at) from public.experience_comments c where trip_id=target),'[]'),
 'experiences',coalesce((select jsonb_agg(e order by visited_at desc,created_at desc) from public.experiences e where trip_id=target),'[]'),
 'items',coalesce((select jsonb_agg(to_jsonb(i)||jsonb_build_object('day',d.day) order by d.day,i.position)
   from public.itinerary_items i join public.itineraries d on d.id=i.itinerary_id where i.trip_id=target),'[]'),
 'expenses',coalesce((select jsonb_agg(e order by created_at desc) from public.expenses e where trip_id=target),'[]'),
 'notes',coalesce((select jsonb_agg(n order by created_at desc) from public.travel_notes n where trip_id=target),'[]'),
 'photos',coalesce((select jsonb_agg(p order by created_at desc) from public.travel_photos p where trip_id=target),'[]'),
 'activity',coalesce((select jsonb_agg(a order by created_at desc) from (select * from public.trip_activity where trip_id=target order by created_at desc limit 100) a),'[]'),
 'radius',coalesce((select radius from public.trip_options where trip_id=target),100),
 'budget',coalesce((select budget from public.trip_options where trip_id=target),0),
 -- Lets clients show features that need this migration (quest types, ordering, record extras).
 'schema',3);
end $$;
revoke all on function public.trip_snapshot(uuid) from public,anon;
grant execute on function public.trip_snapshot(uuid) to authenticated;

create or replace function public.trip_action(target uuid, request_id uuid, operation text, payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=auth.uid(); t public.trips; owner boolean; q public.quests; completion uuid;
 item uuid:=(payload->>'id')::uuid; place uuid:=(payload->>'saved_id')::uuid;
 planned date:=(payload->>'day')::date; itinerary uuid; invite text; new_status text;
 result jsonb:='{}'; recipients uuid[]; path_value text; is_cover boolean; created uuid; visit uuid;
 is_simulated boolean:=coalesce((payload->>'simulated')::boolean,false);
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
   insert into public.checkins(trip_id,saved_id,user_id,manual,memo,simulated)
     values(target,place,actor,(payload->>'manual')::boolean,payload->>'memo',is_simulated)
     on conflict do nothing returning id into visit;
   if visit is null then raise sqlstate 'PT409'; end if;
   -- Only real visits (GPS or a person's own manual record) earn XP; simulated arrivals do not.
   if not is_simulated then
     insert into public.xp_transactions(trip_id,user_id,checkin_id,delta) values(target,actor,visit,30);
     result:=jsonb_build_object('delta',30);
   end if;
 when 'record' then
   insert into public.experiences(trip_id,user_id,saved_id,quest_id,kind,together,title,body,rating,amount,currency,visited_at,
     activity,revisit)
    values(target,actor,place,(payload->>'quest_id')::uuid,payload->>'kind',(payload->>'together')::boolean,
     nullif(trim(payload->>'title'),''),nullif(payload->>'body',''),(payload->>'rating')::smallint,
     (payload->>'amount')::numeric,payload->>'currency',coalesce((payload->>'visited_at')::timestamptz,now()),
     nullif(trim(payload->>'activity'),''),(payload->>'revisit')::boolean)
    returning id into created;
   result:=jsonb_build_object('id',created);
   if place is not null then
     insert into public.checkins(trip_id,saved_id,user_id,manual,memo,simulated)
      values(target,place,actor,coalesce((payload->>'manual')::boolean,true),null,is_simulated)
      on conflict do nothing returning id into visit;
     if visit is not null and not is_simulated then
       insert into public.xp_transactions(trip_id,user_id,checkin_id,delta) values(target,actor,visit,30);
       result:=result||jsonb_build_object('delta',30);
     end if;
   end if;
 when 'record_edit' then
   update public.experiences set kind=payload->>'kind',together=(payload->>'together')::boolean,
     title=nullif(trim(payload->>'title'),''),body=nullif(payload->>'body',''),rating=(payload->>'rating')::smallint,
     amount=(payload->>'amount')::numeric,currency=payload->>'currency',
     visited_at=coalesce((payload->>'visited_at')::timestamptz,visited_at),
     activity=nullif(trim(payload->>'activity'),''),revisit=(payload->>'revisit')::boolean,updated_at=now()
    where trip_id=target and id=item and (owner or user_id=actor or together);
   if not found then raise insufficient_privilege; end if;
 when 'comment' then
   -- Each person keeps one short review per record; an empty text removes it.
   if nullif(trim(payload->>'body'),'') is null then
     delete from public.experience_comments
      where trip_id=target and experience_id=(payload->>'experience_id')::uuid and user_id=actor;
   else
     insert into public.experience_comments(trip_id,experience_id,user_id,body)
      values(target,(payload->>'experience_id')::uuid,actor,trim(payload->>'body'))
      on conflict(experience_id,user_id) do update set body=excluded.body,updated_at=now();
   end if;
 when 'record_delete' then
   delete from public.experiences where trip_id=target and id=item and (owner or user_id=actor or together);
   if not found then raise insufficient_privilege; end if;
 when 'quest_create' then
   insert into public.quests(trip_id,name,description,kind,priority,due,reward,saved_id,menu,activity,budget,budget_currency,
     category,position)
    values(target,trim(payload->>'name'),payload->>'description',payload->>'kind',(payload->>'priority')::int,
     planned,(payload->>'reward')::int,place,nullif(trim(payload->>'menu'),''),nullif(trim(payload->>'activity'),''),
     (payload->>'budget')::numeric,payload->>'budget_currency',coalesce(payload->>'category','free'),
     (select coalesce(max(position),0)+1 from public.quests where trip_id=target)) returning id into created;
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
      menu=nullif(trim(payload->>'menu'),''),activity=nullif(trim(payload->>'activity'),''),
      budget=(payload->>'budget')::numeric,budget_currency=payload->>'budget_currency',
      category=coalesce(payload->>'category',category),
      revision=revision+1,updated_at=now() where id=item;
   end if;
 when 'quest_reorder' then
   if (select array_agg(id order by position nulls last,priority desc,created_at) from public.quests where trip_id=target)
     is distinct from array(select jsonb_array_elements_text(payload->'before')::uuid)
     or (select array_agg(id order by id) from public.quests where trip_id=target)
     is distinct from array(select v::uuid from jsonb_array_elements_text(payload->'ids') v order by v::uuid)
     then raise sqlstate 'PT409'; end if;
   update public.quests qq set position=p.n,revision=qq.revision+1,updated_at=now()
     from jsonb_array_elements_text(payload->'ids') with ordinality p(v,n)
     where qq.trip_id=target and qq.id=p.v::uuid and qq.position is distinct from p.n;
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
     when 'visit' then (select count(*) from public.checkins where trip_id=target and user_id=actor and not simulated)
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
commit;
