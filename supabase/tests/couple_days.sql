-- Days the two hidden characters celebrate (202701080001). Run after all migrations in a disposable database. The days here are made up.
begin;
insert into auth.users(id) select ('00000000-0000-4000-8000-0000000000'||n)::uuid from unnest(array['f1','f2','f3']) n;
insert into public.couple_meetings(user_id,via) values('00000000-0000-4000-8000-0000000000f1','gift'),('00000000-0000-4000-8000-0000000000f2','together');
do $$
declare today date:=(now() at time zone 'utc')::date; r jsonb;
begin
 delete from public.couple_days;
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000f1',true);
 if public.couple_day(today) is not null then raise exception 'a day nobody set'; end if;
 insert into public.couple_days values('met',extract(month from today),extract(day from today),extract(year from today)-3),
  ('boy',extract(month from today+30),extract(day from today+30),null);
 r:=public.couple_day(today);
 if r->>'kind'<>'met' or (r->>'years')::int<>3 or not (r->>'fresh')::boolean then raise exception 'the day %',r; end if;
 if public.couple_day(today+1) is not null then raise exception 'another day'; end if;
 if public.couple_day(today+30) is not null or public.couple_day(today-365) is not null then raise exception 'dates can be looked up'; end if;
 perform public.couple_day_saw(today);
 if (public.couple_day(today)->>'fresh')::boolean then raise exception 'told twice'; end if;
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000f2',true);
 r:=public.couple_day(today);
 if r->>'kind'<>'met' or r->>'years' is not null then raise exception 'years shown to others %',r; end if;
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000f3',true);
 if public.couple_day(today) is not null then raise exception 'told before meeting them'; end if;
 if has_table_privilege('authenticated','public.couple_days','select') or has_function_privilege('anon','public.couple_day(date)','execute') then raise exception 'open to clients'; end if;
end $$;
rollback;
