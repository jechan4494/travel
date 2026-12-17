begin;
-- Each player's own XP, so the HUD can show two characters with separate levels.
-- The trip total ('xp') stays for the shared progress bar.
create or replace function public.trip_snapshot(target uuid) returns jsonb language plpgsql stable security definer
set search_path='' as $$
begin
 if not exists(select from public.trip_members where trip_id=target and user_id=auth.uid())
 then raise insufficient_privilege; end if;
 return jsonb_build_object(
 'members',(select jsonb_agg(jsonb_build_object('user_id',m.user_id,'nickname',m.nickname,'avatar',m.avatar,
   'xp',(select coalesce(sum(x.delta),0) from public.xp_transactions x where x.trip_id=target and x.user_id=m.user_id))
   order by m.created_at,m.user_id) from public.trip_members m where m.trip_id=target),
 'quests',coalesce((select jsonb_agg(q order by priority desc,created_at) from public.quests q where trip_id=target),'[]'),
 'xp',(select coalesce(sum(delta),0) from public.xp_transactions where trip_id=target),
 'visits',coalesce((select jsonb_agg(v order by created_at desc) from public.checkins v where trip_id=target),'[]'),
 -- Personal badges plus every shared ('together') badge of the trip, so a partner who joins later sees them too.
 'badges',coalesce((select jsonb_agg(b.name order by b.first) from (select a.name,min(u.created_at) first
   from public.user_achievements u join public.achievements a on u.badge=a.id
   where u.trip_id=target and (u.user_id=auth.uid() or a.metric='together') group by a.name) b),'[]'),
 'places',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'label',s.label,'favorite',s.favorite,'google_id',p.google_id,
   'name',s.name,'category',s.category,'lat',s.lat,'lng',s.lng,'osm_ref',s.osm_ref,'created_by',s.created_by) order by s.created_at,s.id)
   from public.saved_places s left join public.places p on p.id=s.place_id where s.trip_id=target),'[]'),
 'experiences',coalesce((select jsonb_agg(e order by visited_at desc,created_at desc) from public.experiences e where trip_id=target),'[]'),
 'items',coalesce((select jsonb_agg(to_jsonb(i)||jsonb_build_object('day',d.day) order by d.day,i.position)
   from public.itinerary_items i join public.itineraries d on d.id=i.itinerary_id where i.trip_id=target),'[]'),
 'expenses',coalesce((select jsonb_agg(e order by created_at desc) from public.expenses e where trip_id=target),'[]'),
 'notes',coalesce((select jsonb_agg(n order by created_at desc) from public.travel_notes n where trip_id=target),'[]'),
 'photos',coalesce((select jsonb_agg(p order by created_at desc) from public.travel_photos p where trip_id=target),'[]'),
 'activity',coalesce((select jsonb_agg(a order by created_at desc) from (select * from public.trip_activity where trip_id=target order by created_at desc limit 100) a),'[]'),
 'radius',coalesce((select radius from public.trip_options where trip_id=target),100),
 'budget',coalesce((select budget from public.trip_options where trip_id=target),0));
end $$;
revoke all on function public.trip_snapshot(uuid) from public,anon;
grant execute on function public.trip_snapshot(uuid) to authenticated;
commit;
