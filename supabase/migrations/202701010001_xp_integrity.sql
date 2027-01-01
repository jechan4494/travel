-- XP that cannot be made up (2027-01-01), before it starts to count towards a traveller's own level.
--   * The server sets what a quest is worth: 200 for a MAIN quest, 80 for a HIDDEN one, 100 for the rest, or less.
--   * Undoing a completion takes the XP back from the person who got it, not from whoever pressed undo.
--   * A record never verifies an arrival: only a visit with a GPS fix inside the radius does.
--   * Visits pay 30 XP for at most 10 places a day, 5 of them without GPS. The stamp itself is always given.
--   * A trip pays until 7 days after it ended (late notes and photos), nothing for quests made after the end, and
--     nothing once cancelled. Its country, city and dates are then fixed, and it can be planned again for those 7 days.
-- Nothing already earned is changed.
begin;

alter table public.trips add column if not exists closed_at timestamptz;
-- When past trips were closed by hand is not recorded; their end date counts.

-- The moment a trip ended: closed by its owner, or the end of its last day where it takes place.
create function public.trip_closed_at(t public.trips) returns timestamptz language sql stable set search_path='' as $$
 select least(coalesce(t.closed_at,'infinity'),(t.end_date+1)::timestamp at time zone t.timezone)
$$;
revoke all on function public.trip_closed_at(public.trips) from public,anon,authenticated;

create function public.xp_open(t public.trips) returns boolean language sql stable set search_path='' as $$
 select t.status<>'CANCELLED' and now()<public.trip_closed_at(t)+interval '7 days'
$$;
revoke all on function public.xp_open(public.trips) from public,anon,authenticated;

create function public.visit_pays(t public.trips, person uuid, unverified boolean) returns boolean language sql stable
security definer set search_path='' as $$
 select count(*)<10 and (not unverified or count(*) filter(where c.manual)<5)
 from public.xp_transactions x join public.checkins c on c.id=x.checkin_id
 where x.trip_id=t.id and x.user_id=person
   and (x.created_at at time zone t.timezone)::date=(now() at time zone t.timezone)::date
$$;
revoke all on function public.visit_pays(public.trips,uuid,boolean) from public,anon,authenticated;

create function public.quest_worth() returns trigger language plpgsql set search_path='' as $$
begin
 new.reward:=least(new.reward,case new.kind when 'MAIN' then 200 when 'HIDDEN' then 80 else 100 end);
 return new;
end $$;
revoke all on function public.quest_worth() from public,anon,authenticated;
create trigger quest_worth before insert or update of reward,kind on public.quests for each row execute function public.quest_worth();
update public.quests set reward=reward where status<>'COMPLETED'
 and reward>case kind when 'MAIN' then 200 when 'HIDDEN' then 80 else 100 end;

create function public.trip_closing() returns trigger language plpgsql security definer set search_path='' as $$
declare ended boolean:=old.status in ('COMPLETED','CANCELLED') or now()>=public.trip_closed_at(old);
begin
 if ended and (new.country,new.city,new.start_date) is distinct from (old.country,old.city,old.start_date)
   or old.status in ('COMPLETED','CANCELLED') and new.end_date<>old.end_date then
   raise sqlstate 'PT409' using message='trip closed'; end if;
 if new.status is distinct from old.status then
   if new.status in ('COMPLETED','CANCELLED') then
     if old.status not in ('COMPLETED','CANCELLED') then new.closed_at:=now(); end if;
   else
     if old.status='COMPLETED' and now()>=public.trip_closed_at(old)+interval '7 days' then
       raise sqlstate 'PT409' using message='trip closed'; end if;
     new.closed_at:=null;
   end if;
 end if;
 return new;
end $$;
revoke all on function public.trip_closing() from public,anon,authenticated;
create trigger trip_closing before update on public.trips for each row execute function public.trip_closing();

-- trip_action as in 202612240001, with the rules above.
create or replace function public.trip_action(target uuid, request_id uuid, operation text, payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=auth.uid(); t public.trips; owner boolean; q public.quests; completion uuid;
 item uuid:=(payload->>'id')::uuid; place uuid:=(payload->>'saved_id')::uuid;
 planned date:=(payload->>'day')::date; itinerary uuid; invite text; new_status text;
 result jsonb:='{}'; recipients uuid[]; path_value text; is_cover boolean; created uuid; visit uuid;
 is_simulated boolean:=coalesce((payload->>'simulated')::boolean,false);
 spot public.saved_places; is_manual boolean; awarded uuid; problem text; part public.quest_participants;
 pays boolean; paid public.xp_transactions; crew uuid[]; target_kind text:=coalesce(payload->>'target','all');
 people uuid[]:=coalesce((select array_agg(v::uuid) from jsonb_array_elements_text(coalesce(payload->'assignees','[]')) v),'{}');
begin
 select * into t from public.trips where id=target for update;
 if not found or not exists(select 1 from public.trip_members where trip_id=target and user_id=actor)
 then raise insufficient_privilege; end if;
 owner:=actor=t.owner_id;
 pays:=public.xp_open(t);
 if exists(select from public.trip_activity where id=request_id and user_id=actor and trip_id=target and action=operation)
 then return '{"replayed":true}'::jsonb; end if;
 if planned is not null and planned not between t.start_date and t.end_date then raise sqlstate 'PT422'; end if;
 if operation in ('invite','remove_member','options') and not owner then raise insufficient_privilege; end if;
 if operation in ('quest_create','quest_edit') then
   if target_kind not in ('me','members','all') or (target_kind='members' and cardinality(people)=0)
      or exists(select from unnest(people) p where not exists(select from public.trip_members m where m.trip_id=target and m.user_id=p))
   then raise sqlstate 'PT422' using message='assignees'; end if;
 end if;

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
   insert into public.saved_places(trip_id,name,category,lat,lng,osm_ref,created_by,updated_by,reason,favorite)
    values(target,trim(payload->>'name'),payload->>'category',(payload->>'lat')::float8,(payload->>'lng')::float8,
     nullif(payload->>'osm_ref',''),actor,actor,nullif(trim(payload->>'reason'),''),coalesce((payload->>'favorite')::boolean,false))
    on conflict(trip_id,osm_ref) where osm_ref is not null do nothing returning id into created;
   if created is null then
     select id into created from public.saved_places where trip_id=target and osm_ref=payload->>'osm_ref';
   else
     perform public.notify_members(target,actor,'place_added',created,jsonb_build_object('name',trim(payload->>'name'),
       'category',payload->>'category'));
   end if;
   result:=jsonb_build_object('id',created);
 when 'spot_delete' then
   delete from public.saved_places where trip_id=target and id=item and (owner or created_by=actor);
   if not found then raise insufficient_privilege; end if;
 when 'place' then
   update public.saved_places set label=nullif(trim(payload->>'label'),''),
     favorite=coalesce((payload->>'favorite')::boolean,favorite),
     category=coalesce(payload->>'category',category),updated_by=actor,updated_at=now(),revision=revision+1
    where trip_id=target and id=item;
   if not found then raise sqlstate 'PT409'; end if;
 when 'place_plan' then
   -- Any member edits a place's plan; a stale revision is a conflict, so two phones never overwrite each other.
   update public.saved_places set
     reason=case when payload ? 'reason' then nullif(trim(payload->>'reason'),'') else reason end,
     memo=case when payload ? 'memo' then nullif(payload->>'memo','') else memo end,
     planned_day=case when payload ? 'planned_day' then (payload->>'planned_day')::date else planned_day end,
     planned_time=case when payload ? 'planned_time' then (payload->>'planned_time')::time else planned_time end,
     cost=case when payload ? 'cost' then (payload->>'cost')::numeric else cost end,
     cost_currency=case when payload ? 'cost' then payload->>'cost_currency' else cost_currency end,
     status=coalesce(payload->>'status',status),
     category=coalesce(payload->>'category',category),
     label=case when payload ? 'label' then nullif(trim(payload->>'label'),'') else label end,
     updated_by=actor,updated_at=now(),revision=revision+1
    where trip_id=target and id=item and revision=(payload->>'revision')::int;
   if not found then raise sqlstate 'PT409'; end if;
   if (payload->>'planned_day')::date not between t.start_date and t.end_date then raise sqlstate 'PT422'; end if;
   if payload ? 'planned_day' or payload ? 'planned_time' then
     perform public.notify_members(target,actor,'schedule_changed',item,jsonb_build_object('name',
       (select coalesce(label,name) from public.saved_places where id=item)));
   end if;
 when 'vote' then
   if (payload->>'on')::boolean then
     insert into public.place_votes(trip_id,saved_id,user_id) values(target,place,actor) on conflict do nothing;
   else
     delete from public.place_votes where saved_id=place and user_id=actor;
   end if;
 when 'place_comment' then
   insert into public.place_comments(trip_id,saved_id,user_id,body) values(target,place,actor,trim(payload->>'body'))
    returning id into created;
   result:=jsonb_build_object('id',created);
 when 'place_comment_delete' then
   delete from public.place_comments where trip_id=target and id=item and (owner or user_id=actor);
   if not found then raise insufficient_privilege; end if;
 when 'visit' then
   select * into spot from public.saved_places where trip_id=target and id=place;
   is_manual:=not is_simulated and not coalesce(public.within_radius(spot,payload->'gps',
     coalesce((select radius from public.trip_options where trip_id=target),100)),false);
   if is_simulated then is_manual:=true; end if;
   insert into public.checkins(trip_id,saved_id,user_id,manual,memo,simulated)
     values(target,place,actor,is_manual,payload->>'memo',is_simulated)
     on conflict(trip_id,saved_id,user_id) do update
       set manual=public.checkins.manual and excluded.manual, simulated=public.checkins.simulated and excluded.simulated
       where (public.checkins.simulated and not excluded.simulated) or (public.checkins.manual and not excluded.manual)
     returning id into visit;
   if visit is null then raise sqlstate 'PT409'; end if;
   result:=jsonb_build_object('verified',not is_manual);
   if not is_simulated then
     update public.saved_places set status='visited',updated_at=now(),revision=revision+1 where id=place and status<>'visited';
     if pays and public.visit_pays(t,actor,is_manual) then
       insert into public.xp_transactions(trip_id,user_id,checkin_id,delta) values(target,actor,visit,30)
         on conflict(checkin_id) do nothing returning id into awarded;
       if awarded is not null then result:=result||jsonb_build_object('delta',30); end if;
     end if;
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
     -- Writing about a place stamps it, but only 'visit' with a GPS fix can verify an arrival.
     insert into public.checkins(trip_id,saved_id,user_id,manual,memo,simulated)
      values(target,place,actor,true,null,is_simulated)
      on conflict do nothing returning id into visit;
     if visit is not null and not is_simulated and pays and public.visit_pays(t,actor,true) then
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
     category,position,created_by,audience,assignees,proof,together)
    values(target,trim(payload->>'name'),payload->>'description',payload->>'kind',(payload->>'priority')::int,
     planned,(payload->>'reward')::int,place,nullif(trim(payload->>'menu'),''),nullif(trim(payload->>'activity'),''),
     (payload->>'budget')::numeric,payload->>'budget_currency',coalesce(payload->>'category','free'),
     (select coalesce(max(position),0)+1 from public.quests where trip_id=target),actor,target_kind,
     case when target_kind='members' then people else '{}' end,coalesce(payload->>'proof','auto'),
     coalesce((payload->>'together')::boolean,false)) returning id into created;
   result:=jsonb_build_object('id',created);
   perform public.notify_members(target,actor,'quest_created',created,jsonb_build_object('name',trim(payload->>'name')));
 when 'quest_edit','quest_delete','quest_status' then
   select * into q from public.quests where trip_id=target and id=item for update;
   if not found or q.revision is distinct from (payload->>'revision')::int then raise sqlstate 'PT409'; end if;
   if operation='quest_status' then
     new_status:=payload->>'status';
     if new_status=q.status then raise sqlstate 'PT409'; end if;
     if new_status='COMPLETED' then
       -- A together quest completes when everyone asked has done their part (quest_done).
       if q.together then raise sqlstate 'PT422' using message='parts required'; end if;
       if not public.assigned(q,actor) then raise sqlstate 'PT422' using message='not assigned'; end if;
       problem:=public.proven(q,actor,false);
       if problem is not null then raise sqlstate 'PT422' using message=problem; end if;
       insert into public.quest_completions(trip_id,quest_id,user_id) values(target,item,actor) returning id into completion;
       if pays and q.created_at<public.trip_closed_at(t) then
         insert into public.xp_transactions(trip_id,user_id,completion_id,delta) values(target,actor,completion,q.reward);
         result:=jsonb_build_object('delta',q.reward);
       end if;
       perform public.notify_members(target,actor,'quest_completed',item,jsonb_build_object('name',q.name));
     elsif q.status='COMPLETED' then
       update public.quest_completions set reversed_at=now()
        where trip_id=target and quest_id=item and reversed_at is null returning id into completion;
       -- Together quests paid each person for their part; undoing the shared completion takes nothing back.
       -- What was paid is taken back from the person it was paid to, whoever presses undo.
       select * into paid from public.xp_transactions where completion_id=completion and delta>0;
       if not q.together and paid.id is not null then
         insert into public.xp_transactions(trip_id,user_id,completion_id,delta) values(target,paid.user_id,completion,-paid.delta);
         if paid.user_id=actor then result:=jsonb_build_object('delta',-paid.delta); end if;
       end if;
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
      audience=target_kind,assignees=case when target_kind='members' then people else '{}' end,
      proof=coalesce(payload->>'proof',proof),together=coalesce((payload->>'together')::boolean,together),
      revision=revision+1,updated_at=now() where id=item;
   end if;
 when 'quest_done' then
   -- My own part of a quest: proven by me, XP once per person, and the quest completes when the whole crew is done.
   select * into q from public.quests where trip_id=target and id=item for update;
   if not found or q.status in ('COMPLETED','SKIPPED') then raise sqlstate 'PT409'; end if;
   if not public.assigned(q,actor) then raise sqlstate 'PT422' using message='not assigned'; end if;
   problem:=public.proven(q,actor,true);
   if problem is not null then raise sqlstate 'PT422' using message=problem; end if;
   insert into public.quest_participants(trip_id,quest_id,user_id,done_at) values(target,item,actor,now())
    on conflict(quest_id,user_id) do update set done_at=now() where public.quest_participants.done_at is null
    returning * into part;
   if part.id is null then raise sqlstate 'PT409' using message='already done'; end if;
   if pays and q.created_at<public.trip_closed_at(t) then
     insert into public.xp_transactions(trip_id,user_id,participant_id,delta) values(target,actor,part.id,q.reward)
      on conflict(participant_id) do nothing returning id into awarded;
   end if;
   if awarded is not null then result:=jsonb_build_object('delta',q.reward); end if;
   crew:=public.quest_crew(q);
   if not exists(select from unnest(crew) c where not exists(select from public.quest_participants p
       where p.quest_id=item and p.user_id=c and p.done_at is not null)) then
     insert into public.quest_completions(trip_id,quest_id,user_id) values(target,item,actor);
     update public.quests set status='COMPLETED',revision=revision+1,updated_at=now() where id=item;
     result:=result||jsonb_build_object('completed',true);
     perform public.notify_members(target,actor,'quest_completed',item,jsonb_build_object('name',q.name,'together',true));
   else
     if q.status='NOT_STARTED' then update public.quests set status='IN_PROGRESS',revision=revision+1,updated_at=now() where id=item; end if;
     result:=result||jsonb_build_object('completed',false);
     perform public.notify_members(target,actor,'quest_completed',item,jsonb_build_object('name',q.name,'part',true));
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
   insert into public.itinerary_items(trip_id,itinerary_id,saved_id,position,starts,minutes,memo,updated_by)
     values(target,itinerary,place,(select coalesce(max(position),0)+1 from public.itinerary_items where itinerary_id=itinerary),
     (payload->>'starts')::time,(payload->>'minutes')::int,payload->>'memo',actor) returning id into created;
   update public.saved_places set status='planned',planned_day=coalesce(planned_day,planned),updated_at=now(),revision=revision+1
    where id=place and status='wish';
   result:=jsonb_build_object('id',created);
 when 'reorder' then
   select id into itinerary from public.itineraries where trip_id=target and day=planned;
   if itinerary is null or (select array_agg(id order by position) from public.itinerary_items where itinerary_id=itinerary)
     is distinct from array(select jsonb_array_elements_text(payload->'before')::uuid)
     or (select array_agg(id order by id) from public.itinerary_items where itinerary_id=itinerary)
     is distinct from array(select v::uuid from jsonb_array_elements_text(payload->'ids') v order by v::uuid)
     then raise sqlstate 'PT409'; end if;
   update public.itinerary_items i set position=p.n,updated_by=actor,updated_at=now(),revision=i.revision+1 from
     jsonb_array_elements_text(payload->'ids') with ordinality p(v,n)
     where i.itinerary_id=itinerary and i.id=p.v::uuid and i.position is distinct from p.n;
 when 'item_edit' then
   update public.itinerary_items set starts=coalesce((payload->>'starts')::time,starts),
     minutes=coalesce((payload->>'minutes')::int,minutes),memo=case when payload ? 'memo' then payload->>'memo' else memo end,
     updated_by=actor,updated_at=now(),revision=revision+1
    where trip_id=target and id=item and revision=(payload->>'revision')::int;
   if not found then raise sqlstate 'PT409'; end if;
 when 'item_done' then
   update public.itinerary_items set done=(payload->>'done')::boolean,updated_by=actor,updated_at=now(),revision=revision+1
    where trip_id=target and id=item;
   if not found then raise sqlstate 'PT409'; end if;
 when 'item_delete' then
   delete from public.itinerary_items where trip_id=target and id=item;
   if not found then raise sqlstate 'PT409'; end if;
 when 'note' then
   insert into public.travel_notes(trip_id,user_id,body) values(target,actor,payload->>'body');
 when 'note_delete' then
   delete from public.travel_notes where trip_id=target and id=item and (owner or user_id=actor);
   if not found then raise insufficient_privilege; end if;
 when 'cover_clear' then
   if not owner then raise insufficient_privilege; end if;
   update public.travel_photos set cover=false where trip_id=target and cover;
   update public.trips set cover_path=null where id=target;
 when 'photo' then
   path_value:=payload->>'path';
   is_cover:=(payload->>'cover')::boolean;
   if is_cover and not owner then raise insufficient_privilege; end if;
   if split_part(path_value,'/',1)<>target::text or split_part(path_value,'/',2)<>actor::text
      or not exists(select from storage.objects where bucket_id='trip-photos' and name=path_value)
      then raise insufficient_privilege; end if;
   if is_cover then
     update public.travel_photos set cover=false where trip_id=target and cover;
     update public.trips set cover_path=path_value where id=target;
   end if;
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
 if operation in ('schedule','reorder','item_edit','item_delete') then
   perform public.notify_members(target,actor,'schedule_changed',target,'{}');
 end if;
 if operation in ('visit','quest_status','record','quest_done') then
   insert into public.user_achievements(trip_id,user_id,badge)
    select target,actor,a.id from public.achievements a where a.metric<>'together' and a.threshold<=case a.metric
     when 'visit' then (select count(*) from public.checkins where trip_id=target and user_id=actor and not simulated)
     when 'record' then (select count(*) from public.experiences where trip_id=target and user_id=actor)
     else (select count(*) from public.quest_completions where trip_id=target and user_id=actor and reversed_at is null)
       + (select count(*) from public.quest_participants where trip_id=target and user_id=actor and done_at is not null) end
    on conflict do nothing;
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
