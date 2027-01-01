-- Undo 202701020001 (and the data of 202701020002 and 202701020003): travellers' levels, homes, expeditions and stamps are lost.
-- Trips and everything recorded on them stay.
begin;
drop trigger if exists log_visit on public.checkins;
drop trigger if exists log_record on public.experiences;
drop trigger if exists log_note on public.travel_notes;
drop trigger if exists log_photo on public.travel_photos;
drop trigger if exists begin_expedition on public.trip_members;
drop trigger if exists replan_quests on public.trips;
do $$ declare f record; begin
 for f in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in
  ('balance','traveler_level','level_floor','distance_xp','km_between','city_at','city_card','city_named','find_cities','pick_templates','recent_templates',
   'quest_seed','quest_options','expedition_of','begin_expedition','replan_quests','pay','expedition_reach','expedition_block','hidden_find','pay_quests','settlement',
   'log_activity','squeezed','log_record','log_from_row','expedition_view','stamp_card','my_expedition','own_expedition','expedition_meet','expedition_start','expedition_plan',
   'expedition_swap','expedition_finish','expedition_preview','traveler','traveler_saw','set_home') loop
  execute format('drop function %s cascade',f.sig);
 end loop;
end $$;
drop table if exists public.stamps, public.traveler_seen, public.traveler_xp, public.expedition_activities, public.expedition_quests, public.expeditions,
 public.trip_quests, public.expedition_templates, public.hidden_quests, public.city_themes, public.traveler_homes, public.cities, public.countries, public.traveler_balance;
commit;
