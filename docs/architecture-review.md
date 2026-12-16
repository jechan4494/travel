# Architecture review

Review date: 2026-12-17. This review describes the files in this repository. It does not claim that a cloud project, database, or public deployment was reachable during review.

## Current architecture

```mermaid
flowchart LR
  subgraph Clients
    IOS[iOS Expo app]
    AND[Android Expo app]
    WEB[Web Expo app]
  end
  IOS -->|Supabase Auth session| AUTH[Supabase Auth]
  AND -->|Supabase Auth session| AUTH
  WEB -->|Supabase Auth session| AUTH
  IOS -->|Bearer access token| API[FastAPI stateless API]
  AND -->|Bearer access token| API
  WEB -->|Bearer access token| API
  API -->|Auth user validation, same user JWT| AUTH
  API -->|same user JWT; RLS applies| DB[(Supabase PostgreSQL and RPC)]
  API -->|server key; quota reservation| DB
  API -->|server-only Places key| PLACES[Google Places API New]
  IOS --> MAPS[Google Maps SDK]
  AND --> MAPS
  WEB -->|external Google Maps links; app search via API| MAPS
  IOS --> STORAGE[Supabase private photo storage]
  AND --> STORAGE
  WEB --> STORAGE
```

The Expo client uses Supabase Auth for login (`src/lib/cloud.ts`). `src/services/api.ts` gets the current access token and sends it to FastAPI as a bearer token. `server/gateway.py` validates it by calling Supabase Auth `/user`, derives the user ID from that response, and forwards the caller JWT with the publishable key to Supabase Data API. Database RLS therefore remains in force. The Supabase secret key is used only by the Places quota reservation RPC in the current server code; it bypasses RLS and must stay server-side.

The current server is already a small modular monolith: `server/main.py` owns HTTP routes and Pydantic request validation, `server/gateway.py` owns outbound Supabase access and transport errors, and `server/places.py` owns Places request construction and response shaping. Splitting every simple route into additional layers now would add indirection. A dedicated Google provider module is reasonable when a second provider or independently tested provider behavior is added. Authentication, request IDs, and centralized rate policy would merit a `core/` module as they grow.

## Data and authorization

Migrations define `profiles`, `trips`, `trip_members`, `places`, and `saved_places`, then quest, check-in, itinerary, note, photo, expense, activity, invite and quota tables. UUIDs and foreign keys are widely used; trip ownership and membership are checked by RLS and security-definer RPCs. Unique constraints prevent duplicate saved places, one active quest completion, duplicate trip membership, and duplicate itinerary dates. The trip mutation API uses a revision query parameter to detect stale edits; adventure actions run through a transaction-like PostgreSQL function and carry request UUIDs for replay protection.

`trip_snapshot` returns the current trip's data in one RPC, avoiding client-side N+1 reads, and limits activity history to 100 rows. Other snapshot collections are not paginated. This is suitable for the current small scope; add keyset pagination when those collections become large. There is no read-only membership role: a trip member is currently an editor for supported adventure actions. Some actions, including trip edits and member management, remain owner-only.

User deletion has no app/API workflow in the inspected files. Trips cascade when the owner is deleted and membership rows cascade, but several history tables store `user_id` without an `auth.users` foreign key. Define whether each record is deleted, anonymized, or retained before adding an account-deletion RPC; do not attach broad cascading constraints without a migration and explicit retention semantics.

## Maps and Places

Native map rendering is in `src/features/map/TripMap.tsx` using `react-native-maps`; the platform file `TripMap.web.tsx` provides web search and links to Google Maps instead of rendering the native map. Native Maps keys are injected by `app.config.js` from separate iOS and Android variables. These keys are visible in client binaries by design and must be restricted to the matching app identifier/signing identity and SDK. `GOOGLE_PLACES_API_KEY` is read only by FastAPI. Root `.env*` files and `server/.env` are ignored by Git; `.env.example` files contain blank placeholders.

The server calls Places API (New): Autocomplete, Text Search, Nearby Search, Place Details, and photo media. Field masks are explicit. Search fields include display name and location; Place Details requests rating, hours and photo metadata. Reviews now have a separate user-triggered request. Photo media is fetched only after an explicit user action. Autocomplete is debounced 650 ms in the current native screen, requires two characters, uses a session UUID, and forwards abort signals. Search query retries are disabled. Nearby Search only fires after a category is tapped; panning updates the candidate center but does not itself issue a search. The web screen uses explicit submit.

The API stores Google Place IDs in `places`; user labels, favorites and trip associations live separately in `saved_places`. It does not persist Google response details. This is a useful boundary for Places terms. Keep Places content out of durable local storage and database snapshots; only cache response data where Google's current terms permit it.

## Findings and priorities

1. **A public endpoint still needs owner setup.** This revision adds `render.yaml`, Docker/health CI and deployment instructions, but no cloud provider, public DNS or HTTPS API origin is configured. The local app still uses a private `192.168.x.x` address; `.env` values are not reproduced here.
2. **Places request accounting is conservative.** The additive migration adds per-user daily, global daily/monthly and SKU usage counters with atomic PostgreSQL reservations. Estimated cost uses first-tier rates and counts attempts; Autocomplete session pricing, failures, retries and volume discounts mean it is not a Google invoice. The new local SQL security suite and usage docs describe this boundary.
3. **Other API resources do not have a general rate limiter.** Trip/action endpoints have no per-user request cap. Supabase RLS/RPCs still check owner/member access and database constraints. Add a PostgreSQL-backed general limiter only if abuse/load data warrants it; Valkey is only justified if measured counter contention grows.
4. **Summary details still use higher-tier fields.** Rating, opening hours and user rating count are fetched together when the UI enters Place Details, and currently trigger Enterprise. Reviews were moved to a separate user-triggered Enterprise + Atmosphere request; photo media stays user-triggered. If reducing cost further is needed, decide whether the summary screen can defer ratings or hours, then model the extra requests against current per-SKU pricing.
5. **Map credentials are client credentials.** Keep them separately restricted per platform. Never move `GOOGLE_PLACES_API_KEY` or Supabase secret keys to an `EXPO_PUBLIC_` variable.
6. **Deletion and growth policy need definition.** Snapshot is a single RPC, but most arrays have no pagination; several audit/history rows lack user foreign keys. Decide retention and pagination before public-scale launch.
7. **External availability was not verified.** No DNS/TLS endpoint or cloud account was configured in the repository for this review. The health route is process-only (`GET /health`); it does not prove Supabase or Places connectivity.
8. **Dependency audit reports six moderate affected package nodes.** The details and patch paths are documented in `docs/npm-security-review.md`. npm's automatic fix proposes major Expo/React Native downgrades; no unsafe override was applied. CI archives the full audit report and fails on high/critical advisories.

## Current external references checked

Google's published pay-as-you-go page currently describes per-SKU monthly no-cost caps: generally 10,000 events for Essentials, 5,000 for Pro, and 1,000 for Enterprise, with some IDs-only and Autocomplete Session Usage SKUs unlimited. The API call is charged at the highest tier triggered by its field mask. That means the app's 800 monthly requests per operation are an app policy cap, not a Google free allowance or a dollar estimate. See [current Maps pricing](https://developers.google.com/maps/billing-and-pricing/pricing), [Places usage and billing](https://developers.google.com/maps/documentation/places/web-service/usage-and-billing), and [Places field-to-SKU mapping](https://developers.google.com/maps/documentation/places/web-service/data-fields).

The code uses Places API (New) REST paths and field masks; it does not call Places API Legacy. The current Place Details route requires an explicit field mask. The summary mask includes `rating`, `userRatingCount`, and `regularOpeningHours`, which Google's field table currently classifies as Enterprise. The separate, user-triggered review mask requests `reviews`, currently classified as Enterprise + Atmosphere. References: [Place Details (New)](https://developers.google.com/maps/documentation/places/web-service/place-details), [Places API (New) overview](https://developers.google.com/maps/documentation/places/web-service/op-overview), and [Text Search (New)](https://developers.google.com/maps/documentation/places/web-service/text-search).

The repository list below is a license/fit screen, not a full legal review. Maintenance was checked against repository release/history pages on 2026-12-16; upstream status can change.

| Project | License | Fit and decision |
| --- | --- | --- |
| [FastAPI Full Stack Template](https://github.com/fastapi/full-stack-fastapi-template) | MIT | Actively maintained template, but its React/SQLModel-owned Postgres stack differs from Expo/Supabase. Borrow deployment patterns only. |
| [React Native Maps](https://github.com/react-native-maps/react-native-maps) | MIT | Already installed and used for native iOS/Android maps; retain. |
| [React Google Maps](https://github.com/visgl/react-google-maps) | MIT | Google Maps JS React integration; consider only if an embedded interactive web map is required. Current web flow links to Google Maps. |
| [TanStack Query](https://github.com/TanStack/query) | MIT | Already installed for server state; retain rather than replacing. |
| [Supabase](https://github.com/supabase/supabase) | Apache-2.0 | Already used for Auth, Postgres, Storage and realtime; retain hosted service now. Self-hosting adds operations burden. |
| [Valkey](https://github.com/valkey-io/valkey) | BSD-3-Clause | Useful for distributed counters/cache if PostgreSQL contention is measured; don't add an idle stateful service now. |
| [Coolify](https://github.com/coollabsio/coolify) | Apache-2.0 | Self-hosted deployment control plane, but needs a VM and ongoing patching; it does not make hosting free. |
| [Prometheus](https://github.com/prometheus/prometheus) | Apache-2.0 | Useful when there is an always-on deployment and metrics to retain; defer. |
| [Grafana k6](https://github.com/grafana/k6) | AGPL-3.0 | Used only as an external executable for the local PostgreSQL quota stress harness in `tests/load`; no k6 library is linked into the app and no public/production target is configured. |
| [TREK](https://github.com/liketrek/TREK) | AGPL-3.0 | Adjacent travel product, not a library for this stack; study feature ideas only. |
| [AdventureLog](https://github.com/seanmorley15/AdventureLog) | GPL-3.0 | Adjacent Django/Svelte product; no code reuse without license review and no stack replacement. |

## Open-source fit

No new application library was needed: TanStack Query, Supabase JS and React Native Maps are already dependencies. They directly fit the existing platform split. The FastAPI full-stack template is MIT but brings a different React/SQLModel/PostgreSQL-owned architecture; copying it would replace rather than improve the current Supabase/RLS design. React Google Maps is relevant only if a native Google Maps JavaScript map is desired on web; current web UX intentionally links out. Valkey, Prometheus, Grafana, Coolify and a separate travel application should be considered only when their operational or product need exists. k6 is used outside the application to stress only a disposable local quota RPC database. AdventureLog is GPL-3.0 and should not be copied into this app without a license review. License and current source links are listed in the table below.

## Next scale steps

- First: deploy one stateless FastAPI container behind HTTPS; keep Supabase as the database/auth/storage service.
- Then: add request IDs and privacy-safe structured logs; never record bearer tokens, invite codes, photo URLs, or user-entered notes.
- If app/API load grows: add bounded pagination for snapshots and a PostgreSQL-backed per-user limiter, then pool database HTTP connections through Supabase's supported Data API path.
- If atomic counter contention becomes measurable: move the shared limiter to Valkey while retaining a strict provider-side budget.
- Run the local k6 quota stress test against a reset local Supabase stack; use production-like load only against an isolated staging environment with explicit capacity limits.
- Add Prometheus/Grafana only when an always-on service exists and metrics retention is needed.
- Consider PostGIS only for user-created spatial data and spatial queries. Google Place IDs and Google location responses should not be copied into a spatial cache.
- Consider Supabase self-hosting only when its ongoing operations, backups, upgrades, mail, storage, monitoring and hosting costs are budgeted.
