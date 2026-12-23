-- Undo 202612250001_quest_proof: 'manual' is allowed again and proven() goes back to the 202612240001 rules.
-- Quests that were changed from 'manual' to 'record' stay 'record' (which ones they were is not kept).
begin;
alter table public.quests drop constraint if exists quests_proof_check;
alter table public.quests add constraint quests_proof_check check (proof in ('auto','manual','gps','photo','record'));
create or replace function public.proven(q public.quests, person uuid, personal boolean) returns text language plpgsql stable security definer
set search_path='' as $$
declare located boolean:=q.saved_id is not null and exists(select from public.saved_places s where s.trip_id=q.trip_id
  and s.id=q.saved_id and s.lat is not null);
begin
 if q.proof='manual' then return null; end if;
 if (q.proof='gps' or (q.proof='auto' and located)) and located and not exists(select from public.checkins c
     where c.trip_id=q.trip_id and c.saved_id=q.saved_id and not c.manual and not c.simulated and (not personal or c.user_id=person)) then
   return 'arrival required'; end if;
 if q.proof='gps' and not located then return null; end if;
 if (q.proof='photo' or (q.proof='auto' and q.category in ('photo','food'))) and not exists(select from public.travel_photos p
     join public.experiences e on e.id=p.experience_id where p.trip_id=q.trip_id and e.quest_id=q.id and (not personal or p.user_id=person)) then
   return 'photo required'; end if;
 if q.proof='record' and not exists(select from public.experiences e where e.trip_id=q.trip_id and e.quest_id=q.id
     and (not personal or e.user_id=person)) then return 'record required'; end if;
 return null;
end $$;
revoke all on function public.proven(public.quests,uuid,boolean) from public,anon,authenticated;
commit;
