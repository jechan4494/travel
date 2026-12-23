-- Every quest has something that proves it was done (2026-12-25).
-- Before this, a quest could complete the moment its button was pressed: proof 'manual', an 'auto' quest with no
-- place that was not a photo or food quest, or a 'gps' quest with no place on the map. Now:
--   * a quest at a place on the map ('auto' or 'gps') needs a GPS-verified arrival there;
--   * a photo quest always needs a photo on its record, whatever proof was picked; an 'auto' food quest too;
--   * anything else needs a written record of the quest.
-- 'manual' is gone: existing manual quests now need a record (quests already completed stay completed).
begin;

update public.quests set proof='record' where proof='manual';
alter table public.quests drop constraint if exists quests_proof_check;
alter table public.quests add constraint quests_proof_check check (proof in ('auto','gps','photo','record'));

create or replace function public.proven(q public.quests, person uuid, personal boolean) returns text language plpgsql stable security definer
set search_path='' as $$
declare
 located boolean:=q.saved_id is not null and exists(select from public.saved_places s where s.trip_id=q.trip_id
   and s.id=q.saved_id and s.lat is not null);
 by_arrival boolean:=q.proof in ('auto','gps') and located;
 by_photo boolean:=q.proof='photo' or q.category='photo' or (q.proof='auto' and q.category='food');
begin
 if by_arrival and not exists(select from public.checkins c
     where c.trip_id=q.trip_id and c.saved_id=q.saved_id and not c.manual and not c.simulated and (not personal or c.user_id=person)) then
   return 'arrival required'; end if;
 if by_photo and not exists(select from public.travel_photos p
     join public.experiences e on e.id=p.experience_id where p.trip_id=q.trip_id and e.quest_id=q.id and (not personal or p.user_id=person)) then
   return 'photo required'; end if;
 if not by_arrival and not by_photo and not exists(select from public.experiences e where e.trip_id=q.trip_id and e.quest_id=q.id
     and (not personal or e.user_id=person)) then
   return 'record required'; end if;
 return null;
end $$;
revoke all on function public.proven(public.quests,uuid,boolean) from public,anon,authenticated;

commit;
