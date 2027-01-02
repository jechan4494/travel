-- Meeting the two hidden characters (202701070001). Run after all migrations in a disposable database.
begin;
insert into auth.users(id) select ('00000000-0000-4000-8000-0000000000'||n)::uuid from unnest(array['e1','e2','e3','e4']) n;
create function pg_temp.id(u text) returns uuid language sql as $$ select ('00000000-0000-4000-8000-0000000000'||u)::uuid $$;
create function pg_temp.me(u text) returns void language sql as $$ select set_config('request.jwt.claim.sub',pg_temp.id(u)::text,true) $$;
create function pg_temp.trip(u text, first date, last date, phase text default 'PLANNING') returns uuid language plpgsql as $$
declare t uuid;
begin
 insert into public.trips(owner_id,name,country,city,start_date,end_date,timezone,status) values(pg_temp.id(u),'t','일본','오사카',first,last,'Asia/Tokyo',phase) returning id into t;
 return t;
end $$;
create function pg_temp.spot(t uuid, u text) returns uuid language plpgsql as $$
declare s uuid; p uuid;
begin
 insert into public.places(google_id) values(gen_random_uuid()::text) returning id into p;
 insert into public.saved_places(trip_id,place_id,created_by) values(t,p,pg_temp.id(u)) returning id into s;
 return s;
end $$;
create function pg_temp.arrive(t uuid, s uuid, u text, at timestamptz, manual boolean default false, simulated boolean default false) returns void language sql as $$
 insert into public.checkins(trip_id,saved_id,user_id,manual,simulated,created_at) values(t,s,pg_temp.id(u),manual,simulated,at) $$;
do $$
declare t uuid; s uuid[]; noon timestamptz:=timestamptz '2027-01-02 12:00+09'; x uuid; i int;
begin
 t:=pg_temp.trip('e1','2027-01-01','2027-01-04');
 insert into public.trip_members(trip_id,user_id) values(t,pg_temp.id('e2')),(t,pg_temp.id('e3'));
 s:=array[pg_temp.spot(t,'e1'),pg_temp.spot(t,'e1'),pg_temp.spot(t,'e1'),pg_temp.spot(t,'e1')];
 perform pg_temp.me('e1');
 begin perform public.save_profile('{"look":{"base":"boy"}}'); raise exception 'worn before meeting'; exception when sqlstate 'PT422' then null; end;
 perform public.save_profile('{"look":{"base":"travel","characterId":"luka"}}');
 -- Two places together, one only said by hand, one on another day: not yet.
 for i in 1..3 loop perform pg_temp.arrive(t,s[i],'e1',noon); end loop;
 perform pg_temp.arrive(t,s[1],'e2',noon+interval '1 hour'); perform pg_temp.arrive(t,s[2],'e2',noon+interval '2 hours');
 perform pg_temp.arrive(t,s[3],'e2',noon,true);
 perform pg_temp.arrive(t,s[4],'e1',noon+interval '3 hours'); perform pg_temp.arrive(t,s[4],'e2',noon+interval '13 hours');
 -- A third traveller at the third place does not make a pair of the first two.
 perform pg_temp.arrive(t,s[3],'e3',noon);
 if (public.my_couple()->>'met')::boolean then raise exception 'met too early'; end if;
 -- The third one confirmed: both have met them, each told once. The third traveller has not.
 update public.checkins set manual=false where saved_id=s[3] and user_id=pg_temp.id('e2');
 if public.my_couple()<>'{"met":true,"via":"together","fresh":true}' then raise exception 'not met %',public.my_couple(); end if;
 perform public.couple_saw();
 if (public.my_couple()->>'fresh')::boolean then raise exception 'told twice'; end if;
 perform public.save_profile('{"look":{"base":"boy"}}');
 perform pg_temp.me('e2');
 if not (public.my_couple()->>'fresh')::boolean then raise exception 'the mate was not told'; end if;
 perform public.save_profile('{"look":{"base":"girl"}}');
 perform pg_temp.me('e3');
 if (public.my_couple()->>'met')::boolean then raise exception 'a bystander met them'; end if;
 -- Alone: three finished trips, each really travelled.
 perform pg_temp.me('e4');
 for i in 1..3 loop
  x:=pg_temp.trip('e4',date '2026-10-01'+i*10,date '2026-10-02'+i*10);
  if i<3 then perform pg_temp.arrive(x,pg_temp.spot(x,'e4'),'e4',noon-interval '60 days'); end if;
 end loop;
 if (public.my_couple()->>'met')::boolean then raise exception 'an empty trip counted'; end if;
 perform pg_temp.arrive(x,pg_temp.spot(x,'e4'),'e4',noon,false,true);
 if (public.my_couple()->>'met')::boolean then raise exception 'a pretend arrival counted'; end if;
 perform pg_temp.arrive(x,pg_temp.spot(x,'e4'),'e4',noon);
 if public.my_couple()->>'via'<>'alone' then raise exception 'three trips did not count'; end if;
 if has_table_privilege('authenticated','public.couple_meetings','select') or has_function_privilege('authenticated','public.find_couple(uuid)','execute')
  or has_function_privilege('anon','public.my_couple()','execute') then raise exception 'open to clients'; end if;
end $$;
rollback;
