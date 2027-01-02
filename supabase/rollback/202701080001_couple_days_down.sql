-- Undo 202701080001_couple_days. Lost: the days the two celebrate (kept nowhere else) and who saw them.
begin;
drop function if exists public.couple_day(date), public.couple_day_saw(date);
drop table if exists public.couple_days;
alter table public.couple_meetings drop column if exists day_seen;
commit;
