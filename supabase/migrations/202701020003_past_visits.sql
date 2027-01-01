-- Trips that were over before travellers had levels: the cities really visited become stamps, without XP. Going there again
-- is then not a first visit. Needs the cities of 202701020002. Safe to run again.
begin;
insert into public.stamps(user_id,place,verified,visits,created_at)
select user_id,place,bool_or(ok),count(distinct trip_id),min(at) from (
 select v.user_id,v.trip_id,v.at,v.ok,p.place from (
   select c.user_id,c.trip_id,c.created_at at,not c.manual ok,public.city_at(s.lat,s.lng) city
   from public.checkins c join public.trips t on t.id=c.trip_id join public.saved_places s on s.trip_id=c.trip_id and s.id=c.saved_id
   where not c.simulated and s.lat is not null and s.category not in ('stay','transport') and public.trip_phase(t)='COMPLETED'
     and exists(select from auth.users u where u.id=c.user_id)) v
 join public.cities k on k.id=v.city cross join lateral (values('city:'||k.id),('country:'||k.country)) p(place)) x
group by 1,2 on conflict do nothing;
commit;
