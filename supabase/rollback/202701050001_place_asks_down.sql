-- Undo 202701050001_place_asks. Lost: open questions, their answers and the notices about them and about comments.
-- Places that became a stop keep their status, and comments stay.
begin;
drop trigger if exists place_comment_notice on public.place_comments;
drop function if exists public.place_comment_notice(), public.ask_place(uuid,uuid,text,date), public.trip_place_asks(uuid),
 public.answer_place_ask(uuid,boolean), public.cancel_place_ask(uuid);
drop table if exists public.place_ask_answers, public.place_asks;
delete from public.notifications where kind in ('place_asked','place_answered','place_comment');
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check(kind in ('friend_request','friend_accepted',
 'trip_invite','trip_joined','join_request','place_added','schedule_changed','quest_created','quest_completed','trip_started',
 'trip_ended','quest_proposed','quest_answered'));
commit;
