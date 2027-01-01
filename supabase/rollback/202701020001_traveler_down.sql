-- Undo 202701020001 (and the data of 202701020002): travellers' levels, homes, expeditions and stamps are lost.
-- Trips and everything recorded on them stay. trips.started_at stays (data), nothing reads it afterwards.
begin;
drop trigger if exists begin_expedition on public.trip_members;
drop trigger if exists trip_started on public.trips;
drop function if exists public.set_home(int), public.traveler(), public.expedition_preview(text,text,date,date,text),
 public.expedition_swap(uuid,text), public.expedition_claim(uuid), public.my_expedition(uuid),
 public.expedition_view(public.expeditions), public.pay(uuid,text,uuid,text,int,text), public.expedition_block(public.expeditions),
 public.expedition_reach(public.expeditions), public.expedition_progress(public.expeditions), public.expedition_activity(public.expeditions),
 public.begin_expedition(), public.expedition_of(uuid,uuid), public.recent_templates(uuid),
 public.pick_template(text,text,int,text,text[],text[]), public.trip_started(), public.find_cities(text), public.city_named(text,text),
 public.city_card(int), public.city_at(double precision,double precision),
 public.km_between(double precision,double precision,double precision,double precision), public.level_floor(int),
 public.traveler_level(bigint), public.balance();
drop table if exists public.stamps, public.traveler_xp, public.expedition_quests, public.expedition_templates, public.expeditions,
 public.traveler_homes, public.cities, public.countries, public.traveler_balance;
commit;
