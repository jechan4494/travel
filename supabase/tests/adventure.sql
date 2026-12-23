-- Run after all migrations in a disposable Supabase project.
begin;
insert into auth.users(id) values ('00000000-0000-4000-8000-000000000011'),
 ('00000000-0000-4000-8000-000000000012');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000011',true);
do $$
declare
 t uuid; q uuid; req uuid:=gen_random_uuid(); payload jsonb; s jsonb;
 code text; p uuid; a uuid; b uuid;
begin
 insert into public.trips(name,country,city,start_date,end_date,timezone)
 values('A','B','C',current_date,current_date,'UTC') returning id into t;
 perform public.trip_action(t,gen_random_uuid(),'quest_create',
   '{"name":"A","priority":1,"reward":500,"kind":"MAIN"}');
 q:=(public.trip_snapshot(t)#>>'{quests,0,id}')::uuid;
 -- Every quest needs a proof (202612250001); a place-free one is proven by its record.
 perform public.trip_action(t,gen_random_uuid(),'record',jsonb_build_object('kind','other','together',true,'quest_id',q,'manual',true));
 payload:=jsonb_build_object('id',q,'revision',1,'status','COMPLETED');
 perform public.trip_action(t,req,'quest_status',payload);
 perform public.trip_action(t,req,'quest_status',payload);
 if (public.trip_snapshot(t)->>'xp')::int<>500 then raise exception 'replayed reward'; end if;
 begin
   perform public.trip_action(t,gen_random_uuid(),'quest_status',payload);
   raise exception 'stale edit accepted';
 exception when sqlstate 'PT409' then null;
 end;
 perform public.trip_action(t,gen_random_uuid(),'quest_status',
   jsonb_build_object('id',q,'revision',2,'status','NOT_STARTED'));
 if (public.trip_snapshot(t)->>'xp')::int<>0 then raise exception 'reversal'; end if;
 perform public.trip_action(t,gen_random_uuid(),'quest_status',payload||'{"revision":3}');
 if (public.trip_snapshot(t)->>'xp')::int<>500 then raise exception 'repeat after reversal'; end if;
 perform public.save_place(t,'test-id');
 p:=(public.trip_snapshot(t)#>>'{places,0,id}')::uuid;
 perform public.trip_action(t,gen_random_uuid(),'visit',jsonb_build_object('saved_id',p,'manual',true));
 begin
   perform public.trip_action(t,gen_random_uuid(),'visit',jsonb_build_object('saved_id',p,'manual',true));
   raise exception 'duplicate checkin';
 exception when sqlstate 'PT409' then null;
 end;
 for i in 1..2 loop
   perform public.trip_action(t,gen_random_uuid(),'schedule',
     jsonb_build_object('saved_id',p,'day',current_date,'starts','12:00','minutes',15));
 end loop;
 s:=public.trip_snapshot(t);
 a:=(s#>>'{items,0,id}')::uuid; b:=(s#>>'{items,1,id}')::uuid;
 perform public.trip_action(t,gen_random_uuid(),'reorder',
   jsonb_build_object('day',current_date,'before',array[a,b],'ids',array[b,a]));
 if (public.trip_snapshot(t)#>>'{items,0,id}')::uuid<>b then raise exception 'reorder'; end if;
 code:=public.trip_action(t,gen_random_uuid(),'invite','{}')->>'code';
 update public.trips set city='D' where id=t;
 begin
   update public.trips set start_date=current_date+1,end_date=current_date+2 where id=t;
   raise exception 'schedule outside trip';
 exception when sqlstate 'PT409' then null;
 end;
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000012',true);
 begin
   perform public.trip_snapshot(t); raise exception 'snapshot leaked';
 exception when insufficient_privilege then null;
 end;
 -- Redeeming files a join request; the owner approves it (202612220001, join_requests.sql).
 perform public.redeem_invite(code);
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000011',true);
 perform public.answer_join(t,'00000000-0000-4000-8000-000000000012',true);
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000012',true);
 begin
   perform public.redeem_invite(code); raise exception 'code reused';
 exception when insufficient_privilege then null;
 end;
 begin
   perform public.trip_action(t,gen_random_uuid(),'options','{"budget":100}');
   raise exception 'member changed budget';
 exception when insufficient_privilege then null;
 end;
 perform public.trip_action(t,gen_random_uuid(),'expense',
   '{"category":"A","currency":"KRW","amount":101,"rate":1}');
 if jsonb_array_length(public.trip_snapshot(t)#>'{expenses,0,participants}')<>2 then
   raise exception 'wrong payers'; end if;
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000011',true);
 delete from public.trips where id=t;
end $$;
set constraints all immediate;
rollback;
