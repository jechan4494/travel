-- "여기 어때?" (2027-01-05): one member asks the others whether to stop at a saved place.
--   * place_asks / place_ask_answers: nothing changes until a mate says yes; the first yes makes the place a stop
--     (saved_places.status 'planned', and the suggested day when it has none). When everyone said no it is declined.
--   * Talking it over uses the place's comments, which now tell the other members.
--   * Members of that trip only, through the functions below; the tables themselves are closed.
begin;

create table public.place_asks(
 id uuid primary key default gen_random_uuid(),
 trip_id uuid not null,
 saved_id uuid not null,
 from_user uuid not null references auth.users on delete cascade,
 note text not null default '' check(length(note)<=200),
 day date,
 status text not null default 'open' check(status in ('open','added','declined','cancelled')),
 created_at timestamptz not null default now(),
 closed_at timestamptz,
 foreign key(trip_id,saved_id) references public.saved_places(trip_id,id) on delete cascade
);
create index place_asks_trip on public.place_asks(trip_id,created_at);
create unique index place_asks_open on public.place_asks(saved_id) where status='open';
create table public.place_ask_answers(
 ask_id uuid not null references public.place_asks on delete cascade,
 user_id uuid not null references auth.users on delete cascade,
 yes boolean not null,
 created_at timestamptz not null default now(),
 primary key(ask_id,user_id)
);
alter table public.place_asks enable row level security;
alter table public.place_ask_answers enable row level security;
revoke all on public.place_asks,public.place_ask_answers from public,anon,authenticated;

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check(kind in ('friend_request','friend_accepted',
 'trip_invite','trip_joined','join_request','place_added','schedule_changed','quest_created','quest_completed','trip_started',
 'trip_ended','quest_proposed','quest_answered','place_asked','place_answered','place_comment'));

create function public.ask_place(target uuid, place uuid, note text default '', day date default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); t public.trips; spot public.saved_places; said text:=trim(coalesce(note,'')); created uuid; asker uuid;
begin
 select * into t from public.trips where id=target;
 if not found or not public.is_member(target,actor) then raise insufficient_privilege; end if;
 if public.trip_phase(t) in ('COMPLETED','CANCELLED') then raise sqlstate 'PT409' using message='trip closed'; end if;
 if length(said)>200 then raise sqlstate 'PT422' using message='note'; end if;
 if day is not null and day not between t.start_date and t.end_date then raise sqlstate 'PT422' using message='day'; end if;
 if not exists(select from public.trip_members where trip_id=target and user_id<>actor) then
   raise sqlstate 'PT422' using message='alone'; end if;
 -- Locked: two phones asking about the same place at once make one question.
 select * into spot from public.saved_places where trip_id=target and id=place for update;
 if not found then raise sqlstate 'PT422' using message='place'; end if;
 select a.id,a.from_user into created,asker from public.place_asks a where a.saved_id=place and a.status='open';
 if created is not null then return jsonb_build_object('id',created,'from_user',asker,'replayed',true); end if;
 if (select count(*) from public.place_asks where trip_id=target and from_user=actor and status='open')>=20 then
   raise sqlstate 'PT409' using message='too many asks'; end if;
 insert into public.place_asks(trip_id,saved_id,from_user,note,day) values(target,place,actor,said,day) returning id into created;
 -- Saving the place a moment ago and asking about it is one piece of news.
 delete from public.notifications where trip_id=target and kind='place_added' and ref_id=place and actor_id=actor
   and read_at is null and created_at>now()-interval '2 minutes';
 perform public.notify_members(target,actor,'place_asked',place,jsonb_build_object('name',coalesce(spot.label,spot.name),'note',said));
 insert into public.trip_activity(id,trip_id,user_id,action) values(gen_random_uuid(),target,actor,'place_ask');
 return jsonb_build_object('id',created,'from_user',actor);
end $$;

-- Open questions, and those closed in the last two weeks (so the one who asked hears the answer later too).
create function public.trip_place_asks(target uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not public.is_member(target,auth.uid()) then raise insufficient_privilege; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'saved_id',a.saved_id,'from_user',a.from_user,'note',a.note,
   'day',a.day,'status',a.status,'created_at',a.created_at,'closed_at',a.closed_at,
   'answers',coalesce((select jsonb_agg(jsonb_build_object('user_id',r.user_id,'yes',r.yes,'created_at',r.created_at) order by r.created_at)
     from public.place_ask_answers r where r.ask_id=a.id),'[]')) order by a.created_at)
  from public.place_asks a where a.trip_id=target and a.status<>'cancelled'
   and (a.status='open' or a.closed_at>now()-interval '14 days')),'[]');
end $$;

create function public.answer_place_ask(ask uuid, yes boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); a public.place_asks; t public.trips; spot public.saved_places; result text:='open';
begin
 select * into a from public.place_asks where id=ask for update;
 if not found or a.from_user=actor or not public.is_member(a.trip_id,actor) then raise insufficient_privilege; end if;
 if a.status<>'open' then return jsonb_build_object('status',a.status,'replayed',true); end if;
 if yes is null then raise sqlstate 'PT422'; end if;
 select * into t from public.trips where id=a.trip_id;
 if public.trip_phase(t) in ('COMPLETED','CANCELLED') then raise sqlstate 'PT409' using message='trip closed'; end if;
 insert into public.place_ask_answers(ask_id,user_id,yes) values(ask,actor,yes)
  on conflict(ask_id,user_id) do update set yes=excluded.yes,created_at=now();
 if yes then
   result:='added';
   -- A place already visited or on the way keeps its status.
   update public.saved_places s set status=case when s.status in ('wish','held') then 'planned' else s.status end,
     planned_day=coalesce(s.planned_day,case when a.day between t.start_date and t.end_date then a.day end),
     updated_by=actor,updated_at=now(),revision=s.revision+1 where s.id=a.saved_id;
 elsif not exists(select from public.trip_members m where m.trip_id=a.trip_id and m.user_id<>a.from_user
     and not exists(select from public.place_ask_answers r where r.ask_id=ask and r.user_id=m.user_id and not r.yes)) then
   result:='declined';
 end if;
 if result<>'open' then update public.place_asks set status=result,closed_at=now() where id=ask; end if;
 select * into spot from public.saved_places where id=a.saved_id;
 if public.is_member(a.trip_id,a.from_user) then
   perform public.notify(a.from_user,'place_answered',actor,a.trip_id,a.saved_id,
     jsonb_build_object('name',coalesce(spot.label,spot.name),'accepted',yes));
 end if;
 insert into public.trip_activity(id,trip_id,user_id,action) values(gen_random_uuid(),a.trip_id,actor,'place_ask');
 return jsonb_build_object('status',result);
end $$;

create function public.cancel_place_ask(ask uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); a public.place_asks;
begin
 update public.place_asks set status='cancelled',closed_at=now()
  where id=ask and from_user=actor and status='open' and public.is_member(trip_id,actor) returning * into a;
 if not found then raise sqlstate 'PT409'; end if;
 -- Nobody should be asked about it any more.
 delete from public.notifications where trip_id=a.trip_id and kind='place_asked' and ref_id=a.saved_id and actor_id=actor and read_at is null;
 insert into public.trip_activity(id,trip_id,user_id,action) values(gen_random_uuid(),a.trip_id,actor,'place_ask');
 return jsonb_build_object('status','cancelled');
end $$;

create function public.place_comment_notice() returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform public.notify_members(new.trip_id,new.user_id,'place_comment',new.saved_id,jsonb_build_object(
   'name',(select coalesce(label,name) from public.saved_places where id=new.saved_id),'note',left(new.body,120)));
 return new;
end $$;
create trigger place_comment_notice after insert on public.place_comments for each row execute function public.place_comment_notice();

revoke all on function public.ask_place(uuid,uuid,text,date),public.trip_place_asks(uuid),public.answer_place_ask(uuid,boolean),
 public.cancel_place_ask(uuid),public.place_comment_notice() from public,anon,authenticated;
grant execute on function public.ask_place(uuid,uuid,text,date),public.trip_place_asks(uuid),public.answer_place_ask(uuid,boolean),
 public.cancel_place_ask(uuid) to authenticated;
commit;
