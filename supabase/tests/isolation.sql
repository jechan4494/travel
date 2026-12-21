begin;
insert into auth.users(id) values
 ('00000000-0000-4000-8000-000000000001'),
 ('00000000-0000-4000-8000-000000000002');

-- User A owns a trip. User B cannot read it until they redeem an invitation.
set local role authenticated;
select set_config('request.jwt.claim.role','authenticated',true);
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
insert into public.trips(name,country,city,start_date,end_date,timezone)
values ('A trip','Korea','Seoul',current_date,current_date,'UTC');
select set_config('test.trip',(select id::text from public.trips limit 1),true);
set local role postgres;
insert into public.trip_invites(trip_id,code_hash,expires_at)
values (current_setting('test.trip')::uuid,sha256(convert_to('0123456789abcdefabcd','UTF8')),now()+interval '1 hour');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
do $$
begin
 if exists(select 1 from public.trips where id=current_setting('test.trip')::uuid) then raise exception 'cross-user read leak'; end if;
 update public.trips set name='hacked' where id=current_setting('test.trip')::uuid;
 if found then raise exception 'cross-user update leak'; end if;
 delete from public.trips where id=current_setting('test.trip')::uuid;
 if found then raise exception 'cross-user delete leak'; end if;
end $$;
select public.redeem_invite('0123456789abcdefabcd');
-- A request alone grants nothing; the owner approves it (202612220001).
do $$
begin
 if exists(select 1 from public.trips where id=current_setting('test.trip')::uuid) then raise exception 'pending request can read'; end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
select public.answer_join(current_setting('test.trip')::uuid,'00000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
do $$
begin
 if not exists(select 1 from public.trips where id=current_setting('test.trip')::uuid) then raise exception 'shared member cannot read'; end if;
 if public.places_usage(auth.uid())->>'userDailyUsed' <> '0' then raise exception 'empty usage is not zero'; end if;
 update public.trips set name='member edit' where id=current_setting('test.trip')::uuid;
 if found then raise exception 'shared member changed owner trip'; end if;
 perform public.save_place(current_setting('test.trip')::uuid,'test-google-id');
 if not exists(select 1 from public.saved_places where trip_id=current_setting('test.trip')::uuid) then raise exception 'member save failed'; end if;
end $$;

-- Ordinary users cannot write/read usage ledgers or execute the service-only quota RPC.
do $$
begin
 begin
  insert into public.places_api_user_daily_usage(user_id,period_start,calls)
  values(auth.uid(),current_date,500);
  raise exception 'user wrote quota ledger';
 exception when insufficient_privilege then null; end;
 begin
  insert into public.places_api_usage(operation,period,period_start,calls)
  values('text_search','day',current_date,500);
  raise exception 'user wrote legacy quota ledger';
 exception when insufficient_privilege then null; end;
 begin
  perform public.take_places_call('text_search','text_search_pro',auth.uid(),10,100,100,100,100,32);
  raise exception 'authenticated user executed quota RPC';
 exception when insufficient_privilege then null; end;
 begin
  perform public.places_usage(auth.uid());
  -- own usage read is allowed; it is read-only.
 end;
end $$;
set local role anon;
select set_config('request.jwt.claim.role','anon',true);
select set_config('request.jwt.claim.sub','',true);
do $$
begin
 begin perform public.places_usage(null); raise exception 'anonymous usage read';
 exception when insufficient_privilege then null; end;
end $$;

-- Trusted server RPC performs atomic limits. Every denied reservation rolls back all ledgers.
set local role service_role;
select set_config('request.jwt.claim.role','service_role',true);
select set_config('request.jwt.claim.sub','',true);
do $$
declare r jsonb;
begin
 r:=public.take_places_call('text_search','text_search_pro','00000000-0000-4000-8000-000000000001',1,100,100,100,100,32);
 if r->>'allowed'<>'true' then raise exception 'first reservation denied'; end if;
 r:=public.take_places_call('text_search','text_search_pro','00000000-0000-4000-8000-000000000001',1,100,100,100,100,32);
 if r->>'allowed'<>'false' or r->>'reason'<>'user_daily_limit' then raise exception 'user limit not atomic'; end if;
 r:=public.take_places_call('nearby_search','nearby_search_pro','00000000-0000-4000-8000-000000000002',10,1,100,100,100,32);
 if r->>'allowed'<>'false' or r->>'reason'<>'global_daily_limit' then raise exception 'global limit not atomic'; end if;
end $$;

-- Check the rollback as the migration owner; service_role intentionally has no
-- direct ledger access and must use the narrowly scoped SECURITY DEFINER RPC.
set local role postgres;
do $$
begin
 if exists(select 1 from public.places_api_user_daily_usage where user_id='00000000-0000-4000-8000-000000000002')
 then raise exception 'denied reservation leaked user count'; end if;
end $$;
set local role service_role;
do $$
begin
 begin
  perform public.take_places_call('text_search','place_details_photos','00000000-0000-4000-8000-000000000001',10,100,100,100,100,7);
  raise exception 'operation/SKU mismatch accepted';
 exception when raise_exception then
  if sqlerrm <> 'invalid Places operation and SKU' then raise; end if;
 end;
end $$;

-- A signed user context only sees its own aggregate; the API introspects tokens at /auth/v1/user.
set local role authenticated;
select set_config('request.jwt.claim.role','authenticated',true);
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
do $$
begin
 if public.places_usage(auth.uid())->>'userDailyUsed' <> '1' then raise exception 'own aggregate incorrect'; end if;
 begin perform public.places_usage('00000000-0000-4000-8000-000000000002'); raise exception 'other usage read';
 exception when insufficient_privilege then null; end;
end $$;

-- The correction migration must retain function hardening, caller grants, and
-- RLS on every usage ledger.
set local role postgres;
do $$
declare f record;
begin
 select p.prosecdef,p.proconfig into f
 from pg_catalog.pg_proc p
 where p.oid='public.places_usage(uuid)'::regprocedure;
 if not f.prosecdef then raise exception 'places_usage is not SECURITY DEFINER'; end if;
 if not coalesce(f.proconfig, array[]::text[]) @> array['search_path=""']::text[]
 then raise exception 'places_usage search_path is not empty'; end if;
 if has_function_privilege('anon','public.places_usage(uuid)'::regprocedure,'EXECUTE')
 then raise exception 'anonymous role can execute places_usage'; end if;
 if not has_function_privilege('authenticated','public.places_usage(uuid)'::regprocedure,'EXECUTE')
 then raise exception 'authenticated role cannot execute places_usage'; end if;
 if exists (
   select 1 from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace
   where n.nspname='public' and c.relname=any(array[
     'places_api_usage','places_api_sku_usage','places_api_user_daily_usage','places_api_global_usage'
   ]) and not c.relrowsecurity
 ) then raise exception 'a Places usage ledger has RLS disabled'; end if;
end $$;
rollback;
