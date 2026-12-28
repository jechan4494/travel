-- Itinerary: a stop with a booked time stays where it is, and a stop can move to another day in one step.
-- Additive. trip_snapshot already returns every column of itinerary_items, so the app sees "fixed" as soon as it exists
-- and offers these two things only then.
begin;
alter table public.itinerary_items add column fixed boolean not null default false;

create function public.item_plan(target uuid, item uuid, changes jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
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
commit;
