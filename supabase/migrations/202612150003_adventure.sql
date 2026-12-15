begin;
alter table public.saved_places add unique(trip_id,id),
  add column label text check(length(label) between 1 and 80),
  add column favorite boolean not null default false;
alter table public.trip_members add column nickname text check(length(nickname) between 1 and 40);
create table public.trip_invites(
 id uuid primary key default gen_random_uuid(), trip_id uuid not null references public.trips on delete cascade,
 code_hash bytea not null unique, expires_at timestamptz not null default now()+interval '24 hours',
 created_at timestamptz not null default now()
);
create index invites_trip on public.trip_invites(trip_id);
create table public.quests(
 id uuid primary key default gen_random_uuid(), trip_id uuid not null references public.trips on delete cascade,
 name text not null check(length(trim(name)) between 1 and 80), description text check(length(description)<=2000),
 kind text not null check(kind in ('MAIN','SUB','HIDDEN')), priority int not null check(priority between 1 and 5),
 due date, reward int not null check(reward between 1 and 10000), saved_id uuid,
 status text not null default 'NOT_STARTED' check(status in ('NOT_STARTED','IN_PROGRESS','COMPLETED','SKIPPED')),
 revision int not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(trip_id,id), foreign key(trip_id,saved_id) references public.saved_places(trip_id,id) on delete set null (saved_id)
);
create table public.quest_completions(
 id uuid primary key default gen_random_uuid(), trip_id uuid not null, quest_id uuid not null,
 user_id uuid not null, created_at timestamptz not null default now(), reversed_at timestamptz,
 foreign key(trip_id,quest_id) references public.quests(trip_id,id) on delete cascade
);
create unique index one_completion on public.quest_completions(trip_id,quest_id) where reversed_at is null;
create table public.xp_transactions(
 id uuid primary key default gen_random_uuid(), trip_id uuid not null references public.trips on delete cascade,
 user_id uuid not null, completion_id uuid not null, delta int not null check(delta<>0),
 created_at timestamptz not null default now(), unique(completion_id,delta)
);
create index xp_by_trip on public.xp_transactions(trip_id);
create table public.checkins(
 id uuid primary key default gen_random_uuid(), trip_id uuid not null references public.trips on delete cascade, saved_id uuid not null, user_id uuid not null,
 manual boolean not null, memo text check(length(memo)<=2000), created_at timestamptz not null default now(),
 unique(trip_id,saved_id,user_id), foreign key(trip_id,saved_id) references public.saved_places(trip_id,id) on delete no action deferrable initially deferred
);
create table public.achievements(
 id uuid primary key default gen_random_uuid(), name text not null unique, metric text not null check(metric in ('visit','quest')),
 threshold int not null check(threshold>0)
);
insert into public.achievements(name,metric,threshold) values
 ('첫 발걸음','visit',1),('탐험가','visit',5),('첫 달성','quest',1),('도전가','quest',10);
create table public.user_achievements(
 id uuid primary key default gen_random_uuid(), trip_id uuid not null references public.trips on delete cascade,
 user_id uuid not null, badge uuid not null references public.achievements, created_at timestamptz not null default now(),
 unique(trip_id,user_id,badge)
);
create table public.itineraries(
 id uuid primary key default gen_random_uuid(), trip_id uuid not null references public.trips on delete cascade,
 day date not null, created_at timestamptz not null default now(), unique(trip_id,day), unique(trip_id,id)
);
create table public.itinerary_items(
 id uuid primary key default gen_random_uuid(), trip_id uuid not null, itinerary_id uuid not null, saved_id uuid not null,
 position int not null, starts time not null, minutes int not null check(minutes between 1 and 1440),
 memo text check(length(memo)<=2000), done boolean not null default false, created_at timestamptz not null default now(),
 foreign key(trip_id,itinerary_id) references public.itineraries(trip_id,id) on delete cascade,
 foreign key(trip_id,saved_id) references public.saved_places(trip_id,id) on delete no action deferrable initially deferred,
 unique(itinerary_id,position) deferrable initially deferred
);
create index items_trip on public.itinerary_items(trip_id);
create table public.travel_notes(
 id uuid primary key default gen_random_uuid(), trip_id uuid not null references public.trips on delete cascade,
 user_id uuid not null, body text not null check(length(trim(body)) between 1 and 5000), created_at timestamptz not null default now()
);
create index notes_trip on public.travel_notes(trip_id);
create table public.travel_photos(
 id uuid primary key default gen_random_uuid(), trip_id uuid not null references public.trips on delete cascade,
 user_id uuid not null, path text not null unique, saved_id uuid, cover boolean not null,
 created_at timestamptz not null default now(),
 foreign key(trip_id,saved_id) references public.saved_places(trip_id,id) on delete set null (saved_id)
);
create index photos_trip on public.travel_photos(trip_id);
create unique index one_cover on public.travel_photos(trip_id) where cover;
create table public.trip_options(
 trip_id uuid primary key references public.trips on delete cascade,
 budget bigint not null default 0 check(budget between 0 and 1000000000000),
 radius int not null default 100 check(radius between 20 and 500)
);
create table public.expenses(
 id uuid primary key default gen_random_uuid(), trip_id uuid not null references public.trips on delete cascade,
 user_id uuid not null, category text not null check(length(trim(category)) between 1 and 40),
 amount numeric(15,3) not null check(amount>0), currency text not null check(currency ~ '^[A-Z]{3}$'),
 rate numeric(16,6) not null check(rate>0 and (currency<>'KRW' or rate=1)), participants uuid[] not null,
 krw bigint generated always as (round(amount*rate)::bigint) stored check(krw between 1 and 1000000000000),
 created_at timestamptz not null default now()
);
create index expenses_trip on public.expenses(trip_id);
create table public.trip_activity(
 id uuid primary key, trip_id uuid not null references public.trips on delete cascade,
 user_id uuid not null, action text not null, created_at timestamptz not null default now()
);
create index activity_time on public.trip_activity(trip_id,created_at desc);

-- All writes below go through scoped, explicitly granted functions.
do $$
declare tab text;
begin
 foreach tab in array array['trip_invites','quests','quest_completions','xp_transactions','checkins',
 'achievements','user_achievements','itineraries','itinerary_items','travel_notes','travel_photos',
 'trip_options','expenses','trip_activity'] loop
   execute format('alter table public.%I enable row level security',tab);
   execute format('revoke all on public.%I from public, anon, authenticated',tab);
 end loop;
end $$;
grant select on public.trip_activity to authenticated;
create policy activity_reader on public.trip_activity for select to authenticated
 using (trip_id in (select trip_id from public.trip_members));
do $$
declare tab text;
begin
 foreach tab in array array['trip_activity','trip_members','trips'] loop
   if not exists(select from pg_publication_tables where pubname='supabase_realtime'
     and schemaname='public' and tablename=tab) then
     execute format('alter publication supabase_realtime add table public.%I',tab);
   end if;
 end loop;
end $$;

create function public.place_event() returns trigger language plpgsql security definer set search_path='' as $$
declare target uuid;
begin
 target:=case when tg_op='INSERT' then new.trip_id else old.trip_id end;
 if auth.uid() is not null and exists(select from public.trips where id=target) then
   insert into public.trip_activity values(gen_random_uuid(),target,auth.uid(),'place',now());
 end if;
 return null;
end $$;
revoke all on function public.place_event() from public,anon,authenticated;
create trigger saved_event after insert or delete on public.saved_places for each row execute function public.place_event();

create function public.trip_snapshot(target uuid) returns jsonb language plpgsql stable security definer
set search_path='' as $$
begin
 if not exists(select from public.trip_members where trip_id=target and user_id=auth.uid())
 then raise insufficient_privilege; end if;
 return jsonb_build_object(
 'members',(select jsonb_agg(jsonb_build_object('user_id',user_id,'nickname',nickname) order by created_at,user_id) from public.trip_members where trip_id=target),
 'quests',coalesce((select jsonb_agg(q order by priority desc,created_at) from public.quests q where trip_id=target),'[]'),
 'xp',(select coalesce(sum(delta),0) from public.xp_transactions where trip_id=target),
 'visits',coalesce((select jsonb_agg(v order by created_at desc) from public.checkins v where trip_id=target),'[]'),
 'badges',coalesce((select jsonb_agg(a.name order by u.created_at) from public.user_achievements u join public.achievements a on u.badge=a.id where u.trip_id=target and u.user_id=auth.uid()),'[]'),
 'places',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'label',s.label,'favorite',s.favorite,'google_id',p.google_id) order by s.created_at,s.id)
   from public.saved_places s join public.places p on p.id=s.place_id where s.trip_id=target),'[]'),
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

create function public.redeem_invite(code text) returns uuid language plpgsql security definer set search_path='' as $$
declare target uuid;
begin
 select trip_id into target from public.trip_invites where code_hash=sha256(convert_to(lower(trim(code)),'UTF8')) and expires_at>now();
 if target is null or auth.uid() is null then raise insufficient_privilege; end if;
 perform 1 from public.trips where id=target for update;
 delete from public.trip_invites where trip_id=target and code_hash=sha256(convert_to(lower(trim(code)),'UTF8')) and expires_at>now();
 if not found then raise insufficient_privilege; end if;
 insert into public.trip_members(trip_id,user_id) values(target,auth.uid());
 insert into public.trip_activity values(gen_random_uuid(),target,auth.uid(),'join',now());
 return target;
end $$;
revoke all on function public.redeem_invite(text) from public,anon;
grant execute on function public.redeem_invite(text) to authenticated;
commit;
