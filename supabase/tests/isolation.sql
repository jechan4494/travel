-- Run on a disposable local Supabase database after both migrations.
begin;
insert into auth.users(id) values ('00000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000002');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
insert into public.trips(name,country,city,start_date,end_date,timezone)
values ('A','B','C',current_date,current_date,'UTC');
select set_config('test.trip',(select id::text from public.trips limit 1),true);
select public.save_place(current_setting('test.trip')::uuid,'test-id');
select public.save_place(current_setting('test.trip')::uuid,'test-id');
do $$
begin
  if (select count(*) from public.saved_places) <> 1 then raise exception 'duplicate save'; end if;
  update public.trips set name='edited' where revision=1;
  if not exists(select 1 from public.trips where revision=2) then raise exception 'no revision'; end if;
  update public.trips set name='stale' where revision=1;
  if found then raise exception 'stale update'; end if;
  delete from public.trips where revision=1;
  if found then raise exception 'stale deletion'; end if;
  for i in 1..15 loop
    if not public.take_search() then raise exception 'early rate limit'; end if;
  end loop;
  if public.take_search() then raise exception 'no rate limit'; end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
do $$
begin
  if exists(select from public.trips) or exists(select from public.places)
    or exists(select from public.saved_places) or exists(select from public.trip_members)
    then raise exception 'read leak'; end if;
  delete from public.trips;
  if found then raise exception 'delete leak'; end if;
  begin
    insert into public.trips(owner_id,name,country,city,start_date,end_date,timezone)
    values ('00000000-0000-4000-8000-000000000001','A','B','C',current_date,current_date,'UTC');
    raise exception 'owner spoof';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.save_place(current_setting('test.trip')::uuid,'test-id');
    raise exception 'write leak';
  exception when raise_exception then
    if sqlerrm <> 'not a member' then raise; end if;
  end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
do $$
begin
  delete from public.trips where id=current_setting('test.trip')::uuid and revision=2;
  if not found then raise exception 'owner deletion failed'; end if;
  if exists(select from public.saved_places) or exists(select from public.trip_members)
    then raise exception 'missing cascade'; end if;
end $$;
rollback;
