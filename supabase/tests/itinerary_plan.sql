-- Booked stops and moving a stop to another day (202612290001). Run after all migrations in a disposable database.
begin;
set constraints all immediate;
insert into auth.users(id,email) values
 ('00000000-0000-4000-8000-000000000081','chan81@example.com'),
 ('00000000-0000-4000-8000-000000000083','stranger83@example.com');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000081',true);
do $$
declare t uuid; place uuid; a uuid; b uuid; c uuid; r jsonb; req uuid:=gen_random_uuid(); s jsonb;
begin
 insert into public.trips(name,country,city,start_date,end_date,timezone)
  values('일정','일본','오사카',current_date,current_date+2,'Asia/Tokyo') returning id into t;
 place:=(public.trip_action(t,gen_random_uuid(),'spot','{"name":"우메다","category":"sight","lat":34.7,"lng":135.49}')->>'id')::uuid;
 a:=(public.trip_action(t,gen_random_uuid(),'schedule',jsonb_build_object('day',current_date,'starts','10:00','minutes',60,'saved_id',place))->>'id')::uuid;
 b:=(public.trip_action(t,gen_random_uuid(),'schedule',jsonb_build_object('day',current_date,'starts','11:00','minutes',60,'saved_id',place))->>'id')::uuid;
 c:=(public.trip_action(t,gen_random_uuid(),'schedule',jsonb_build_object('day',current_date+1,'starts','09:00','minutes',60,'saved_id',place))->>'id')::uuid;

 r:=public.item_plan(t,a,jsonb_build_object('request_id',req,'revision',1,'fixed',true));
 if (r->>'revision')::int<>2 then raise exception 'fixed: %',r; end if;
 if public.item_plan(t,a,jsonb_build_object('request_id',req,'revision',1,'fixed',true))->>'replayed'<>'true' then raise exception 'sent twice counted twice'; end if;
 begin perform public.item_plan(t,a,jsonb_build_object('request_id',gen_random_uuid(),'revision',1,'fixed',false)); raise exception 'stale revision accepted';
 exception when sqlstate 'PT409' then null; end;
 begin perform public.item_plan(t,a,jsonb_build_object('request_id',gen_random_uuid(),'revision',2,'day',current_date+9)); raise exception 'day outside the trip';
 exception when sqlstate 'PT422' then null; end;

 perform public.item_plan(t,a,jsonb_build_object('request_id',gen_random_uuid(),'revision',2,'day',current_date+1));
 s:=public.trip_snapshot(t)->'items';
 if (select string_agg(e->>'id',',' order by e->>'day',(e->>'position')::int) from jsonb_array_elements(s) e) <> concat_ws(',',b,c,a) then raise exception 'order after moving: %',s; end if;
 if (select e->>'fixed' from jsonb_array_elements(s) e where e->>'id'=a::text)<>'true' then raise exception 'moving lost the booking'; end if;
 perform public.trip_action(t,gen_random_uuid(),'reorder',jsonb_build_object('day',current_date+1,'before',jsonb_build_array(c,a),'ids',jsonb_build_array(a,c)));

 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000083',true);
 begin perform public.item_plan(t,a,jsonb_build_object('request_id',gen_random_uuid(),'revision',4,'fixed',false)); raise exception 'a stranger changed the plan';
 exception when insufficient_privilege then null; end;
end $$;
rollback;
