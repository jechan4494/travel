-- Undo 202701020005: titles, emblems and looks are lost. Levels, expeditions and stamps stay.
begin;
drop trigger if exists award_settled on public.expeditions;
drop function public.traveler();
alter function public.traveler_core() rename to traveler;
grant execute on function public.traveler() to authenticated;
drop function public.collection(), public.collection_wear(text,text), public.collection_saw(), public.worn(uuid,int), public.owned(uuid,int),
 public.award_settled(), public.grant_awards(uuid), public.traveler_counts(uuid);
drop table public.traveler_album, public.traveler_style, public.traveler_awards, public.collectibles;
commit;
