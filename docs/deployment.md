# Deploy the FastAPI API

## Architecture and safety

```mermaid
flowchart LR
  M[Expo iOS / Android / Web] -->|Supabase access token| A[FastAPI on Render or OCI]
  M -->|Supabase Auth| S[Supabase Auth]
  A -->|validate token at /auth/v1/user| S
  A -->|user JWT + publishable key; RLS| D[(Supabase PostgreSQL)]
  A -->|server secret; atomic quota RPC only| D
  A -->|restricted server key| G[Google Places API New]
  M -->|platform restricted key| GM[Google Maps SDK]
```

The current `.env` uses a private LAN address and cannot be reached over cellular networks. No service was provisioned during this work. The Render blueprint is a reviewable deployment definition; creating a service is left to the project owner.

## Deploy on Render Free

1. Push this repository to GitHub. Create a Render account and connect the repository. No payment method is needed for a free web service, but Render's current free tier can suspend services when included bandwidth/build limits are exhausted.
2. In Render choose **New > Blueprint**, select the repository, and let it read `render.yaml`. Confirm the `tripquest-api` service plan is **Free** before creating it.
3. In the service environment page enter:
   - `SUPABASE_URL`: Supabase project URL.
   - `SUPABASE_PUBLISHABLE_KEY`: `sb_publishable_...` value.
   - `SUPABASE_SECRET_KEY`: server secret key. Keep it only on this server; it bypasses RLS.
   - `GOOGLE_PLACES_API_KEY`: server key restricted to Places API (New).
   - `CORS_ALLOWED_ORIGINS`: exact production web origin(s), comma-separated, all HTTPS. Leave empty if only native clients call the API.
   - `PLACES_USER_DAILY_LIMIT`, `PLACES_GLOBAL_DAILY_LIMIT`, `PLACES_GLOBAL_MONTHLY_LIMIT`: start at 100, 500, 12000. SKU variables are documented in `server/.env.example`.
4. Render supplies `PORT=10000` by default; the container now binds to that runtime value (local Docker defaults to 8000). Deploy and wait for `GET https://<service>.onrender.com/health` to return `{"status":"ok"}`. Health checks confirm the process is up, not that Supabase or Google credentials work.
5. Set EAS environment variables separately for **development**, **preview**, and **production**. `EXPO_PUBLIC_API_URL` must be the public HTTPS API origin (no `/v1` suffix); also add `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `IOS_BUNDLE_IDENTIFIER`, and `ANDROID_PACKAGE`. Choose stable reverse-domain identifiers you control before creating platform-restricted keys; changing them later changes the native app identity. EAS variables prefixed `EXPO_PUBLIC_` are embedded in the client app and are public.
6. In Supabase **Authentication > URL Configuration**, set the Site URL to the production web URL. Add the production and preview web origins used by signup (`window.location.origin`) to Redirect URLs. Native signup currently does not request a custom redirect and therefore falls back to Site URL; after email confirmation, users may need to reopen the app and sign in. The app scheme is `tripquest`, but a native email callback is not configured in the current app flow.
7. In Google Cloud, enable billing and Places API (New), then create separate keys: Places server key restricted to Places API (New); iOS key restricted by bundle identifier and Maps SDK for iOS; Android key restricted by package name, signing SHA-1 and Maps SDK for Android. Configure `GOOGLE_MAPS_IOS_API_KEY` / `GOOGLE_MAPS_ANDROID_API_KEY` as EAS environment variables before native builds. Map keys ship in native apps and must be restricted; never use the server key in Expo.
8. Build a preview binary (`eas build --profile preview --platform android` or `ios`), install it on a real device, and test login, email confirmation, trip create/edit/delete, saved places, and map opening using cellular data. iOS device builds may require Apple's paid developer membership; none was started here.

Render Free sleeps after 15 minutes without inbound traffic and may take about a minute to wake. This app waits up to 75 seconds for API responses, surfaces server-provided errors, and does not retry writes automatically. If a write times out, check the trip list before submitting again. It has one instance, ephemeral local storage, and a shared 750 free instance-hour workspace allowance. A static web frontend may be hosted free separately; the API's outbound Supabase/Google traffic remains subject to Render limits. [Render Free limits](https://render.com/docs/free)

## Deploy Expo Web on Cloudflare Pages

The Expo Router web export is a static site. In Cloudflare Pages, import this repository and set the production branch to `main`, build command to `npm ci && npm run build:web`, and output directory to `dist`. Add `EXPO_PUBLIC_API_URL` (the Render HTTPS origin), `EXPO_PUBLIC_SUPABASE_URL`, and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` as Pages build variables, then redeploy after changing them. These values are embedded in browser JavaScript; never add the Supabase secret key or Places server key. The included `public/_redirects` supports direct navigation and refresh for client routes.

The current project does not include a PWA manifest, service worker, or install icons, so treat Pages as a responsive web app rather than an installable PWA. On iPhone, users can still open the HTTPS site in Safari and choose **Share > Add to Home Screen**; the browser's basic web shortcut does not provide offline support. A PWA can be added later with project icons and an explicit caching policy (API/auth responses should not be cached).

In Supabase **Authentication > URL Configuration**, set Site URL to the Pages production URL and add both production and preview origins as Redirect URLs. The current signup flow uses `window.location.origin`; verify email confirmation and sign-in on the deployed domain. In Google Cloud, add the exact Pages hostname to the HTTP referrer restrictions on the separate Maps JavaScript API key used by web. Keep the Places server key on Render only. Run a web build with `npm run build:web`; inspect `dist` before deployment. Web must be tested from the deployed HTTPS origin because auth redirects and browser key restrictions depend on the hostname.

## Oracle Cloud Always Free comparison

| | Render Free Web Service | Oracle Cloud Always Free VM |
|---|---|---|
| Setup | Blueprint deploy, managed HTTPS and health checks | Create VM/network/firewall; configure Docker, OS updates, reverse proxy and TLS |
| Availability | Sleeps after 15 minutes; ~1 minute wake; 750 workspace hours/month | VM can stay on within quota; A1 allowance is 1,500 OCPU hours and 9,000 GB-hours monthly (equivalent to 2 OCPU/12 GB) |
| Operations | Low | Owner manages patching, TLS, firewall, monitoring, backup and restore |
| Constraints | No persistent disk or multiple instances on free web service; traffic/build limits | Regional capacity/account limitations; Oracle may reclaim idle instances (CPU, network and A1 memory under 20% over 7 days) |

For a demo, Render needs less administration. For a continuously available low-traffic service, OCI may fit if capacity exists and the owner is comfortable running a VM. Both choices are subject to provider terms and usage limits; verify the current Console before creating resources. [Oracle Always Free resources](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm)

## Google Cloud budget and API quota

1. In Google Cloud Console, open **Billing > Budgets & alerts > Create budget**. Select the billing account and project, set a low monthly budget, and add 70%, 90%, and 100% alert thresholds with email recipients.
2. Open **APIs & Services > Google Places API (New) > Quotas**. Set conservative per-minute request quotas for the enabled methods, then verify the effective limits in the Cloud Console. API quotas are separate from this application's database-backed daily/monthly limits.
3. Review **Google Maps Platform > Metrics/Reports** and the Billing reports by SKU against the app's `/v1/places/usage` estimate each month.

Google budget notifications can lag and do not automatically stop Maps API calls or billing. A supported spend cap or quota reduction is a separate control; the app's PostgreSQL cap is the immediate service-side cutoff. [Google Cloud budget alerts](https://docs.cloud.google.com/billing/docs/how-to/budgets), [Places quotas](https://developers.google.com/maps/documentation/places/web-service/usage-and-billing)

The app reports counted API attempts and estimated cost from current base rates. Failed requests and retries are reserved before the outbound request, because provider-side billing may still occur after a timeout or error. Autocomplete session billing and tiered discounts differ from simple request counts; therefore the app estimate is conservative and is not a Google invoice. Compare with Cloud Billing export for actual charges. Field masks determine the highest applicable Details/Search SKU. [Pricing list](https://developers.google.com/maps/billing-and-pricing/pricing), [field-to-SKU table](https://developers.google.com/maps/documentation/places/web-service/data-fields), [session pricing](https://developers.google.com/maps/documentation/places/web-service/session-pricing)

## Local commands and database verification

```powershell
Copy-Item server/.env.example server/.env
# fill server/.env with local Supabase and Places credentials

docker compose up --build
# API: http://localhost:8001/health

# isolated Supabase only; requires Docker Desktop
supabase start
supabase db reset
psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -v ON_ERROR_STOP=1 -f supabase/tests/isolation.sql
```

Do not run the SQL fixtures or load harness against production. To deploy the new migration to an already migrated project, first export/backup the project, verify `supabase migration list --linked`, then explicitly link the intended project with `supabase link --project-ref <project-ref>` and run `supabase db push --linked`. Review the pending migration list before confirming. Never run `supabase db reset` against a linked project. The migration preserves the old operation ledger and conservatively backfills prior counts; it does not delete trips or Places rows.
