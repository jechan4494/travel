-- "여기 어때?" (202701050001). Run after all migrations in a disposable database.
begin;
set constraints all immediate;
insert into auth.users(id,email) values
 ('00000000-0000-4000-8000-0000000000a1','chan@example.com'),('00000000-0000-4000-8000-0000000000a2','hyeji@example.com'),
 ('00000000-0000-4000-8000-0000000000a3','outsider@example.com');
create temporary table ctx(trip uuid, place uuid, ask uuid);
grant all on ctx to authenticated;
create function pg_temp.be(n int) returns void language sql as $$
 select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000a'||n,true) $$;
set local role authenticated;
do $$
declare t uuid; code text; place uuid; r jsonb; again jsonb; p jsonb; second uuid;
begin
 perform pg_temp.be(1);
 insert into public.trips(name,country,city,start_date,end_date,timezone)
  values('오사카','일본','오사카',current_date,current_date+3,'Asia/Tokyo') returning id into t;
 place:=(public.trip_action(t,gen_random_uuid(),'spot','{"name":"글리코상","category":"sight","lat":34.66876,"lng":135.50102}')->>'id')::uuid;
 begin perform public.ask_place(t,place); raise exception 'asked with nobody there';
 exception when sqlstate 'PT422' then null; end;
 code:=public.trip_action(t,gen_random_uuid(),'invite','{}')->>'code';
 perform pg_temp.be(2); perform public.redeem_invite(code);
 perform pg_temp.be(1); perform public.answer_join(t,'00000000-0000-4000-8000-0000000000a2',true);

 -- Asking changes nothing yet, tells the mate, and asking again is the same question.
 r:=public.ask_place(t,place,' 잠깐 들르자 ',current_date+1);
 again:=public.ask_place(t,place);
 if again->>'id'<>r->>'id' or (again->>'replayed')::boolean is not true then raise exception 'asked twice: %',again; end if;
 select e into p from jsonb_array_elements(public.trip_snapshot(t)->'places') e where e->>'id'=place::text;
 if p->>'status'<>'wish' then raise exception 'changed before the answer: %',p; end if;
 begin perform public.ask_place(t,place,'',current_date+30); raise exception 'day outside the trip';
 exception when sqlstate 'PT422' then null; end;
 begin perform public.answer_place_ask((r->>'id')::uuid,true); raise exception 'answered my own question';
 exception when insufficient_privilege then null; end;

 perform pg_temp.be(3);
 begin perform public.trip_place_asks(t); raise exception 'outsider read'; exception when insufficient_privilege then null; end;
 begin perform public.ask_place(t,place); raise exception 'outsider asked'; exception when insufficient_privilege then null; end;
 begin perform public.answer_place_ask((r->>'id')::uuid,true); raise exception 'outsider answered'; exception when insufficient_privilege then null; end;
 begin perform 1 from public.place_asks; raise exception 'table is open'; exception when insufficient_privilege then null; end;

 perform pg_temp.be(2);
 if not exists(select from public.notifications where kind='place_asked' and ref_id=place and payload->>'note'='잠깐 들르자') then raise exception 'not told'; end if;
 if public.trip_place_asks(t)#>>'{0,status}'<>'open' then raise exception 'not listed'; end if;
 begin perform public.cancel_place_ask((r->>'id')::uuid); raise exception 'took back someone else''s';
 exception when sqlstate 'PT409' then null; end;
 -- Talking: a comment tells the other one, never its writer.
 perform public.trip_action(t,gen_random_uuid(),'place_comment',jsonb_build_object('saved_id',place,'body','몇 시쯤?'));
 if exists(select from public.notifications where kind='place_comment') then raise exception 'told the writer'; end if;
 -- Yes: it is a stop, on the suggested day.
 if public.answer_place_ask((r->>'id')::uuid,true)->>'status'<>'added' then raise exception 'not added'; end if;
 if (public.answer_place_ask((r->>'id')::uuid,false)->>'replayed')::boolean is not true then raise exception 'answered after the end'; end if;
 select e into p from jsonb_array_elements(public.trip_snapshot(t)->'places') e where e->>'id'=place::text;
 if p->>'status'<>'planned' or p->>'planned_day'<>(current_date+1)::text then raise exception 'not a stop: %',p; end if;
 perform pg_temp.be(1);
 if (select count(*) from public.notifications where kind in ('place_comment','place_answered') and ref_id=place)<>2 then raise exception 'asker not told'; end if;

 -- No: nothing changes, and it can be asked again or taken back.
 second:=(public.trip_action(t,gen_random_uuid(),'spot','{"name":"시장","category":"shop","lat":34.665,"lng":135.506}')->>'id')::uuid;
 r:=public.ask_place(t,second);
 perform pg_temp.be(2);
 if exists(select from public.notifications where kind='place_added' and ref_id=second) then raise exception 'told twice about one place'; end if;
 if public.answer_place_ask((r->>'id')::uuid,false)->>'status'<>'declined' then raise exception 'not declined'; end if;
 select e into p from jsonb_array_elements(public.trip_snapshot(t)->'places') e where e->>'id'=second::text;
 if p->>'status'<>'wish' then raise exception 'declined place changed'; end if;
 perform pg_temp.be(1);
 r:=public.ask_place(t,second);
 if r ? 'replayed' then raise exception 'cannot ask again'; end if;
 perform public.cancel_place_ask((r->>'id')::uuid);
 perform pg_temp.be(2);
 if exists(select from public.notifications where kind='place_asked' and ref_id=second and created_at=now() and read_at is null) then raise exception 'still asked'; end if;
 begin if public.answer_place_ask((r->>'id')::uuid,true)->>'status'<>'cancelled' then raise exception 'answered a question taken back'; end if; end;
end $$;
rollback;
