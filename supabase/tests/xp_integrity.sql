-- XP that cannot be made up (202701010001): worth, undo, verification, daily visits and closed trips.
-- Run after all migrations in a disposable database.
begin;
insert into auth.users(id) values ('00000000-0000-4000-8000-000000000071'),('00000000-0000-4000-8000-000000000072');
create function pg_temp.me(u int) returns void language sql as $$
 select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000'||u,true) $$;
create function pg_temp.act(t uuid, op text, p jsonb) returns jsonb language sql as $$
 select public.trip_action(t,gen_random_uuid(),op,p) $$;
create function pg_temp.xp(t uuid, u int) returns int language sql as $$
 select (m->>'xp')::int from jsonb_array_elements(public.trip_snapshot(t)->'members') m
 where m->>'user_id'='00000000-0000-4000-8000-0000000000'||u $$;
-- A place-free quest with its record, ready to complete.
create function pg_temp.quest(t uuid, reward int, kind text default 'SUB') returns uuid language plpgsql as $$
declare q uuid;
begin
 q:=(pg_temp.act(t,'quest_create',jsonb_build_object('name','q','kind',kind,'priority',3,'reward',reward,'proof','record'))->>'id')::uuid;
 perform pg_temp.act(t,'record',jsonb_build_object('kind','other','together',false,'quest_id',q));
 return q;
end $$;
do $$
declare t uuid; old uuid; q uuid; p uuid; r jsonb; before int; n int;
begin
 perform pg_temp.me(71);
 insert into public.trips(owner_id,name,country,city,start_date,end_date,timezone)
  values('00000000-0000-4000-8000-000000000071','t','일본','오사카',current_date-1,current_date+3,'UTC') returning id into t;
 insert into public.trip_members(trip_id,user_id) values(t,'00000000-0000-4000-8000-000000000072');

 -- Worth: whatever the request says.
 for r in select * from jsonb_array_elements('[["SUB",10000,100],["MAIN",10000,200],["HIDDEN",10000,80],["SUB",40,40]]') loop
   q:=pg_temp.quest(t,(r->>1)::int,r->>0);
   n:=(pg_temp.act(t,'quest_status',jsonb_build_object('id',q,'revision',1,'status','COMPLETED'))->>'delta')::int;
   if n<>(r->>2)::int then raise exception 'worth % paid %',r,n; end if;
 end loop;
 q:=pg_temp.quest(t,50);
 perform pg_temp.act(t,'quest_edit',jsonb_build_object('id',q,'revision',1,'name','q','kind','SUB','priority',3,'reward',9999));
 if (select reward from public.quests where id=q)<>100 then raise exception 'edited worth'; end if;

 -- Undo by the mate: taken from the one who got it, and doing it over earns it once.
 before:=pg_temp.xp(t,71); q:=pg_temp.quest(t,100); n:=1;
 for i in 1..2 loop
   perform pg_temp.me(71);
   perform pg_temp.act(t,'quest_status',jsonb_build_object('id',q,'revision',n,'status','COMPLETED')); n:=n+1;
   perform pg_temp.me(72);
   r:=pg_temp.act(t,'quest_status',jsonb_build_object('id',q,'revision',n,'status','NOT_STARTED')); n:=n+1;
   if r ? 'delta' then raise exception 'the mate was charged: %',r; end if;
 end loop;
 if pg_temp.xp(t,71)<>before or pg_temp.xp(t,72)<>0 then raise exception 'undo: % %',pg_temp.xp(t,71),pg_temp.xp(t,72); end if;

 -- A record cannot verify an arrival, whatever it claims; a real visit still can, and pays once in all.
 perform pg_temp.me(71);
 p:=(pg_temp.act(t,'spot','{"name":"far","category":"sight","lat":-33.8,"lng":151.2}')->>'id')::uuid;
 r:=pg_temp.act(t,'record',jsonb_build_object('kind','other','together',false,'saved_id',p,'manual',false));
 if (r->>'delta')::int<>30 or not (select manual from public.checkins where saved_id=p) then raise exception 'record verified: %',r; end if;
 r:=pg_temp.act(t,'visit',jsonb_build_object('saved_id',p,'manual',false,'gps','{"lat":-33.8,"lng":151.2,"accuracy":10}'::jsonb));
 if not (r->>'verified')::boolean or r ? 'delta' then raise exception 'upgrade: %',r; end if;

 -- Visits without GPS: five pay (the upgraded one above is verified now). With GPS: ten in all.
 before:=pg_temp.xp(t,72); perform pg_temp.me(72);
 for i in 1..8 loop
   p:=(pg_temp.act(t,'spot',jsonb_build_object('name','m'||i,'category','food','lat',1,'lng',i))->>'id')::uuid;
   perform pg_temp.act(t,'visit',jsonb_build_object('saved_id',p,'manual',true));
 end loop;
 if pg_temp.xp(t,72)-before<>150 then raise exception 'manual visits: %',pg_temp.xp(t,72)-before; end if;
 for i in 1..8 loop
   p:=(pg_temp.act(t,'spot',jsonb_build_object('name','g'||i,'category','food','lat',2,'lng',i))->>'id')::uuid;
   perform pg_temp.act(t,'visit',jsonb_build_object('saved_id',p,'manual',false,'gps',jsonb_build_object('lat',2,'lng',i,'accuracy',5)));
 end loop;
 if pg_temp.xp(t,72)-before<>300 then raise exception 'visits a day: %',pg_temp.xp(t,72)-before; end if;
 if (select count(*) from public.checkins where trip_id=t and user_id='00000000-0000-4000-8000-000000000072')<>16 then
   raise exception 'a stamp was refused'; end if;

 -- Ended by hand: what was there before still pays (late notes), a quest made afterwards does not.
 perform pg_temp.me(71); q:=pg_temp.quest(t,100);
 update public.quests set created_at=now()-interval '1 hour' where id=q;
 perform public.set_trip_status(t,'COMPLETED');
 if (pg_temp.act(t,'quest_status',jsonb_build_object('id',q,'revision',1,'status','COMPLETED'))->>'delta')::int is distinct from 100 then
   raise exception 'late note'; end if;
 q:=pg_temp.quest(t,100);
 if pg_temp.act(t,'quest_status',jsonb_build_object('id',q,'revision',1,'status','COMPLETED')) ? 'delta' then raise exception 'paid after the end'; end if;
 -- Its destination and dates are fixed; its name is not; it can be planned again for a week.
 begin update public.trips set city='산티아고' where id=t; raise exception 'moved'; exception when sqlstate 'PT409' then null; end;
 begin update public.trips set end_date=end_date+1 where id=t; raise exception 'longer'; exception when sqlstate 'PT409' then null; end;
 update public.trips set name='이름' where id=t;
 perform public.set_trip_status(t,'PLANNING');
 if (select closed_at from public.trips where id=t) is not null then raise exception 'still closed'; end if;
 update public.trips set city='교토' where id=t;
 perform public.set_trip_status(t,'CANCELLED');
 q:=pg_temp.quest(t,100);
 if pg_temp.act(t,'quest_status',jsonb_build_object('id',q,'revision',1,'status','COMPLETED')) ? 'delta' then raise exception 'cancelled trip paid'; end if;

 -- Ended by its dates, long ago: nothing pays and it stays closed; extended by a day in time, it goes on.
 insert into public.trips(owner_id,name,country,city,start_date,end_date,timezone)
  values('00000000-0000-4000-8000-000000000071','o','일본','오사카',current_date-20,current_date-10,'UTC') returning id into old;
 p:=(pg_temp.act(old,'spot','{"name":"x","category":"food","lat":1,"lng":1}')->>'id')::uuid;
 if pg_temp.act(old,'visit',jsonb_build_object('saved_id',p,'manual',true)) ? 'delta' then raise exception 'old trip paid'; end if;
 perform public.set_trip_status(old,'COMPLETED');
 begin perform public.set_trip_status(old,'ACTIVE'); raise exception 'reopened'; exception when sqlstate 'PT409' then null; end;
 insert into public.trips(owner_id,name,country,city,start_date,end_date,timezone)
  values('00000000-0000-4000-8000-000000000071','e','일본','오사카',current_date-3,current_date-1,'UTC') returning id into old;
 update public.trips set end_date=current_date+1 where id=old;
 if public.trip_phase_of(old)<>'ACTIVE' then raise exception 'extension'; end if;
end $$;
rollback;
