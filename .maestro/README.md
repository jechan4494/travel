# Maestro flows

Taps through the real app the way a person does. [Maestro](https://github.com/mobile-dev-inc/Maestro) is Apache-2.0 and is not
a dependency of the app: install the CLI (checked with 2.14.0, needs Java 17 or later).

- `steps/` what is done, shared by phone and web
- `app/` an installed build on an emulator or a phone
- `web/` the web app from `expo start --web`

**Only against the local stand-in backend** (`tests/e2e/README.md`): every run signs up a new account. The build under test must
have been made with `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_API_URL` pointing at it, never with a profile of `eas.json`, which
uses the real one.

    export MAESTRO_CLI_NO_ANALYTICS=1
    maestro --platform web test --headless --screen-size 390x1000 -e APP_ID=web -e NICKNAME=mina \
      -e EMAIL="m$(date +%s)@example.test" .maestro/web/01-first-trip.yaml
    maestro test -e APP_ID=com.jeongchan.osakatravel.dev -e NICKNAME=mina -e EMAIL="m$(date +%s)@example.test" .maestro/app/01-first-trip.yaml

Checked so far: `web/01-first-trip.yaml` passes. `app/01-first-trip.yaml` has **not been run**: the machine it was written on has no
emulator or phone. Two people at once, live location, lost connections and dragging are covered by `tests/e2e/flow/pair.mjs`.

Writing steps
- Fields: `id: "field-<label>.*"`, with a dot for each space. Buttons and tabs: their words.
- Controls that are only an icon need a `testID` equal to their label: the web finds them by id, phones by either.
- Type in Latin letters: Maestro cannot type Hangul on Android. Composition is checked by `pair.mjs` with `RUN=keys`.
