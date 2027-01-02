-- Clearing stops one by one, each person for themselves (202701090001). Run after all migrations in a disposable database.
begin;
set constraints all immediate;
insert into auth.users(id,email) values
 ('00000000-0000-4000-8000-0000000000c1','a-c1@example.com'),('00000000-0000-4000-8000-0000000000c2','b-c2@example.com'),
 ('00000000-0000-4000-8000-0000000000c3','c-c3@example.com');
create function pg_temp.me(n int) returns void language sql as $$
 select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000c'||n,true) $$;
-- "name:state" of every stop of a day in plan order, as the person asking sees it.
create function pg_temp.day(t uuid,d date) returns text language sql as $$
 select coalesce(string_agg((select p->>'name' from jsonb_array_elements(s->'places') p where p->>'id'=e->>'saved_id')||':'||(e->>'state'),' ' order by (e->>'position')::int),'')
 from (select public.trip_snapshot(t) s) x, jsonb_array_elements(s->'items') e where (e->>'day')::date=d $$;
create function pg_temp.act(t uuid,op text,p jsonb) returns jsonb language sql as $$ select public.trip_action(t,gen_random_uuid(),op,p) $$;
create function pg_temp.xp(t uuid) returns int language sql as $$
 select (m->>'xp')::int from jsonb_array_elements(public.trip_snapshot(t)->'members') m where m->>'user_id'=current_setting('request.jwt.claim.sub') $$;
set local role authenticated;
do $$
declare t uuid; s jsonb; r jsonb; req uuid:=gen_random_uuid(); d date:=current_date; p uuid[]:='{}'; i uuid[]:='{}'; n text; x int; priv uuid; again uuid; before int;
begin
 perform pg_temp.me(1);
 insert into public.trips(name,country,city,start_date,end_date,timezone) values('클리어','일본','오사카',current_date-1,current_date+3,'UTC') returning id into t;
 foreach n in array array['가','나','다','라'] loop
   p:=p||(pg_temp.act(t,'spot',jsonb_build_object('name',n,'category','sight','lat',34.7,'lng',135.49+cardinality(p)*0.01))->>'id')::uuid;
   -- No time and no length yet.
   i:=i||(pg_temp.act(t,'schedule',jsonb_build_object('day',d,'saved_id',p[cardinality(p)],'once',true))->>'id')::uuid;
 end loop;
 reset role; insert into public.trip_members(trip_id,user_id) values(t,'00000000-0000-4000-8000-0000000000c2'); set local role authenticated;
 perform pg_temp.me(2);

 -- A. four undecided stops in the order they were added.
 if pg_temp.day(t,d)<>'가:open 나:open 다:open 라:open' then raise exception 'start: %',pg_temp.day(t,d); end if;
 s:=public.trip_snapshot(t);
 if s#>>'{items,0,starts}' is not null or s#>'{mine,style}'<>'null' or s#>'{mine,days}'<>'{}' then raise exception 'undecided: %',s->'mine'; end if;

 -- B, I. one person clears the first stop: the other's map, plan and XP stay as they were.
 perform pg_temp.me(1); before:=pg_temp.xp(t);
 perform pg_temp.act(t,'mine',jsonb_build_object('id',i[1]));
 if public.trip_snapshot(t)#>>'{mine,current}'<>i[1]::text then raise exception 'heading'; end if;
 r:=public.trip_action(t,req,'stop',jsonb_build_object('id',i[1],'status','done'));
 if (r->>'delta')::int<>30 or (r->>'verified')::boolean then raise exception 'first arrival: %',r; end if;
 if public.trip_action(t,req,'stop',jsonb_build_object('id',i[1],'status','done'))->>'replayed'<>'true' then raise exception 'sent twice counted twice'; end if;
 if pg_temp.day(t,d)<>'가:done 나:open 다:open 라:open' or pg_temp.xp(t)<>before+30 then raise exception 'mine: % %',pg_temp.day(t,d),pg_temp.xp(t); end if;
 s:=public.trip_snapshot(t);
 if s#>>'{mine,current}' is not null or s#>>'{items,0,done_at}' is null or s#>>'{items,0,position}'<>'1' or s#>>'{items,0,id}'<>i[1]::text then raise exception 'after clearing: %',s->'items'->0; end if;
 perform pg_temp.me(2);
 if pg_temp.day(t,d)<>'가:open 나:open 다:open 라:open' or pg_temp.xp(t)<>0 then raise exception 'theirs: %',pg_temp.day(t,d); end if;
 if public.trip_snapshot(t)#>'{items,0,done_by}'<>jsonb_build_array('00000000-0000-4000-8000-0000000000c1') then raise exception 'who cleared it'; end if;

 -- D. undone and done again: back in its place, and never paid twice.
 perform pg_temp.me(1);
 perform pg_temp.act(t,'stop',jsonb_build_object('id',i[1],'status','open'));
 if pg_temp.day(t,d)<>'가:open 나:open 다:open 라:open' then raise exception 'undone'; end if;
 r:=pg_temp.act(t,'stop',jsonb_build_object('id',i[1],'status','done'));
 if r ? 'delta' or pg_temp.xp(t)<>before+30 then raise exception 'paid twice: %',r; end if;

 -- C, E. out of order, skipped and brought back.
 perform pg_temp.act(t,'stop',jsonb_build_object('id',i[3],'status','done'));
 x:=pg_temp.xp(t);
 perform pg_temp.act(t,'stop',jsonb_build_object('id',i[2],'status','skipped'));
 if pg_temp.day(t,d)<>'가:done 나:skipped 다:done 라:open' or pg_temp.xp(t)<>x then raise exception 'skip: %',pg_temp.day(t,d); end if;
 begin perform pg_temp.act(t,'mine',jsonb_build_object('id',i[2])); raise exception 'heading for a skipped stop';
 exception when sqlstate 'PT409' then null; end;
 perform pg_temp.act(t,'stop',jsonb_build_object('id',i[2],'status','open'));
 begin perform pg_temp.act(t,'stop',jsonb_build_object('id',i[2],'status','maybe')); raise exception 'unknown status';
 exception when sqlstate 'PT422' then null; end;

 -- J. a completion that waited keeps its own time; a time that cannot be is not believed.
 perform pg_temp.act(t,'stop',jsonb_build_object('id',i[2],'status','done','at',now()-interval '2 hours'));
 perform pg_temp.act(t,'stop',jsonb_build_object('id',i[4],'status','done','at',now()+interval '2 hours'));
 s:=public.trip_snapshot(t)->'items';
 if (s#>>'{1,done_at}')::timestamptz<>now()-interval '2 hours' or (s#>>'{3,done_at}')::timestamptz<>now() then raise exception 'when: % %',s#>>'{1,done_at}',s#>>'{3,done_at}'; end if;

 -- K. once finds the stop that is there, asking for another visit makes its own, and next goes before what is left.
 r:=pg_temp.act(t,'schedule',jsonb_build_object('day',d,'saved_id',p[1],'once',true));
 if r->>'id'<>i[1]::text or r->>'existing'<>'true' then raise exception 'doubled: %',r; end if;
 perform pg_temp.me(2);
 again:=(pg_temp.act(t,'schedule',jsonb_build_object('day',d,'saved_id',p[1]))->>'id')::uuid;
 perform pg_temp.act(t,'stop',jsonb_build_object('id',i[1],'status','done'));
 if pg_temp.day(t,d)<>'가:done 나:open 다:open 라:open 가:open' then raise exception 'revisit: %',pg_temp.day(t,d); end if;
 perform pg_temp.act(t,'schedule',jsonb_build_object('day',d,'saved_id',p[4],'at','next'));
 perform pg_temp.act(t,'schedule',jsonb_build_object('day',d,'saved_id',p[3],'after',i[2]));
 if pg_temp.day(t,d)<>'가:done 라:open 나:open 다:open 다:open 라:open 가:open' then raise exception 'placed: %',pg_temp.day(t,d); end if;

 -- Private stops: seen, counted and moved by their owner only, and nobody is told.
 reset role; delete from public.notifications; set local role authenticated;
 priv:=(pg_temp.act(t,'schedule',jsonb_build_object('day',d+1,'saved_id',p[2],'private',true,'starts','10:00','minutes',30))->>'id')::uuid;
 again:=(pg_temp.act(t,'schedule',jsonb_build_object('day',d+1,'saved_id',p[1]))->>'id')::uuid;
 if pg_temp.day(t,d+1)<>'나:open 가:open' then raise exception 'own private: %',pg_temp.day(t,d+1); end if;
 perform pg_temp.me(1);
 if jsonb_array_length(public.my_notifications())<>1 then raise exception 'told about a private stop: %',public.my_notifications(); end if;
 if pg_temp.day(t,d+1)<>'가:open' then raise exception 'private leaked: %',pg_temp.day(t,d+1); end if;
 begin perform pg_temp.act(t,'stop',jsonb_build_object('id',priv,'status','done')); raise exception 'cleared a private stop of someone else';
 exception when insufficient_privilege then null; end;
 begin perform pg_temp.act(t,'item_delete',jsonb_build_object('id',priv)); raise exception 'deleted a private stop of someone else';
 exception when insufficient_privilege then null; end;
 begin perform public.item_plan(t,priv,jsonb_build_object('request_id',gen_random_uuid(),'revision',1,'fixed',true)); raise exception 'booked a private stop of someone else';
 exception when insufficient_privilege then null; end;
 x:=(pg_temp.act(t,'schedule',jsonb_build_object('day',d+1,'saved_id',p[3]))->>'id' is not null)::int;
 select array_agg((e->>'id')::uuid order by (e->>'position')::int) into i from jsonb_array_elements(public.trip_snapshot(t)->'items') e where (e->>'day')::date=d+1;
 perform pg_temp.act(t,'reorder',jsonb_build_object('day',d+1,'before',to_jsonb(i),'ids',jsonb_build_array(i[2],i[1])));
 if pg_temp.day(t,d+1)<>'다:open 가:open' then raise exception 'reorder around a hidden stop: %',pg_temp.day(t,d+1); end if;
 perform pg_temp.me(2);
 if pg_temp.day(t,d+1)<>'나:open 다:open 가:open' then raise exception 'hidden stop moved: %',pg_temp.day(t,d+1); end if;
 perform pg_temp.act(t,'item_edit',jsonb_build_object('id',priv,'revision',1,'starts',null,'travel','walk','share',true));
 perform pg_temp.me(1);
 if pg_temp.day(t,d+1)<>'나:open 다:open 가:open' then raise exception 'shared now: %',pg_temp.day(t,d+1); end if;
 if (select e->'starts' from jsonb_array_elements(public.trip_snapshot(t)->'items') e where e->>'id'=priv::text)<>'null' then raise exception 'time still decided'; end if;

 -- G. style and the day are mine, and change nothing else.
 perform pg_temp.act(t,'mine','{"style":"free"}'); perform pg_temp.act(t,'mine',jsonb_build_object('day',d,'mark','started'));
 perform pg_temp.act(t,'mine',jsonb_build_object('day',d,'mark','ended')); perform pg_temp.act(t,'mine',jsonb_build_object('day',d,'mark','resumed'));
 s:=public.trip_snapshot(t)->'mine';
 if s->>'style'<>'free' or s->'days'->(d::text)<>'{"briefed":true,"started":true,"ended":false}' then raise exception 'mine: %',s; end if;
 begin perform pg_temp.act(t,'mine','{"style":"lazy"}'); raise exception 'unknown style'; exception when check_violation then null; end;
 perform pg_temp.me(2);
 if public.trip_snapshot(t)#>'{mine,style}'<>'null' or public.trip_snapshot(t)#>'{mine,days}'<>'{}' then raise exception 'their own state'; end if;

 -- O. a mate deletes the stop: what the other person has done and earned stays.
 perform pg_temp.me(1); x:=pg_temp.xp(t); before:=jsonb_array_length(public.trip_snapshot(t)->'visits');
 perform pg_temp.me(2); perform pg_temp.act(t,'item_delete',jsonb_build_object('id',(select e->>'id' from jsonb_array_elements(public.trip_snapshot(t)->'items') e where (e->>'day')::date=d order by (e->>'position')::int limit 1)));
 perform pg_temp.me(1);
 if pg_temp.xp(t)<>x or jsonb_array_length(public.trip_snapshot(t)->'visits')<>before then raise exception 'deleting a stop took something away'; end if;
 reset role;
 if (select count(*) from public.stop_states where trip_id=t and status='done' and not exists(select from public.itinerary_items i where i.id=item_id))<>2 then raise exception 'record of the deleted stop is gone'; end if;
 set local role authenticated;

 perform pg_temp.me(3);
 begin perform pg_temp.act(t,'mine','{"style":"free"}'); raise exception 'a stranger has a style'; exception when insufficient_privilege then null; end;
 begin perform 1 from public.stop_states; raise exception 'table readable'; exception when insufficient_privilege then null; end;
end $$;
rollback;
