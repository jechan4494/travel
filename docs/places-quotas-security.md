# Places quota, database security, and scale checks

## Atomic quota migration

`supabase/migrations/202612160001_places_usage.sql` introduced an operation-level PostgreSQL counter. The additive `202612160002_places_sku_quotas.sql` keeps that ledger, backfills it into six SKU buckets, carries old operation totals into global daily/monthly counters, and adds per-user UTC-day and per-SKU UTC-month counters. Per-user counts begin at migration time because the former ledger did not store user IDs. `take_places_call` is `SECURITY DEFINER`, available only to `service_role`, validates operation/SKU combinations and settings, and performs conditional `INSERT ... ON CONFLICT DO UPDATE` reservations in one PostgreSQL transaction. A quota rejection is raised inside a PL/pgSQL subtransaction so earlier counters from that attempted reservation are rolled back. The API checks every bearer token with Supabase Auth `/auth/v1/user` before it derives the user ID; only then does it use the server secret to invoke this restricted RPC. The database cannot independently verify that user ID against the caller when service role is used, so the server token introspection is a required trust boundary.

Direct table access is revoked from `public`, `anon`, `authenticated`, and `service_role`; the owner-only security-definer functions operate on the tables. `places_usage(uuid)` is authenticated-only and permits reading only the caller's aggregate. Google call failures and retries remain counted as attempts, avoiding a loophole if Google charges a request that timed out before a response arrived.

## SKU and cost model

Current policy defaults are encoded in `server/places_quota.py` and are overridable using `PLACES_SKU_<SKU>_FREE_LIMIT`, `_MONTHLY_LIMIT`, and `_USD_PER_1000`. Defaults use the first published paid tier after the listed free cap: Autocomplete Requests 10,000 / $2.83 per 1,000; Text Search Pro 5,000 / $32; Nearby Search Pro 5,000 / $32; Place Details Enterprise 1,000 / $20; Enterprise + Atmosphere 1,000 / $25; Place Details Photos 1,000 / $7. Google changes pricing and tiering; these are not actual billing data.

Text/Nearby masks include `displayName`, `formattedAddress`, `location`, and `attributions` (Pro). Details summary requests `rating`, `userRatingCount`, `regularOpeningHours`, and photo metadata (Enterprise). Reviews are a separate on-demand request (Enterprise + Atmosphere). A Details call ending an Autocomplete session with Pro/Enterprise fields bills at Enterprise + Atmosphere regardless of its field mask; abandoned sessions instead bill Autocomplete per request. For this reason app-side autocomplete request counts/costs are intentionally conservative upper-bound estimates; session billing, SKU thresholds, volume tiers and failures can make Cloud Billing differ. Photos are charged when the photo media endpoint is fetched; metadata alone is not a photo fetch. Always use Cloud Billing's SKU report for actual costs. [Google price list](https://developers.google.com/maps/billing-and-pricing/pricing), [Places field map](https://developers.google.com/maps/documentation/places/web-service/data-fields), [session pricing rules](https://developers.google.com/maps/documentation/places/web-service/session-pricing)

The usage screen reports 70%, 90% and 100% thresholds against the tighter SKU free/app cap. Estimates are pre-tax and approximate. A denied reservation returns HTTP 429 with a Korean explanation before Google is contacted. Configured server defaults: 100 calls/user/day, 500 calls/service/day, 12,000 calls/service/month; SKU monthly caps default to the Google free usage cap. Set stricter values for a private trial if needed. These counters cover this FastAPI service only; Google free caps are project/SKU level, so another app/key sharing the Cloud project or native Maps SDK usage can consume the same project allowance without appearing in this screen.

## SQL isolation tests

`supabase/tests/isolation.sql` is a rollback-only local test covering owner read/write/delete, cross-user read/update/delete denial, collaborator read and supported saved-place collaboration, anonymous denial, usage ledger write denial, usage function self-only reads, quota function role restriction, operation/SKU validation, and atomic user/global caps. Execute only after migrations on a disposable local Supabase project:

```powershell
supabase start
supabase db reset
psql "postgresql://postgres:postgres@127.0.0.1:55432/postgres" -v ON_ERROR_STOP=1 -f supabase/tests/isolation.sql
```

The script changes only a transaction and rolls it back. A real auth JWT expiration/forgery check requires the local Supabase Auth service; FastAPI always calls `/auth/v1/user` and rejects any 401 before database access. Python unit tests mock this boundary and verify the behavior. No production project was queried or modified. Check grant output with `\dp public.places_api_*` and `\df+ public.take_places_call` when validating a local deployment.

## Local database concurrency / k6

The k6 test calls only the local Supabase `take_places_call` RPC (no Google requests, no FastAPI, no production target). It runs four concurrent scenarios at 10, 50, 100 and 500 VUs, 10 reservations each; each scenario shares its own user ID and a 25-call user limit. Exactly 25 should be accepted per scenario and all remaining reservations denied without increasing the user counter above 25. `http_req_duration` provides API latency and P95; `http_reqs` provides request rate; `http_req_failed` provides transport failure rate. PostgreSQL latency is represented by RPC latency; inspect local Supabase/Postgres metrics and query plans separately for database CPU, connections and locks.

```powershell
supabase start
supabase db reset
psql "postgresql://postgres:postgres@127.0.0.1:55432/postgres" -v ON_ERROR_STOP=1 -f tests/load/fixtures.sql
$env:SUPABASE_REST_URL = 'http://127.0.0.1:54321/rest/v1'
$env:SUPABASE_SERVICE_ROLE_KEY = '<local-only service role key from supabase status>'
k6 run tests/load/places-quota.js
```

Each scenario should record exactly 25 allowed reservations; its other 75/475/975/4975 attempts must be denied. Verify persisted counters in the disposable database:

```sql
select user_id, calls from public.places_api_user_daily_usage
where period_start=(statement_timestamp() at time zone 'UTC')::date
order by user_id;
select period, calls from public.places_api_global_usage
where period_start=case when period='day' then (statement_timestamp() at time zone 'UTC')::date
  else date_trunc('month',statement_timestamp() at time zone 'UTC')::date end;
select state, count(*) from pg_stat_activity
where datname=current_database() group by state order by state;
select calls, mean_exec_time, max_exec_time
from pg_stat_statements where query ilike '%take_places_call%';
```

There should be four users at 25 calls and global daily/monthly counts of 100. k6 reports average, P95, request rate and transport errors; `pg_stat_activity` shows connection states and `pg_stat_statements` shows RPC query latency when that extension is enabled. The counter assertions verify no parallel request overshot the quota. Run `supabase db reset` before repeating because counters persist for the UTC day/month. Never use production keys or an internet-facing endpoint. The 500-VU test is a local correctness/stress harness; it has not been run in this environment.

## Security and JWT boundary

- RLS grants users access to their trips through owner/member rows; update/delete policies require ownership, while members can use scoped adventure RPCs.
- FastAPI receives the access token, introspects it through Supabase Auth, then sends the same user JWT to Supabase Data API for RLS-protected operations. A fake but syntactically valid JWT is not accepted as authentication.
- Supabase secret key is used only for quota reservation; quota function execution is not available to authenticated/anonymous users. Never use it as a substitute for owner/member authorization.
- Production CORS accepts only exact HTTPS origins in `CORS_ALLOWED_ORIGINS`; local IP/localhost regex is disabled when `APP_ENV=production`. Native apps do not rely on browser CORS.
- No authorization header or token is logged. Root and server `.env` files are ignored by Git; CI scans tracked files for common Google/Supabase/private-key patterns.

## Expansion triggers

Keep PostgreSQL as the single atomic quota authority. Add Valkey only after measuring lock contention on global rows under staging load; any replacement must preserve a global kill switch and a reconciliation path. Add database pool tuning after measuring PostgREST connection saturation. Add Prometheus/Grafana only when an always-on staging/production service exists and metrics retention is needed. Keep API instances stateless; move long work to a queue only after user-facing request latency demonstrates that need.
