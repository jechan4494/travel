-- Undoes 202701060001_place_intros.sql. Only cached texts and usage counts are lost.
begin;
drop function public.save_place_intro(text,text,uuid,integer,integer);
drop function public.take_place_intro(uuid,integer,integer);
drop function public.get_place_intro(text);
drop table public.place_ai_usage;
drop table public.place_intros;
commit;
