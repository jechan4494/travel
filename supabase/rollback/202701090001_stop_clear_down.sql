-- Undo 202701090001_stop_clear. Kept: a stop everyone had cleared stays ticked for the trip. Lost: who cleared or skipped
-- which stop, travel styles, briefings, and stops kept private. Stops with no time get 12:00 and 60 minutes.
begin;
delete from public.itinerary_items where owner_id is not null;
update public.itinerary_items i set done=exists(select from public.stop_states s where s.item_id=i.id and s.status='done')
 and not exists(select from public.trip_members m where m.trip_id=i.trip_id
   and not exists(select from public.stop_states s where s.item_id=i.id and s.user_id=m.user_id and s.status='done'));
update public.itinerary_items set starts=coalesce(starts,'12:00'),minutes=coalesce(minutes,60) where starts is null or minutes is null;
set constraints all immediate;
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
create or replace function public.trip_snapshot(target uuid) returns jsonb language plpgsql stable security definer
set search_path='' as $$
declare me uuid:=auth.uid(); t public.trips;
begin
 select * into t from public.trips where id=target;
 if not found or not exists(select from public.trip_members where trip_id=target and user_id=me)
 then raise insufficient_privilege; end if;
 return jsonb_build_object(
 'trip',jsonb_build_object('status',t.status,'phase',public.trip_phase(t),'relation',t.relation,'description',t.description,
   'cover_path',t.cover_path),
 'members',(select jsonb_agg(jsonb_build_object('user_id',m.user_id,'nickname',coalesce(m.nickname,p.display_name),
   'profile_name',p.display_name,'photo',p.photo_path,'avatar',m.avatar,'role',m.role,
   'look',(select look from public.user_characters c where c.user_id=m.user_id),
   'relation',(select f.relation from public.friendships f where f.user_id=me and f.friend_id=m.user_id),
   'sharing',public.sharing_now(target,m.user_id),
   'xp',(select coalesce(sum(x.delta),0) from public.xp_transactions x where x.trip_id=target and x.user_id=m.user_id))
   order by m.created_at,m.user_id) from public.trip_members m left join public.profiles p on p.id=m.user_id where m.trip_id=target),
 'me',(select jsonb_build_object('consent',coalesce(s.consent,false),'hidden_until',s.hidden_until,'background',coalesce(s.background,false),
   'record_route',coalesce(s.record_route,false),'sharing',public.sharing_now(target,me))
   from (select 1) one left join public.location_settings s on s.trip_id=target and s.user_id=me),
 'quests',coalesce((select jsonb_agg(to_jsonb(q)||jsonb_build_object('done_by',(select coalesce(jsonb_agg(p.user_id),'[]')
     from public.quest_participants p where p.quest_id=q.id and p.done_at is not null),
   'crew',to_jsonb(public.quest_crew(q))) order by position nulls last,priority desc,created_at) from public.quests q where trip_id=target),'[]'),
 'xp',(select coalesce(sum(delta),0) from public.xp_transactions where trip_id=target),
 'visits',coalesce((select jsonb_agg(v order by created_at desc) from public.checkins v where trip_id=target),'[]'),
 'badges',coalesce((select jsonb_agg(b.name order by b.first) from (select a.name,min(u.created_at) first
   from public.user_achievements u join public.achievements a on u.badge=a.id
   where u.trip_id=target and (u.user_id=me or a.metric='together') group by a.name) b),'[]'),
 'places',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'label',s.label,'favorite',s.favorite,'google_id',p.google_id,
   'name',s.name,'category',s.category,'lat',s.lat,'lng',s.lng,'osm_ref',s.osm_ref,'created_by',s.created_by,
   'reason',s.reason,'memo',s.memo,'planned_day',s.planned_day,'planned_time',s.planned_time,'cost',s.cost,
   'cost_currency',s.cost_currency,'status',s.status,'updated_by',s.updated_by,'updated_at',s.updated_at,'revision',s.revision,
   'votes',(select coalesce(jsonb_agg(v.user_id),'[]') from public.place_votes v where v.saved_id=s.id)) order by s.created_at,s.id)
   from public.saved_places s left join public.places p on p.id=s.place_id where s.trip_id=target),'[]'),
 'place_comments',coalesce((select jsonb_agg(c order by created_at) from public.place_comments c where trip_id=target),'[]'),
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
 'schema',4);
end $$;
revoke all on function public.trip_snapshot(uuid) from public,anon;
grant execute on function public.trip_snapshot(uuid) to authenticated;
create or replace function public.item_plan(target uuid, item uuid, changes jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=auth.uid(); t public.trips; i public.itinerary_items; request uuid:=(changes->>'request_id')::uuid;
 new_day date:=(changes->>'day')::date; home uuid; spot int;
begin
 select * into t from public.trips where id=target for update;
 if not found or not public.is_member(target,actor) then raise insufficient_privilege; end if;
 if exists(select from public.trip_activity where id=request and user_id=actor and trip_id=target and action='item_edit')
 then return '{"replayed":true}'::jsonb; end if;
 if new_day is not null and new_day not between t.start_date and t.end_date then raise sqlstate 'PT422' using message='day'; end if;
 select * into i from public.itinerary_items where trip_id=target and id=item for update;
 if not found or i.revision is distinct from (changes->>'revision')::int then raise sqlstate 'PT409'; end if;
 home:=i.itinerary_id; spot:=i.position;
 if new_day is not null and new_day<>(select day from public.itineraries where id=home) then
   insert into public.itineraries(trip_id,day) values(target,new_day) on conflict do nothing;
   select id into home from public.itineraries where trip_id=target and day=new_day;
   select coalesce(max(position),0)+1 into spot from public.itinerary_items where itinerary_id=home;
 end if;
 update public.itinerary_items set itinerary_id=home,position=spot,fixed=coalesce((changes->>'fixed')::boolean,fixed),
   updated_by=actor,updated_at=now(),revision=revision+1 where id=item returning * into i;
 insert into public.trip_activity(id,trip_id,user_id,action) values(request,target,actor,'item_edit');
 perform public.notify_members(target,actor,'schedule_changed',target,'{}');
 return jsonb_build_object('id',i.id,'revision',i.revision);
end $$;
revoke all on function public.item_plan(uuid,uuid,jsonb) from public,anon;
grant execute on function public.item_plan(uuid,uuid,jsonb) to authenticated;
drop table public.trip_days;
drop table public.trip_prefs;
drop table public.stop_states;
alter table public.itinerary_items drop column owner_id, drop column travel, alter column starts set not null, alter column minutes set not null;
commit;
