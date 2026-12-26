-- Undo 202612260001_quest_experience: proposals, stays and the day summary go away.
-- Lost: waiting proposals, stay dates/booking/memo, and proposal notifications. Quests made from accepted proposals
-- stay (they are ordinary quests), and places that became a 묵을곳 keep the category 'stay'.
begin;
drop function if exists public.propose_quest(uuid,uuid,jsonb), public.trip_proposals(uuid),
 public.answer_quest_proposal(uuid,boolean), public.cancel_quest_proposal(uuid), public.trip_stays(uuid),
 public.stay_save(uuid,jsonb), public.stay_delete(uuid,uuid), public.day_summary(uuid,date), public.is_member(uuid,uuid);
drop table if exists public.stays, public.quest_proposals;
delete from public.notifications where kind in ('quest_proposed','quest_answered');
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check(kind in ('friend_request','friend_accepted',
 'trip_invite','trip_joined','join_request','place_added','schedule_changed','quest_created','quest_completed','trip_started',
 'trip_ended'));
commit;
