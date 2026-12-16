begin;

-- Correct the ambiguous aggregate keys in the function originally installed by
-- 202612160002_places_sku_quotas.sql. CREATE OR REPLACE preserves its owner and
-- existing ACL while updating the body on already-migrated projects.
create or replace function public.places_usage(p_user_id uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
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

-- Keep the existing contract: signed-in users can read only their own usage.
revoke all on function public.places_usage(uuid) from public,anon;
grant execute on function public.places_usage(uuid) to authenticated;

commit;
