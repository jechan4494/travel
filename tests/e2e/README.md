# 로컬 다중 사용자 E2E

운영 Supabase/Render를 건드리지 않고, **이 컴퓨터 안에서만** 3명(A 찬이, B 혜지, C 외부인)이 각자 브라우저 세션으로
가입부터 여행 나가기까지 실제 화면을 조작합니다. 테스트 계정은 로컬 Postgres에만 만들어지고 실행할 때마다 지워집니다.

구성
- `localbase.mjs` — Supabase 대체(로컬 전용): 실제 Postgres에 `supabase/migrations`를 모두 적용하고
  auth(가입/로그인/토큰), REST(rpc·테이블, 호출자 권한과 RLS 그대로), storage(업로드/서명 URL, storage 정책 그대로),
  realtime(비공개 채널 권한은 `realtime.messages` 정책으로 판정, postgres_changes는 구독자별 RLS 확인)을 흉내 냅니다.
  실제 Supabase와 100% 같지는 않습니다(아래 한계).
- `drive.mjs` — 사람마다 독립된 브라우저 컨텍스트(쿠키·저장소 분리)를 만들어 화면을 누르고 스크린샷을 남깁니다.
- `steps/run.mjs` — 가입·온보딩 → 친구 코드 요청/수락 → 여행 생성+초대 → 알림 → 참여 → C 차단 확인 → 장소 추가 →
  퀘스트 생성(상대 화면에 실시간 반영) → 퀘스트 완료 → 위치 공유(동의, 모의 GPS 이동, 실시간 채널 수신) →
  C의 API·실시간 채널 접근 거부 → 공유 중지 → 여행 나가기(이후 접근 거부) → 로그아웃/재로그인 후 데이터 유지
- `steps/photo.mjs` — 프로필 사진 업로드/미리보기, 외부인 열람·다른 폴더 업로드 거부, 삭제
- `steps/net.mjs` — 오프라인 배너, API 서버 중단 시 안내와 자동 복구(무한 로딩 없음)

실행(Windows Git Bash 기준, PostgreSQL 18 설치 필요)
```sh
cd tests/e2e && npm install
PG="/c/Program Files/PostgreSQL/18/bin"
"$PG/initdb.exe" -D pgdata -U postgres -A trust -E UTF8 --locale=C
"$PG/pg_ctl.exe" -D pgdata -o "-p 55499 -c listen_addresses=127.0.0.1" -l pg.log start
node localbase.mjs "$(cd ../.. && pwd)" --reset &            # http://127.0.0.1:54400
(cd ../.. && SUPABASE_URL=http://127.0.0.1:54400 SUPABASE_PUBLISHABLE_KEY=sb_publishable_local_e2e \
  SUPABASE_SECRET_KEY=sb_secret_local_e2e APP_ENV=development EXPO_PUSH_ENABLED=0 \
  .venv/Scripts/python -m uvicorn server.main:app --port 8100 &)
(cd ../.. && EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:54400 EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_local_e2e \
  EXPO_PUBLIC_API_URL=http://127.0.0.1:8100 npx expo start --web --port 8081 &)
"/c/Program Files/Google/Chrome/Application/chrome.exe" --headless=new --remote-debugging-port=9333 \
  --user-data-dir="$PWD/chrome" about:blank &
node drive.mjs steps/run.mjs      # 스크린샷: tests/e2e/shots
```
`steps/*`를 다시 돌릴 때는 `localbase.mjs ... --reset`으로 DB를 비우세요(같은 이메일로 다시 가입하므로).
`http://127.0.0.1` Supabase/API는 개발 빌드(`__DEV__`)와 `APP_ENV`≠production에서만 허용됩니다.

한계(실제 Supabase와 다른 점)
- 인증 메일 확인 없음(가입 즉시 로그인). 운영은 메일 확인이 켜져 있을 수 있습니다.
- Realtime은 프로토콜 일부만 구현(presence 없음). 권한 판정은 같은 정책을 쓰지만 서버 구현은 다릅니다.
- 웹 화면만 검증합니다. iPhone 백그라운드 위치, 푸시, 카메라, 사진 보관함은 실제 기기에서 확인해야 합니다.

## The guide after a new trip (flow/)

`flow/main.mjs` and `flow/variants.mjs` tap through the real web app on phones of their own (Playwright, installed Chrome): a new
trip, the 묵을곳 popup, the first quests from the map, the partner's phone and a relaunch; then a day trip (`RUN=day`), one night
(`one`), 묵을곳 undecided (`later`) and several 묵을곳 (`many`). They need `localbase.mjs`, the API and `expo start --web` pointed at
each other as above, never production. `OUT` is where results, screenshots and videos go, `LABEL` names the run.

    RUN=main OUT=e2e-output/flow node tests/e2e/flow/main.mjs
    RUN=day  OUT=e2e-output/flow node tests/e2e/flow/variants.mjs

`flow/tutorial.mjs` does the same for the tutorial of a first trip (`src/features/tutorial`): every step of an overnight trip
(`RUN=full`), a day trip alone on a 320x568 phone (`day`), closing, resuming and replaying (`stop`), and a slow map, a failing
server, no network and a deleted trip (`trouble`). The other flows sign up as someone who has already seen it. `VIDEO=0` leaves out
the videos (they need Playwright's ffmpeg). Start `expo start --web` without `CI=1`, or it keeps serving the code it started with.

To add a guide for a new feature: write a `Guide` in `src/features/tutorial/guides.ts`, add it to `guides`, and mark the control it
points at with `ref={anchor('name')}`. It appears in settings by itself.

On Windows, PostgreSQL reads ~600 time zone files for each new trip (0.7 s idle, over the API's 8 s limit on a busy machine, seen
as a 502). In the test database only, let `trip_guard()` read a copy of `pg_timezone_names` kept in a table.

`flow/pair.mjs` puts two people on one trip and measures how soon what one does shows on the other's untouched screen:
`RUN=sync` (quests, places, 묵을곳, plan, notes, members, simultaneous changes), `RUN=gps` (live location, relaunch, lost network,
background, sharing off), `RUN=net` (offline, background, expired login, another trip) and `RUN=keys` (every text field with a
simulated on-screen keyboard and Hangul composition). `SMALL=1` uses a 320 × 568 phone. The keyboard is the browser's
`visualViewport` made smaller, so real iOS and Android keyboards still have to be checked by hand.

`flow/events.mjs` plays the travel events (docs/events.md) on two phones: `RUN=mates`, `place`, `surprise` (waits over a minute for a
real offer), `queue` and `load` (frames, memory; run it alone, or other tests slow the frames down).
