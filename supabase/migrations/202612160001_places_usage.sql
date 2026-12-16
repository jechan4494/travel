begin;

-- Each attempt to call Google Places reserves one daily and monthly slot first.
-- Rows are retained permanently so usage history survives server restarts.
create table public.places_api_usage (
  operation text not null check (operation in
    ('text_search','nearby_search','place_details','photo','autocomplete')),
  period text not null check (period in ('day','month')),
  period_start date not null,
  calls integer not null check (calls > 0),
  primary key (operation, period, period_start)
);
alter table public.places_api_usage enable row level security;
revoke all on public.places_api_usage from public, anon, authenticated;

create function public.take_places_call(p_operation text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  utc_day date := (statement_timestamp() at time zone 'UTC')::date;
  month_start date := date_trunc('month', (statement_timestamp() at time zone 'UTC'))::date;
  daily_cap integer;
  monthly_cap integer;
  reserved integer;
begin
  if auth.role() <> 'service_role' then raise insufficient_privilege; end if;
  case p_operation
    when 'text_search','nearby_search','place_details','photo' then daily_cap:=100; monthly_cap:=800;
    when 'autocomplete' then daily_cap:=300; monthly_cap:=8000;
    else raise exception 'invalid Places operation';
  end case;

  insert into public.places_api_usage as u(operation,period,period_start,calls)
    values(p_operation,'month',month_start,1)
    on conflict(operation,period,period_start) do update set calls=u.calls+1
      where u.calls < monthly_cap
    returning calls into reserved;
  if reserved is null then return false; end if;

  reserved:=null;
  insert into public.places_api_usage as u(operation,period,period_start,calls)
    values(p_operation,'day',utc_day,1)
    on conflict(operation,period,period_start) do update set calls=u.calls+1
      where u.calls < daily_cap
    returning calls into reserved;
  if reserved is null then
    -- The daily cap blocked this attempt; undo the monthly reservation.
    update public.places_api_usage set calls=calls-1
      where places_api_usage.operation=p_operation
        and period='month' and period_start=month_start;
    return false;
  end if;
  return true;
end $$;
revoke all on function public.take_places_call(text) from public, anon, authenticated;
grant execute on function public.take_places_call(text) to service_role;

create function public.places_usage() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  utc_day date := (statement_timestamp() at time zone 'UTC')::date;
  month_start date := date_trunc('month', (statement_timestamp() at time zone 'UTC'))::date;
begin
  if actor is null then raise insufficient_privilege; end if;
  return jsonb_build_object(
    'timezone','UTC',
    'day',utc_day,
    'month',month_start,
    'operations',(select jsonb_object_agg(x.operation,jsonb_build_object(
      'dailyUsed',coalesce(d.calls,0),'dailyLimit',x.daily_cap,
      'dailyRemaining',greatest(x.daily_cap-coalesce(d.calls,0),0),
      'monthlyUsed',coalesce(m.calls,0),'monthlyLimit',x.monthly_cap,
      'monthlyRemaining',greatest(x.monthly_cap-coalesce(m.calls,0),0)
    )) from (values
      ('text_search',100,800),('nearby_search',100,800),('place_details',100,800),
      ('photo',100,800),('autocomplete',300,8000)
    ) as x(operation,daily_cap,monthly_cap)
    left join public.places_api_usage d on d.operation=x.operation
      and d.period='day' and d.period_start=utc_day
    left join public.places_api_usage m on m.operation=x.operation
      and m.period='month' and m.period_start=month_start)
  );
end $$;
revoke all on function public.places_usage() from public, anon;
grant execute on function public.places_usage() to authenticated;

-- Remove the previous temporary per-minute quota after all server versions use the new RPC.
drop function if exists public.take_search();
drop table if exists public.search_limits;

commit;
