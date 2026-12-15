begin;
-- Keep existing quest and itinerary dates valid when the owner changes a trip.
create function public.check_trip_dates() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select from public.quests where trip_id=new.id and due not between new.start_date and new.end_date)
    or exists(select from public.itineraries d join public.itinerary_items i on d.id=i.itinerary_id
      where d.trip_id=new.id and d.day not between new.start_date and new.end_date)
 then raise sqlstate 'PT409'; end if;
 return new;
end $$;
revoke all on function public.check_trip_dates() from public,anon,authenticated;
create trigger date_guard before update of start_date,end_date on public.trips
 for each row execute function public.check_trip_dates();

create function public.trip_action(target uuid, request_id uuid, operation text, payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=auth.uid(); t public.trips; owner boolean; q public.quests; completion uuid;
 item uuid:=(payload->>'id')::uuid; place uuid:=(payload->>'saved_id')::uuid;
 planned date:=(payload->>'day')::date; itinerary uuid; invite text; new_status text;
 result jsonb:='{}'; recipients uuid[]; path_value text; is_cover boolean;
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
 when 'options' then
   insert into public.trip_options(trip_id,radius,budget)
    values(target,coalesce((payload->>'radius')::int,100),coalesce((payload->>'budget')::bigint,0))
    on conflict(trip_id) do update set radius=coalesce((payload->>'radius')::int,public.trip_options.radius),
      budget=coalesce((payload->>'budget')::bigint,public.trip_options.budget);
 when 'place' then
   update public.saved_places set label=nullif(trim(payload->>'label'),''),
     favorite=coalesce((payload->>'favorite')::boolean,favorite) where trip_id=target and id=item;
   if not found then raise sqlstate 'PT409'; end if;
 when 'visit' then
   insert into public.checkins(trip_id,saved_id,user_id,manual,memo)
     values(target,place,actor,(payload->>'manual')::boolean,payload->>'memo')
     on conflict do nothing;
   if not found then raise sqlstate 'PT409'; end if;
 when 'quest_create' then
   insert into public.quests(trip_id,name,description,kind,priority,due,reward,saved_id)
    values(target,trim(payload->>'name'),payload->>'description',payload->>'kind',(payload->>'priority')::int,
     planned,(payload->>'reward')::int,place);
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
   insert into public.travel_photos(trip_id,user_id,path,saved_id,cover) values(target,actor,path_value,place,is_cover);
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
 if operation in ('visit','quest_status') then
   insert into public.user_achievements(trip_id,user_id,badge)
    select target,actor,a.id from public.achievements a where a.threshold<=case when a.metric='visit'
     then (select count(*) from public.checkins where trip_id=target and user_id=actor)
     else (select count(*) from public.quest_completions where trip_id=target and user_id=actor and reversed_at is null) end
    on conflict do nothing;
 end if;
 insert into public.trip_activity(id,trip_id,user_id,action) values(request_id,target,actor,operation);
 return result;
end $$;
revoke all on function public.trip_action(uuid,uuid,text,jsonb) from public,anon;
grant execute on function public.trip_action(uuid,uuid,text,jsonb) to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('trip-photos','trip-photos',false,5242880,array['image/jpeg']);
create policy trip_photo_upload on storage.objects for insert to authenticated with check(
 bucket_id='trip-photos' and (storage.foldername(name))[2]=auth.uid()::text
 and (storage.foldername(name))[1] in (select trip_id::text from public.trip_members)
 and storage.extension(name)='jpg');
create policy trip_photo_read on storage.objects for select to authenticated using(
 bucket_id='trip-photos' and (storage.foldername(name))[1] in (select trip_id::text from public.trip_members));
create policy trip_photo_cleanup on storage.objects for delete to authenticated using(
 bucket_id='trip-photos' and (storage.foldername(name))[2]=auth.uid()::text
 and (storage.foldername(name))[1] in (select trip_id::text from public.trip_members));
commit;
