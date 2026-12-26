-- Quests on the map, together (2026-12-26).
--   * quest_proposals: one member suggests a quest to another. Nothing is assigned until the other person accepts;
--     accepting creates an ordinary together quest for the two of them through trip_action('quest_create'), so the
--     usual checks, proof rules and XP apply unchanged.
--   * stays: the trip's 묵을곳 (a saved place of category 'stay') with check-in/out dates and times, booking number
--     and memo. Readable and writable by members of that trip only, never by friends.
--   * day_summary: what one member did on one trip day (trip time zone), for the "오늘의 모험을 마칠까요?" screen.
begin;

-- ------------------------------------------------------------------------------------------ quest proposals
create table public.quest_proposals(
 id uuid primary key default gen_random_uuid(),
 trip_id uuid not null references public.trips on delete cascade,
 from_user uuid not null references auth.users on delete cascade,
 to_user uuid not null references auth.users on delete cascade,
 draft jsonb not null check(jsonb_typeof(draft)='object' and pg_column_size(draft)<=4096),
 status text not null default 'pending' check(status in ('pending','accepted','declined','cancelled')),
 quest_id uuid,
 created_at timestamptz not null default now(),
 answered_at timestamptz,
 check(from_user<>to_user)
);
create index quest_proposals_trip on public.quest_proposals(trip_id,status);
alter table public.quest_proposals enable row level security;
revoke all on public.quest_proposals from public,anon,authenticated;

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check(kind in ('friend_request','friend_accepted',
 'trip_invite','trip_joined','join_request','place_added','schedule_changed','quest_created','quest_completed','trip_started',
 'trip_ended','quest_proposed','quest_answered'));

create function public.is_member(target uuid, person uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.trip_members where trip_id=target and user_id=person)
$$;
revoke all on function public.is_member(uuid,uuid) from public,anon,authenticated;

-- A suggestion to one mate: only the fields of a quest, checked here, never a reward of the proposer's choosing.
create function public.propose_quest(target uuid, recipient uuid, draft jsonb) returns jsonb language plpgsql
security definer set search_path='' as $$
declare
 actor uuid:=auth.uid(); t public.trips; created uuid; clean jsonb;
 title text:=trim(draft->>'name'); kind text:=coalesce(draft->>'category','free');
 proof text:=coalesce(draft->>'proof','auto'); place uuid:=nullif(draft->>'saved_id','')::uuid;
 planned date:=nullif(draft->>'day','')::date;
begin
 select * into t from public.trips where id=target;
 if not found or not public.is_member(target,actor) then raise insufficient_privilege; end if;
 if recipient is null or recipient=actor or not public.is_member(target,recipient) then
   raise sqlstate 'PT422' using message='recipient'; end if;
 if public.trip_phase(t) in ('COMPLETED','CANCELLED') then raise sqlstate 'PT409' using message='trip closed'; end if;
 if title is null or length(title) not between 1 and 80 then raise sqlstate 'PT422' using message='name'; end if;
 if kind not in ('visit','food','photo','shop','experience','free') or proof not in ('auto','gps','photo','record')
 then raise sqlstate 'PT422' using message='kind'; end if;
 if place is not null and not exists(select from public.saved_places where trip_id=target and id=place) then
   raise sqlstate 'PT422' using message='place'; end if;
 if planned is not null and planned not between t.start_date and t.end_date then raise sqlstate 'PT422' using message='day'; end if;
 if length(coalesce(draft->>'description',''))>2000 then raise sqlstate 'PT422' using message='description'; end if;
 -- The same suggestion again while it waits is the same proposal.
 select x.id into created from public.quest_proposals x where x.trip_id=target and x.from_user=actor and x.to_user=recipient
   and x.status='pending' and x.draft->>'name'=title and x.draft->>'saved_id' is not distinct from place::text;
 if created is not null then return jsonb_build_object('id',created,'replayed',true); end if;
 if (select count(*) from public.quest_proposals where trip_id=target and from_user=actor and status='pending')>=20 then
   raise sqlstate 'PT409' using message='too many proposals'; end if;
 clean:=jsonb_strip_nulls(jsonb_build_object('name',title,'description',coalesce(draft->>'description',''),'category',kind,
   'proof',proof,'saved_id',place,'day',planned));
 insert into public.quest_proposals(trip_id,from_user,to_user,draft) values(target,actor,recipient,clean) returning id into created;
 perform public.notify(recipient,'quest_proposed',actor,target,created,jsonb_build_object('name',title,'category',kind));
 return jsonb_build_object('id',created);
end $$;

-- Proposals waiting for me or sent by me on this trip, and my sent ones answered in the last day (so I hear the answer).
create function public.trip_proposals(target uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
 if not public.is_member(target,me) then raise insufficient_privilege; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'from_user',p.from_user,'to_user',p.to_user,'draft',p.draft,
   'status',p.status,'quest_id',p.quest_id,'created_at',p.created_at,'answered_at',p.answered_at) order by p.created_at)
  from public.quest_proposals p where p.trip_id=target and (p.to_user=me or p.from_user=me)
   and public.is_member(target,p.from_user) and public.is_member(target,p.to_user)
   and (p.status='pending' or (p.from_user=me and p.answered_at>now()-interval '1 day'))),'[]');
end $$;

-- The person asked answers. Yes: a together quest for both of them, created as the person who accepted.
create function public.answer_quest_proposal(proposal uuid, accept boolean) returns jsonb language plpgsql
security definer set search_path='' as $$
declare actor uuid:=auth.uid(); p public.quest_proposals; made jsonb; quest uuid;
begin
 select * into p from public.quest_proposals where id=proposal for update;
 if not found or p.to_user is distinct from actor or not public.is_member(p.trip_id,actor) then raise insufficient_privilege; end if;
 if p.status<>'pending' then return jsonb_build_object('status',p.status,'quest_id',p.quest_id,'replayed',true); end if;
 if accept then
   if not public.is_member(p.trip_id,p.from_user) then raise sqlstate 'PT409' using message='proposer left'; end if;
   made:=public.trip_action(p.trip_id,gen_random_uuid(),'quest_create',p.draft||jsonb_build_object('kind','SUB','priority',3,
     'reward',100,'target','members','assignees',jsonb_build_array(p.from_user,p.to_user),'together',true));
   quest:=(made->>'id')::uuid;
 end if;
 update public.quest_proposals set status=case when accept then 'accepted' else 'declined' end,quest_id=quest,answered_at=now()
  where id=proposal;
 perform public.notify(p.from_user,'quest_answered',actor,p.trip_id,p.id,
   jsonb_build_object('name',p.draft->>'name','accepted',accept));
 return jsonb_build_object('status',case when accept then 'accepted' else 'declined' end,'quest_id',quest);
end $$;

create function public.cancel_quest_proposal(proposal uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
 update public.quest_proposals set status='cancelled',answered_at=now()
  where id=proposal and from_user=actor and status='pending' and public.is_member(trip_id,actor);
 if not found then raise sqlstate 'PT409'; end if;
 return jsonb_build_object('status','cancelled');
end $$;

-- ------------------------------------------------------------------------------------------ stays (묵을곳)
create table public.stays(
 id uuid primary key default gen_random_uuid(),
 trip_id uuid not null references public.trips on delete cascade,
 saved_id uuid not null,
 check_in date, check_out date,
 check_in_time time, check_out_time time,
 booking text check(length(booking)<=300),
 memo text check(length(memo)<=1000),
 created_by uuid references auth.users on delete set null,
 updated_by uuid references auth.users on delete set null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 revision int not null default 1,
 unique(trip_id,saved_id),
 foreign key(trip_id,saved_id) references public.saved_places(trip_id,id) on delete cascade,
 check(check_in is null or check_out is null or check_out>check_in)
);
alter table public.stays enable row level security;
revoke all on public.stays from public,anon,authenticated;

create function public.trip_stays(target uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not public.is_member(target,auth.uid()) then raise insufficient_privilege; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'saved_id',s.saved_id,'check_in',s.check_in,'check_out',s.check_out,
   'check_in_time',to_char(s.check_in_time,'HH24:MI'),'check_out_time',to_char(s.check_out_time,'HH24:MI'),'booking',s.booking,
   'memo',s.memo,'updated_by',s.updated_by,'updated_at',s.updated_at,'revision',s.revision)
   order by s.check_in nulls last,s.created_at) from public.stays s where s.trip_id=target),'[]');
end $$;

-- Create or change the stay at a saved place; the place becomes a 묵을곳. A stale revision is a conflict.
create function public.stay_save(target uuid, changes jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=auth.uid(); t public.trips; s public.stays; place uuid:=(changes->>'saved_id')::uuid;
 day_in date:=nullif(changes->>'check_in','')::date; day_out date:=nullif(changes->>'check_out','')::date;
 time_in time:=nullif(changes->>'check_in_time','')::time; time_out time:=nullif(changes->>'check_out_time','')::time;
begin
 select * into t from public.trips where id=target for update;
 if not found or not public.is_member(target,actor) then raise insufficient_privilege; end if;
 if place is null or not exists(select from public.saved_places where trip_id=target and id=place) then
   raise sqlstate 'PT422' using message='place'; end if;
 if day_in is not null and day_in not between t.start_date and t.end_date
    or day_out is not null and day_out not between t.start_date and t.end_date
    or day_in is not null and day_out is not null and day_out<=day_in then raise sqlstate 'PT422' using message='dates'; end if;
 select * into s from public.stays where trip_id=target and saved_id=place for update;
 if found and changes ? 'revision' and (changes->>'revision')::int is distinct from s.revision then raise sqlstate 'PT409'; end if;
 insert into public.stays as x(trip_id,saved_id,check_in,check_out,check_in_time,check_out_time,booking,memo,created_by,updated_by)
  values(target,place,day_in,day_out,time_in,time_out,nullif(trim(changes->>'booking'),''),nullif(trim(changes->>'memo'),''),actor,actor)
  on conflict(trip_id,saved_id) do update set check_in=excluded.check_in,check_out=excluded.check_out,
   check_in_time=excluded.check_in_time,check_out_time=excluded.check_out_time,booking=excluded.booking,memo=excluded.memo,
   updated_by=actor,updated_at=now(),revision=x.revision+1
  returning * into s;
 update public.saved_places set category='stay' where trip_id=target and id=place and category<>'stay';
 insert into public.trip_activity(id,trip_id,user_id,action) values(gen_random_uuid(),target,actor,'stay');
 perform public.notify_members(target,actor,'place_added',place,jsonb_build_object('name',
   (select coalesce(label,name) from public.saved_places where id=place),'category','stay'));
 return jsonb_build_object('id',s.id,'revision',s.revision);
end $$;

create function public.stay_delete(target uuid, stay uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
 if not public.is_member(target,actor) then raise insufficient_privilege; end if;
 delete from public.stays where trip_id=target and id=stay;
 if not found then raise sqlstate 'PT409'; end if;
 insert into public.trip_activity(id,trip_id,user_id,action) values(gen_random_uuid(),target,actor,'stay');
 return '{}'::jsonb;
end $$;

-- ------------------------------------------------------------------------------------------ one day, summed up
-- My day on the trip, counted in the trip's time zone: places I really arrived at, quests I finished, XP I got,
-- photos anyone on the trip took, and what the trip spent.
create function public.day_summary(target uuid, day date) returns jsonb language plpgsql stable security definer
set search_path='' as $$
declare me uuid:=auth.uid(); t public.trips; zone text;
begin
 select * into t from public.trips where id=target;
 if not found or not public.is_member(target,me) then raise insufficient_privilege; end if;
 zone:=coalesce(nullif(t.timezone,''),'UTC');
 return jsonb_build_object('day',day,
  'places',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'name',coalesce(s.label,s.name)) order by c.created_at)
    from public.checkins c join public.saved_places s on s.trip_id=c.trip_id and s.id=c.saved_id
    where c.trip_id=target and c.user_id=me and not c.simulated and (c.created_at at time zone zone)::date=day),'[]'),
  'quests',coalesce((select jsonb_agg(distinct q.name) from public.quests q where q.trip_id=target and (
    exists(select from public.quest_completions x where x.quest_id=q.id and x.user_id=me and x.reversed_at is null
      and (x.created_at at time zone zone)::date=day)
    or exists(select from public.quest_participants x where x.quest_id=q.id and x.user_id=me and x.done_at is not null
      and (x.done_at at time zone zone)::date=day))),'[]'),
  'xp',(select coalesce(sum(delta),0) from public.xp_transactions where trip_id=target and user_id=me
    and (created_at at time zone zone)::date=day),
  'photos',coalesce((select jsonb_agg(p.path order by p.created_at desc) from (select path,created_at from public.travel_photos
    where trip_id=target and (created_at at time zone zone)::date=day order by created_at desc limit 6) p),'[]'),
  'photo_count',(select count(*) from public.travel_photos where trip_id=target and (created_at at time zone zone)::date=day),
  'spent_krw',(select coalesce(sum(krw),0) from public.expenses where trip_id=target and (created_at at time zone zone)::date=day));
end $$;

revoke all on function public.propose_quest(uuid,uuid,jsonb),public.trip_proposals(uuid),public.answer_quest_proposal(uuid,boolean),
 public.cancel_quest_proposal(uuid),public.trip_stays(uuid),public.stay_save(uuid,jsonb),public.stay_delete(uuid,uuid),
 public.day_summary(uuid,date) from public,anon;
grant execute on function public.propose_quest(uuid,uuid,jsonb),public.trip_proposals(uuid),public.answer_quest_proposal(uuid,boolean),
 public.cancel_quest_proposal(uuid),public.trip_stays(uuid),public.stay_save(uuid,jsonb),public.stay_delete(uuid,uuid),
 public.day_summary(uuid,date) to authenticated;

commit;
