begin;

-- Preserve the existing operation-level ledger and backfill conservative SKU
-- totals. Historical Place Details requests are assigned the highest possible
-- session/review SKU because the old ledger did not distinguish their fields.
create table public.places_api_sku_usage (
  sku text not null check (sku in (
    'autocomplete_requests', 'text_search_pro', 'nearby_search_pro',
    'place_details_enterprise', 'place_details_enterprise_atmosphere', 'place_details_photos'
  )),
  period text not null check (period in ('day','month')),
  period_start date not null,
  calls integer not null check (calls > 0),
  primary key (sku,period,period_start)
);
insert into public.places_api_sku_usage(sku,period,period_start,calls)
select case operation
  when 'text_search' then 'text_search_pro'
  when 'nearby_search' then 'nearby_search_pro'
  when 'place_details' then 'place_details_enterprise_atmosphere'
  when 'photo' then 'place_details_photos'
  when 'autocomplete' then 'autocomplete_requests'
end, period, period_start, calls
from public.places_api_usage
on conflict (sku,period,period_start) do update
  set calls=greatest(public.places_api_sku_usage.calls,excluded.calls);

create table public.places_api_user_daily_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  period_start date not null,
  calls integer not null check (calls > 0),
  primary key (user_id,period_start)
);
create table public.places_api_global_usage (
  period text not null check (period in ('day','month')),
  period_start date not null,
  calls integer not null check (calls > 0),
  primary key (period,period_start)
);
-- Carry forward aggregate historical traffic so a mid-period migration cannot
-- reset the new service-wide cap. Per-user history did not exist previously.
insert into public.places_api_global_usage(period,period_start,calls)
select period,period_start,sum(calls)::integer
from public.places_api_usage
group by period,period_start;

alter table public.places_api_sku_usage enable row level security;
alter table public.places_api_user_daily_usage enable row level security;
alter table public.places_api_global_usage enable row level security;
revoke all on public.places_api_sku_usage,public.places_api_user_daily_usage,
  public.places_api_global_usage from public,anon,authenticated,service_role;
revoke all on public.places_api_usage from public,anon,authenticated,service_role;

drop function if exists public.take_places_call(text);
create function public.take_places_call(
  p_operation text,
  p_sku text,
  p_user_id uuid,
  p_user_daily_limit integer,
  p_global_daily_limit integer,
  p_global_monthly_limit integer,
  p_sku_free_limit integer,
  p_sku_monthly_limit integer,
  p_usd_per_1000 numeric
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  utc_day date := (statement_timestamp() at time zone 'UTC')::date;
  month_start date := date_trunc('month',(statement_timestamp() at time zone 'UTC'))::date;
  user_used integer;
  global_day_used integer;
  global_month_used integer;
  sku_day_used integer;
  sku_month_used integer;
begin
  if auth.role() is distinct from 'service_role' then raise insufficient_privilege; end if;
  if p_user_id is null or p_user_daily_limit is null or p_global_daily_limit is null
     or p_global_monthly_limit is null or p_sku_free_limit is null or p_sku_monthly_limit is null
     or p_usd_per_1000 is null or p_user_daily_limit not between 1 and 100000
     or p_global_daily_limit not between 1 and 1000000
     or p_global_monthly_limit not between 1 and 10000000
     or p_sku_free_limit not between 1 and 10000000
     or p_sku_monthly_limit not between 1 and 10000000
     or p_usd_per_1000 < 0 or p_usd_per_1000 > 10000 then
    raise exception 'invalid quota settings';
  end if;
  if not (
    (p_operation='autocomplete' and p_sku='autocomplete_requests') or
    (p_operation='text_search' and p_sku='text_search_pro') or
    (p_operation='nearby_search' and p_sku='nearby_search_pro') or
    (p_operation='place_details' and p_sku in ('place_details_enterprise','place_details_enterprise_atmosphere')) or
    (p_operation='photo' and p_sku='place_details_photos')
  ) then raise exception 'invalid Places operation and SKU'; end if;

  begin
    insert into public.places_api_user_daily_usage as u(user_id,period_start,calls)
      values(p_user_id,utc_day,1)
      on conflict(user_id,period_start) do update set calls=u.calls+1
        where u.calls < p_user_daily_limit
      returning calls into user_used;
    if user_used is null then raise sqlstate 'PT429' using message='user_daily_limit'; end if;

    insert into public.places_api_global_usage as u(period,period_start,calls)
      values('day',utc_day,1)
      on conflict(period,period_start) do update set calls=u.calls+1
        where u.calls < p_global_daily_limit
      returning calls into global_day_used;
    if global_day_used is null then raise sqlstate 'PT429' using message='global_daily_limit'; end if;

    insert into public.places_api_global_usage as u(period,period_start,calls)
      values('month',month_start,1)
      on conflict(period,period_start) do update set calls=u.calls+1
        where u.calls < p_global_monthly_limit
      returning calls into global_month_used;
    if global_month_used is null then raise sqlstate 'PT429' using message='global_monthly_limit'; end if;

    insert into public.places_api_sku_usage as u(sku,period,period_start,calls)
      values(p_sku,'month',month_start,1)
      on conflict(sku,period,period_start) do update set calls=u.calls+1
        where u.calls < p_sku_monthly_limit
      returning calls into sku_month_used;
    if sku_month_used is null then raise sqlstate 'PT429' using message='sku_monthly_limit'; end if;

  insert into public.places_api_sku_usage as u(sku,period,period_start,calls)
    values(p_sku,'day',utc_day,1)
    on conflict(sku,period,period_start) do update set calls=u.calls+1
    returning calls into sku_day_used;
  insert into public.places_api_usage as u(operation,period,period_start,calls)
    values(p_operation,'day',utc_day,1)
    on conflict(operation,period,period_start) do update set calls=u.calls+1;
  insert into public.places_api_usage as u(operation,period,period_start,calls)
    values(p_operation,'month',month_start,1)
    on conflict(operation,period,period_start) do update set calls=u.calls+1;

    return jsonb_build_object(
    'allowed',true,'reason',null,'userDailyUsed',user_used,
    'userDailyLimit',p_user_daily_limit,'globalDailyUsed',global_day_used,
    'globalDailyLimit',p_global_daily_limit,'globalMonthlyUsed',global_month_used,
    'globalMonthlyLimit',p_global_monthly_limit,'skuDailyUsed',sku_day_used,
    'skuMonthlyUsed',sku_month_used,'skuFreeLimit',p_sku_free_limit,
    'skuMonthlyLimit',p_sku_monthly_limit,
    'estimatedSkuCostUsd',greatest(sku_month_used-p_sku_free_limit,0)::numeric*p_usd_per_1000/1000
    );
  exception when sqlstate 'PT429' then
    return jsonb_build_object('allowed',false,'reason',sqlerrm);
  end;
end $$;
revoke all on function public.take_places_call(text,text,uuid,integer,integer,integer,integer,integer,numeric)
  from public,anon,authenticated;
grant execute on function public.take_places_call(text,text,uuid,integer,integer,integer,integer,integer,numeric)
  to service_role;

drop function if exists public.places_usage();
create function public.places_usage(p_user_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  utc_day date := (statement_timestamp() at time zone 'UTC')::date;
  month_start date := date_trunc('month',(statement_timestamp() at time zone 'UTC'))::date;
begin
  if auth.uid() is null or auth.uid()<>p_user_id then raise insufficient_privilege; end if;
  return jsonb_build_object(
    'timezone','UTC','day',utc_day,'month',month_start,
    'userDailyUsed',coalesce((select calls from public.places_api_user_daily_usage
      where user_id=p_user_id and period_start=utc_day),0),
    'globalDailyUsed',coalesce((select calls from public.places_api_global_usage
      where period='day' and period_start=utc_day),0),
    'globalMonthlyUsed',coalesce((select calls from public.places_api_global_usage
      where period='month' and period_start=month_start),0),
    'skus',(select coalesce(jsonb_object_agg(s.sku,jsonb_build_object(
      'dailyUsed',coalesce(d.calls,0),'monthlyUsed',coalesce(m.calls,0)
    )),'{}'::jsonb) from (values
      ('autocomplete_requests'),('text_search_pro'),('nearby_search_pro'),
      ('place_details_enterprise'),('place_details_enterprise_atmosphere'),('place_details_photos')
    ) as s(sku)
    left join public.places_api_sku_usage d on d.sku=s.sku and d.period='day' and d.period_start=utc_day
    left join public.places_api_sku_usage m on m.sku=s.sku and m.period='month' and m.period_start=month_start),
    'legacyOperations',(select coalesce(jsonb_object_agg(o.operation,jsonb_build_object(
      'dailyUsed',coalesce(d.calls,0),'monthlyUsed',coalesce(m.calls,0)
    )),'{}'::jsonb) from (values
      ('text_search'),('nearby_search'),('place_details'),('photo'),('autocomplete')
    ) as o(operation)
    left join public.places_api_usage d on d.operation=o.operation and d.period='day' and d.period_start=utc_day
    left join public.places_api_usage m on m.operation=o.operation and m.period='month' and m.period_start=month_start)
  );
end $$;
revoke all on function public.places_usage(uuid) from public,anon;
grant execute on function public.places_usage(uuid) to authenticated;

commit;
