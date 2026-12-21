begin;
-- Quest completion criteria, enforced here as well as in the app:
--  * a quest at a mapped place completes only after a GPS-verified arrival there (by either member);
--  * photo and food quests complete only once a record of the quest carries a photo;
--  * quests without a place, and other kinds, complete as before.
-- A visit is GPS-verified when the client's reported fix (payload.gps: lat, lng, accuracy) lies within
-- the trip's check-in radius of the place. Check-ins stay one per person and place but can now be
-- upgraded: a preview (simulated) arrival becomes real and a manual stamp becomes verified, so an
-- early stamp never blocks the real arrival. XP for a check-in is still granted once.

create or replace function public.within_radius(spot public.saved_places, gps jsonb, radius int)
returns boolean language sql immutable set search_path='' as $$
  select case when spot.lat is null or spot.lng is null or gps is null
      or jsonb_typeof(gps->'lat')<>'number' or jsonb_typeof(gps->'lng')<>'number' then false
    else 2*6371000*asin(sqrt(
        power(sin(radians((gps->>'lat')::float8-spot.lat)/2),2)
        +cos(radians(spot.lat))*cos(radians((gps->>'lat')::float8))*power(sin(radians((gps->>'lng')::float8-spot.lng)/2),2)))
      <= radius+least(greatest(coalesce((gps->>'accuracy')::float8,0),0),50) end
$$;
revoke all on function public.within_radius(public.saved_places,jsonb,int) from public,anon,authenticated;

create or replace function public.trip_action(target uuid, request_id uuid, operation text, payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=auth.uid(); t public.trips; owner boolean; q public.quests; completion uuid;
 item uuid:=(payload->>'id')::uuid; place uuid:=(payload->>'saved_id')::uuid;
 planned date:=(payload->>'day')::date; itinerary uuid; invite text; new_status text;
 result jsonb:='{}'; recipients uuid[]; path_value text; is_cover boolean; created uuid; visit uuid;
 is_simulated boolean:=coalesce((payload->>'simulated')::boolean,false);
 spot public.saved_places; is_manual boolean; awarded uuid;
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
   -- A visit counts as GPS-verified only when the reported fix lies within the trip's check-in radius
   -- (plus up to 50 m of reported accuracy) of the saved place; otherwise it is a manual stamp.
   select * into spot from public.saved_places where trip_id=target and id=place;
   is_manual:=not is_simulated and not coalesce(public.within_radius(spot,payload->'gps',
     coalesce((select radius from public.trip_options where trip_id=target),100)),false);
   if is_simulated then is_manual:=true; end if;
   -- One check-in per person and place, upgraded in place: a preview arrival becomes real, a manual
   -- stamp becomes GPS-verified. Anything else is a repeat.
   insert into public.checkins(trip_id,saved_id,user_id,manual,memo,simulated)
     values(target,place,actor,is_manual,payload->>'memo',is_simulated)
     on conflict(trip_id,saved_id,user_id) do update
       set manual=public.checkins.manual and excluded.manual, simulated=public.checkins.simulated and excluded.simulated
       where (public.checkins.simulated and not excluded.simulated) or (public.checkins.manual and not excluded.manual)
     returning id into visit;
   if visit is null then raise sqlstate 'PT409'; end if;
   result:=jsonb_build_object('verified',not is_manual);
   -- Only real visits earn XP, once per check-in; simulated arrivals do not.
   if not is_simulated then
     insert into public.xp_transactions(trip_id,user_id,checkin_id,delta) values(target,actor,visit,30)
       on conflict(checkin_id) do nothing returning id into awarded;
     if awarded is not null then result:=result||jsonb_build_object('delta',30); end if;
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
       -- Completion criteria (202612210001): a quest at a mapped place needs someone's GPS-verified
       -- arrival there; photo and food quests need a photo on a record of this quest.
       if q.saved_id is not null and exists(select from public.saved_places where trip_id=target and id=q.saved_id
            and lat is not null and lng is not null)
          and not exists(select from public.checkins where trip_id=target and saved_id=q.saved_id and not manual and not simulated)
         then raise sqlstate 'PT422' using message='arrival required'; end if;
       if q.category in ('photo','food') and not exists(select from public.travel_photos p
            join public.experiences e on e.id=p.experience_id where p.trip_id=target and e.quest_id=item)
         then raise sqlstate 'PT422' using message='photo required'; end if;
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
