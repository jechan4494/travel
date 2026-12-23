# Release readiness: feat/multiplayer (2026-12-23)

## Branch and CI
- Pushed `feat/multiplayer` only. main is not merged and nothing was force-pushed. Render deploys from main only, so the push started no deploy.
- Latest Actions run: https://github.com/jechan4494/travel/actions/runs/51340559522
  - verify: success
  - database-security: success. This job runs the real Supabase local stack: every migration, `supabase/tests/*.sql`, and `tests/official/services.mjs` (25 checks over Auth, RLS, Storage, Realtime and friends).
  - database-upgrade: success. This job:
    1. starts from the 202612230001 schema;
    2. seeds old data;
    3. runs `supabase migration up`;
    4. checks the old data;
    5. rolls back;
    6. re-applies and checks the old data again.
  - dependency-audit: failure, expected and deliberate. These are the domutils / css-what advisories in `docs/security-advisories.md`. The job is separate, so it does not stop the others, and the gate is not lowered.

## What CI does not verify
- The iOS / Android native app: builds, background GPS, push notifications, camera and photo permissions on a device.
- The production Supabase project: its data, its dashboard settings (Realtime "Allow public access"), and its Auth email settings.
- Render and Cloudflare deploys, and the production environment variables.

## Production state (read-only checks)
- Supabase `yaawfkhuuidyalgzrqbm`: 202612240001_social **is applied**. The new tables exist and `request_friend` exists.
- Render API: still on main. `/health` is ok. `/v1/me` and `/v1/codes/join` return 404, because the social routes are not deployed.
- Web (Cloudflare Workers): 200, still the main build.
- So the database is ahead of the code. The old app keeps working, because the migration only adds things, and the old RPC names used by main (trip_action, trip_snapshot, share_location, member_locations, answer_join, …) still exist. The new friend and invite features only appear once the API and web are deployed from this branch.

## Mobile
- EAS: no `extra.eas.projectId` yet. Run `eas login` and then `eas init` (needs the owner's Expo account).
- eas.json has these profiles:
  - development, development-simulator
  - preview: internal distribution, iOS ad hoc
  - production
- TestFlight: `submit.production` is empty. It needs an Apple Developer Program membership (paid). After that, run `eas build -p ios --profile production` and then `eas submit -p ios`.

## Left for the owner
1. Review, then merge feat/multiplayer into main. This redeploys the Render API.
2. Redeploy the web build: Cloudflare Workers, from outside the repo.
3. On Render, set `EXPO_PUSH_ENABLED` and `EXPO_ACCESS_TOKEN` if push should go out.
4. In Supabase → Realtime settings, turn "Allow public access" off. The private trip channels need it off.
5. `eas login` / `eas init`. For TestFlight: Apple Developer membership, then build and submit.
