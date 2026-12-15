begin;
create table public.search_limits (
  user_id uuid primary key references auth.users on delete cascade,
  minute timestamptz not null,
  requests int not null
);
alter table public.search_limits enable row level security;
revoke all on public.search_limits from public,anon,authenticated;
create function public.take_search() returns boolean language plpgsql security definer set search_path='' as $$
declare n integer;
begin
  insert into public.search_limits as lim values(auth.uid(),date_trunc('minute',now()),1)
  on conflict(user_id) do update set minute=excluded.minute,
    requests=case when lim.minute=excluded.minute then lim.requests+1 else 1 end
  returning requests into n;
  return n<=15;
end $$;
revoke all on function public.take_search() from public,anon;
grant execute on function public.take_search() to authenticated;
commit;
