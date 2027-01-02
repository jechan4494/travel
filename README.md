# TripQuest

두 사람이 실제 지도 위에서 함께 플레이하는 여행 RPG다. 앱을 열면 대시보드 대신 파스텔 월드맵이 전체 화면으로 열리고, 두 사람의 캐릭터가 지도 위에 서 있다. 지도에서 가게·명소 아이콘이나 빈 곳을 눌러 장소를 만들고, 그 자리에 자유롭게 퀘스트를 붙이고, 목적지를 정하면 캐릭터가 경로를 따라 걸어간다. 도착하면 체크인하고 먹은 메뉴, 한 활동, 산 물건을 기록하면 스탬프·도감·업적이 채워진다. FastAPI가 쓰기 요청을 검증하고 Supabase가 인증, PostgreSQL, 실시간 변경 알림, 비공개 사진 저장을 담당한다.

### 지도 게임 구조 (src/features/world)

| 부분 | 역할 |
|---|---|
| `World.tsx` | 전체 화면 지도, 탭 4개(지도·퀘스트·추억·우리), 목적지·미리보기·도착·완료 흐름, 보상 연출 |
| `Chrome.tsx` | 상단 바(여행·Day N·커플 레벨), 장소 검색, 지도 버튼, 미리보기 컨트롤(일시정지·1×/2×/4×·건너뛰기), 하단 탭 |
| `quests.ts`, `challenges.ts` | 퀘스트 유형·단계(방문 예정→이동 중→도착→완료/보류), 다음 목적지, 계획선, 도전 과제 (순수 함수, 테스트 대상) |
| `WorldMap.web.tsx` | 웹(Safari): MapLibre GL JS + OpenFreeMap(OSM) 벡터 타일, 파스텔 스타일(`style.ts`), 캐릭터는 CSS 스프라이트 마커 |
| `WorldMap.native.tsx` | iOS·Android: react-native-maps. iOS는 Apple 지도(키 불필요, Expo Go 가능), Android는 Google Maps 키 필요 |
| `stage.ts`, `motion.ts` | 캐릭터 위치를 프레임마다 보간. 목적지 연출 이동(걷기·달리기→도착→기쁨)과 실시간 GPS 추적을 분리 |
| `characters.ts` | 사람마다 고른 캐릭터(여행 캐릭터 20종 × 남녀, 기본 캐릭터 A·B). 자세한 내용은 `docs/characters.md` |
| `live.ts` | 동의한 경우에만 Supabase Realtime 비공개 채널로 위치 공유. 위치는 DB에 저장하지 않음 |
| `panels/` | 홈 트래커, 검색 결과, 장소, 퀘스트 목록·편집, 기록, 추억(타임라인·앨범·장소·다시보기), 우리(레벨·도전 과제·스탬프·파티), 도감 |
| `ui.tsx`, `theme/tokens.ts`, `components/Icon.tsx` | 디자인 토큰(코랄 #FF766D·민트 #58BCA9·크림 #FFF9F1)과 공용 컴포넌트, RNGH+Reanimated 하단 시트, SVG 아이콘 세트 |

지도 기술 선택: Google Maps Platform 약관은 Places 데이터를 Google 지도가 아닌 지도에 표시하는 것을 금지한다. 커스텀 게임 스타일과 캐릭터 애니메이션을 위해 웹은 MapLibre + OpenStreetMap 데이터로 바꾸고, 장소 검색은 Photon(OSM), 도보 경로는 FOSSGIS OSRM(fair use, 실패 시 직선 연출)을 쓴다. 모두 키와 비용이 없다. 경로 계산은 Turf.js 대신 `motion.ts`의 작은 함수로, 애니메이션은 PixiJS·Three.js 대신 CSS 스프라이트로 처리해 번들과 모바일 Safari 부담을 줄였다. 기존 Google Places 서버 엔드포인트와 한도 RPC는 남아 있지만 앱은 더 이상 호출하지 않는다. 예전에 Google Place ID로만 저장한 장소는 좌표가 없어 지도 핀 없이 목록에만 보인다.

캐릭터: 실제 두 사람을 모델로 한 픽셀아트 시트에서 프레임을 자동 추출해 쓴다(`python scripts/sprites/extract_sprites.py`, 자세한 내용은 [캐릭터 스프라이트](docs/characters.md)). 지도에서는 두 캐릭터가 각자 렌더링되며 짧은 시간차와 최대 8m 간격으로 함께 걷고, 이동 방향에 맞춰 돌아서며, 탭하면 말풍선 대사를 한다. 목적지 이동은 시뮬레이션(1×·2×·4×, 건너뛰기)이고 실제 이동은 GPS 모드다. GPS는 오차 범위 안의 흔들림을 무시하고 퀘스트 장소 반경에 들어오면 완료를 안내한다. 시뮬레이션으로 도착한 방문은 '가상 방문'으로 따로 기록되며 경험치가 없다. 실제 방문은 30 XP를 준다.

화면 구성: 위쪽에 여행 칩(Day N)과 커플 아바타·공동 레벨, 그 아래 장소 검색, 오른쪽에 지도 도구(따라가기·내 위치), 아래에 끌어 올리는 시트(접힘·절반·전체)와 탭 4개가 있다. 접힌 시트는 지금 퀘스트·다음 행동 버튼·진행률만 보여 지도가 화면의 약 75~80%를 쓴다. 시트는 손잡이·머리에서만 끌리므로 지도 제스처와 겹치지 않는다. 선은 세 종류다: 민트 점선은 계획(열린 퀘스트 순서), 코랄 대시는 지금 목적지까지 경로, 파란 실선은 실제 GPS 기록(내 위치, 정확도 50m 이내만). 오후 7시부터 오전 6시까지는 밤 월드 팔레트를 쓴다. 글꼴은 제목에 OFL 라이선스의 Jua, 본문에 시스템 글꼴이다. 자세한 흐름은 [여정 구조](docs/journey.md).

참고한 [waypoint](https://github.com/the-geeky-couldron/waypoint)는 GPL-3.0인 Kotlin Android 앱이라 코드·스타일·아이콘을 가져오지 않았다. MapLibre에 직접 만든 게임형 스타일을 얹는 방식, 고정된 카메라 기울기, 하단 도구 메뉴, 낮·밤 변형 같은 아이디어만 참고해 독자적으로 구현했다. 지도 색은 개발 서버 브라우저 콘솔에서 `copy(JSON.stringify(__tripquest.style()))`로 스타일 JSON을 복사해 [Maputnik](https://maputnik.github.io/editor)에서 열어 다듬은 뒤 `src/features/world/style.ts`의 팔레트에 옮기면 된다.

MapLibre 6은 워커 파일을 자기 모듈 옆에서 찾기 때문에 Metro 번들에서는 경로가 사라진다. `npm install` 때 `scripts/copy-maplibre-worker.mjs`가 워커를 `public/maplibre-gl-worker.js`로 복사하고 `setWorkerUrl`이 그 파일을 가리킨다(git 제외 파일).

웹 위치 기능(GPS 체크인, 실시간 추적, 위치 공유)은 브라우저 정책상 HTTPS에서만 동작한다. LAN의 http 주소로 Safari를 테스트할 때는 수동 방문 기록과 목적지 연출 이동을 사용한다.

코드 작성과 실제 서비스 검증은 구분한다. [최종 점검표 및 현재 제약](docs/final-check.md)에 서버, DB, iPhone 검증 항목과 오프라인·사진 저장 범위를 정리했다. 서버를 띄우지 않는 검사는 npm.cmd run verify:offline 으로 실행한다.

[아키텍처](docs/architecture.md) · [로드맵과 검증 기준](docs/roadmap.md)

## Windows PowerShell에서 시작하기

Node.js 24 LTS 최신 패치, npm, Git과 npm 레지스트리 접근이 필요하다. 첫 설치 전에는 잠금 파일이 없다. 설치와 검증이 끝나면 package-lock.json을 함께 버전 관리하고 이후 npm ci를 사용한다.

```powershell
npm.cmd install
npx.cmd expo install --check
npx.cmd expo-doctor
npm.cmd run check
npx.cmd expo export --platform ios --output-dir dist
npm.cmd run web
npm.cmd start
```

Safari 웹 테스트는 `npm.cmd run web`으로 시작한다. PC와 iPhone을 같은 Wi-Fi에 연결하고 터미널이 표시한 LAN 주소를 Safari에서 연다. 이 경로는 Expo Go 없이 로그인, 세션 유지, 장소 검색을 확인한다. 네이티브 iPhone 앱을 시험할 때만 Expo Go 또는 별도 개발 빌드가 필요하다. Windows에서 iOS 시뮬레이터는 실행할 수 없다. eas.json은 내부 배포와 운영 빌드용 초안이다. 실제 빌드 전 고유 번들 ID, EAS 프로젝트 연결, Apple 서명 및 비용을 확인한다. 자동 배포 설정은 없다.

- npm.cmd test는 모듈 설치 없이 Node 내장 테스트로 실행한다. npm.cmd run format은 Prettier로 소스를 정리한다.
- 실기기에서 탐험 → 나머지 탭 순서와 레이블, 가이드 열기와 닫기, 상단 설정에서 세 모드 변경 및 시스템 전환, 작은 화면과 큰 글씨에서 스크롤과 하단 안전 영역을 확인한다.
- 웹 번들은 `npx.cmd expo export --platform web`으로 확인한다. 실제 Supabase 권한과 Google API 동작은 별도 계정으로 검증해야 한다.

## 버전 선택 근거

[Expo SDK 58 템플릿](https://github.com/expo/expo/blob/sdk-58/templates/expo-template-default/package.json)과 [네이티브 모듈 목록](https://github.com/expo/expo/blob/sdk-58/packages/expo/bundledNativeModules.json)에 맞춰 React 19.3.0, React Native 0.88.2, TypeScript 6.0.3, Gesture Handler 3.3, Reanimated 4.7.1, Worklets 0.13.0과 SVG 15.16.0을 지정했다. 실제 npm 의존성 해석은 미확인이다.

[Router 설치](https://docs.expo.dev/router/installation/), [Reanimated 설정](https://docs.expo.dev/versions/latest/sdk/reanimated/), [ESLint 설정](https://docs.expo.dev/guides/using-eslint/)을 참고했다. Zustand는 UI 선택, TanStack Query는 여행과 장소 조회, SecureStore는 인증 세션을 담당한다.

## Phase 2 외부 설정

유료 설정과 외부 배포는 사전 승인 후 진행한다. 설정을 바꾸면 Metro를 재시작하고 네이티브 키 변경 시 앱을 다시 빌드한다.

1. 로컬에 .env가 없을 때만 `Copy-Item .env.example .env`로 복사한다. 저장소에 키나 서명 파일을 추가하지 않는다.
2. [Supabase 인증 안내](https://supabase.com/docs/guides/auth/quickstarts/react-native)에 따라 개발 프로젝트를 만들고 HTTPS URL과 sb_publishable_ 키를 EXPO_PUBLIC_SUPABASE_URL과 EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY에 넣는다. 이메일 인증과 확인 페이지를 설정한다. supabase/migrations의 SQL을 파일명 순서로 적용한다. 별도 로컬 테스트 DB에서 supabase/tests/isolation.sql을 실행해 사용자 격리, 중복 저장, 호출 한도를 확인한다. secret 또는 service_role 키는 모바일에 넣지 않는다.
3. (Android 앱 지도에만 필요) Google Cloud에서 프로젝트와 결제 연결을 확인하고 Maps SDK를 활성화한다. iOS 앱은 Apple 지도, 웹은 MapLibre를 쓰므로 키가 없어도 된다. Android와 Routes는 필요할 때 추가한다. [키 제한 지침](https://developers.google.com/maps/api-security-best-practices)에 따라 GOOGLE_MAPS_IOS_API_KEY는 IOS_BUNDLE_IDENTIFIER와 iOS SDK로, Android 키는 패키지명과 서명 SHA-1 및 해당 SDK로 제한한다. 모바일 키는 빌드 결과에서 추출 가능하다. app.config.js가 설정을 읽으므로 로컬과 EAS 빌드 환경에 동일한 값을 지정한다.
4. (현재 앱에서 사용하지 않음) 서버의 Google Places 엔드포인트를 다시 쓸 경우 Places용 별도 키는 Places API (New)만 허용하고 FastAPI 서버의 `GOOGLE_PLACES_API_KEY`에만 등록한다. 서버는 Supabase 사용자 토큰을 확인한 뒤 PostgreSQL RPC로 앱 전체 공유 한도를 원자적으로 예약한다. Text Search, Nearby Search, Place Details, 사진은 각각 월 800회·일 100회, 자동완성은 월 8,000회·일 300회다. 한도를 채우면 Google 요청을 차단하며 실제 요청 실패와 재시도도 사용량으로 센다. 상세 화면을 열 때만 리뷰·평점·사진 메타데이터를 요청하고 사진 미디어는 사용자가 눌렀을 때만 요청한다. 설정의 Google Places API 사용량에서 남은 호출을 확인한다. Google Maps 정책에 맞춰 작성자 출처와 원문 링크를 표시하고 Place ID 외 응답 데이터는 저장하지 않는다.
5. Google Cloud의 API별 할당량과 사용량 대시보드, Billing 예산 경고 수신자를 설정한다. 예산 경고 자체로 청구가 중단되지는 않는다. Supabase 사용량과 함수 오류도 점검한다.

## FastAPI 개발 서버

프로젝트 루트에서 Python 3.12로 실행한다. 앱과 서버의 환경 파일은 분리한다. 서버의 `server/.env`에는 `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, 서버 전용 `SUPABASE_SECRET_KEY`, `GOOGLE_PLACES_API_KEY`를 설정한다. Supabase secret key와 Google Places 키는 FastAPI 서버에만 둔다. Safari 로컬 테스트에서 루트 `.env`의 `EXPO_PUBLIC_API_URL`은 PC의 사설 IP와 FastAPI 포트로 지정한다. iPhone과 PC가 같은 Wi-Fi에 있어야 하며, FastAPI는 LAN 접속을 위해 `0.0.0.0`에 바인딩한다. 개발 CORS는 사설 IPv4 네트워크 주소를 허용한다.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r server/requirements-test.txt
if (!(Test-Path server/.env)) { Copy-Item server/.env.example server/.env }
# server/.env 설정 후
.\.venv\Scripts\python.exe -m unittest server.test_services server.test_routes
.\.venv\Scripts\python.exe -m uvicorn server.main:app --env-file server/.env --host 0.0.0.0 --port 8001
```

로컬 API 문서는 http://127.0.0.1:8001/docs 에서 확인한다. GET /health는 프로세스 응답만 검사한다. /v1 아래는 모두 Supabase 사용자 Bearer 토큰이 필요하다.

| 경로 | 메서드 | 기능 |
|---|---|---|
| /v1/trips | GET, POST | 목록과 생성 |
| /v1/trips/{trip}?revision={revision} | PUT, DELETE | 수정과 삭제, 변경 충돌 시 409 |
| /v1/trips/{trip}/places | GET, POST | 저장 목록과 Place ID 등록 |
| /v1/trips/{trip}/places/{saved_id} | DELETE | 저장 취소 |
| /v1/places/search | POST | 자동완성, 텍스트, 상세, 주변 검색 |
| /v1/places/photo | POST | 장소 사진 URI 요청 |
| /v1/join | POST | 일회용 초대 코드 사용 |
| /v1/trips/{trip}/snapshot | GET | 멤버, 퀘스트, 방문, 일정, 일기, 경비와 활동 조회 |
| /v1/trips/{trip}/actions | POST | request_id, operation, payload로 트랜잭션 실행 |

## Supabase 개발 DB 적용 및 확인

전용 개발 프로젝트에서 [Supabase CLI](https://supabase.com/docs/reference/cli/supabase-db-push)로 아래 순서대로 진행한다. SQL을 대시보드에서 먼저 실행한 경우에는 중복 적용하지 않는다. CLI의 db push는 연결된 개발 DB에만 마이그레이션을 적용한다.

```powershell
supabase login
supabase link --project-ref $env:SUPABASE_PROJECT_REF
supabase db push --dry-run
# 대상 개발 프로젝트와 대기 중인 마이그레이션을 확인한 뒤 적용
supabase db push
# FastAPI 서버 실행 후 별도 터미널에서 확인
npm.cmd run verify:server
```

서버 검사는 Auth, 익명 접근 차단, 테이블 조회 권한, FastAPI 여행 조회와 검색 입력 검증을 확인한다. 인증 검사용으로 개발 사용자 세션의 짧은 수명 access token을 TRIPQUEST_TEST_JWT 프로세스 환경변수에만 제공하고 검사 후 제거한다. 토큰이나 비밀 키를 채팅에 붙여넣지 않는다. 실제 Google 요청과 데이터 변경은 발생하지 않는다. 두 계정 간 격리와 쓰기 충돌은 별도 테스트 DB의 supabase/tests/isolation.sql에서 검증한다.

## 여기 어때?

장소를 열고 **여기 어때?**를 누르면 여행 메이트에게 이름과 함께 알림이 간다. 메이트는 지도 위 카드, 알림, 장소 화면 어디서든 **좋아!** 또는 **글쎄**로 답하고 같은 화면에서 이야기를 나눈다. 한 명이라도 좋다고 하면 들를 곳에 추가되어 여행 일정의 "들르기로 한 곳"에 보이고, 모두 글쎄라고 하면 이번에는 안 들르는 곳이 된다. 혼자인 여행에서는 바로 **들를 곳에 추가**한다. 걸어가는 길은 같은 화면의 "걸어가는 길 보기"로 연다.

저장: `place_asks`, `place_ask_answers` (`supabase/migrations/202701050001_place_asks.sql`, 되돌리기 `supabase/rollback/202701050001_place_asks_down.sql`). 두 표는 함수로만 바꿀 수 있다. 시험: `supabase/tests/place_asks.sql`, `RUN=ask node tests/e2e/flow/pair.mjs`.

## 장소 정보와 언어

장소를 열면 이름 옆 지구본 버튼으로 10개 언어(한국어, English, 日本語, 简体中文, 繁體中文, Español, Français, Deutsch, ไทย, Tiếng Việt) 중 하나로 이름·소개·분류·영업시간·주소를 본다. 기본 언어는 설정 › 장소 정보 언어. 구조, 비용, AI 요약 켜는 법은 [docs/place-info.md](docs/place-info.md)를 본다.

## 멀티플레이어 (친구·그룹 여행·알림·실시간 위치)

설치, Supabase 설정, 개발 빌드, 3계정 테스트 시나리오는 [docs/multiplayer.md](docs/multiplayer.md)를 보세요.
