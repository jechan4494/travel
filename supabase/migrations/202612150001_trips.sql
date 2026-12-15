begin;
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text check (char_length(trim(display_name)) between 1 and 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.trips (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check(char_length(trim(name)) between 1 and 80),
  country text not null check(char_length(trim(country)) between 1 and 80),
  city text not null check(char_length(trim(city)) between 1 and 80),
  start_date date not null, end_date date not null,
  timezone text not null,
  revision bigint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check(start_date <= end_date and start_date >= date '1000-01-01' and end_date <= date '9999-12-31')
);
create index trips_owner_date on public.trips(owner_id,start_date);
create table public.trip_members (
  trip_id uuid references public.trips on delete cascade,
  user_id uuid references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  primary key(trip_id,user_id)
);
create index trip_members_user on public.trip_members(user_id,trip_id);

create function public.trip_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if not exists(select 1 from pg_catalog.pg_timezone_names where name = new.timezone)
    then raise exception 'invalid timezone'; end if;
  if tg_op = 'UPDATE' then new.revision := old.revision + 1; end if;
  new.updated_at := now();
  return new;
end $$;
create trigger trip_guard before insert or update on public.trips for each row execute function public.trip_guard();

create function public.add_owner() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.trip_members(trip_id,user_id) values(new.id,new.owner_id);
  return new;
end $$;
revoke all on function public.add_owner() from public,anon,authenticated;
create trigger add_owner after insert on public.trips for each row execute function public.add_owner();

create table public.places (
  id uuid primary key default gen_random_uuid(),
  google_id text not null unique check(char_length(trim(google_id)) between 1 and 512),
  created_at timestamptz not null default now()
);
create table public.saved_places (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips on delete cascade,
  place_id uuid not null references public.places,
  created_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now(),
  unique(trip_id,place_id)
);
create index saved_place_refs on public.saved_places(place_id);
alter table public.profiles enable row level security;
alter table public.trips enable row level security;
alter table public.trip_members enable row level security;
alter table public.places enable row level security;
alter table public.saved_places enable row level security;
revoke all on public.profiles,public.trips,public.trip_members,public.places,public.saved_places from public,anon,authenticated;
grant select on public.profiles,public.trips,public.trip_members,public.places,public.saved_places to authenticated;
grant insert(owner_id,name,country,city,start_date,end_date,timezone),
  update(name,country,city,start_date,end_date,timezone), delete on public.trips to authenticated;
grant delete on public.saved_places to authenticated;
create policy own_profile on public.profiles for select to authenticated using(id=(select auth.uid()));
create policy own_membership on public.trip_members for select to authenticated using(user_id=(select auth.uid()));
create policy read_trips on public.trips for select to authenticated using(
  owner_id=(select auth.uid()) or id in (select trip_id from public.trip_members));
create policy create_trips on public.trips for insert to authenticated with check(owner_id=(select auth.uid()));
create policy edit_trips on public.trips for update to authenticated using(owner_id=(select auth.uid()))
  with check(owner_id=(select auth.uid()));
create policy delete_trips on public.trips for delete to authenticated using(owner_id=(select auth.uid()));
create policy read_saved on public.saved_places for select to authenticated using(
  trip_id in (select trip_id from public.trip_members));
create policy remove_saved on public.saved_places for delete to authenticated using(
  created_by=(select auth.uid()) or trip_id in (select id from public.trips where owner_id=(select auth.uid())));
create policy read_places on public.places for select to authenticated using(
  id in (select place_id from public.saved_places));

create function public.save_place(target uuid, google text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists(select 1 from public.trip_members where trip_id=target and user_id=auth.uid())
    then raise exception 'not a member'; end if;
  insert into public.places(google_id) values(google) on conflict do nothing;
  insert into public.saved_places(trip_id,place_id)
    select target,id from public.places where google_id=google on conflict do nothing;
end $$;
revoke all on function public.save_place(uuid,text) from public,anon;
grant execute on function public.save_place(uuid,text) to authenticated;
commit;
