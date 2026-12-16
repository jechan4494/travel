# TripQuest

한국어 iPhone 여행 탐험 앱의 개발 소스다. FastAPI가 여행 데이터와 Google Places 요청을 처리하고 Supabase가 인증, PostgreSQL, 실시간 변경 알림, 비공개 사진 저장을 담당한다. 첫 로그인과 여행 생성은 인터넷이 필요하다. 이전에 열어 본 여행의 데이터와 퀘스트 완료 대기는 기기 파일에 보관한다.

국가와 도시는 직접 입력한다. 여행지 IANA 시간대를 확인하고 YYYY-MM-DD 형식으로 기간을 지정한다. 지도 키가 없으면 여행 카드에서 외부 Google 지도를 열 수 있다. 앱 내 지도와 일회성 현재 위치 확인은 키를 넣은 네이티브 빌드가 필요하다. 장소 검색과 저장은 로그인한 계정 여행에서만 사용한다.

지도에서 중심을 옮긴 후 음식점, 상점, 관광지를 선택하면 [Nearby Search](https://developers.google.com/maps/documentation/places/web-service/nearby-search)에 중심 좌표를 보내 반경 1km 안에서 최대 12곳을 요청한다. Google Place ID를 저장한 뒤 별명을 정하고 GPS 또는 수동으로 방문을 기록할 수 있다. 탐험에서 선택한 여행이 퀘스트, 일정, 경비, 도감에 연결된다.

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
- 웹 번들은 `npx.cmd expo export --platform web`으로 확인한다. 현재 전체 ESLint는 `src/features/itinerary/Overview.tsx`의 기존 ref 접근 오류로 실패한다. 실제 Supabase 권한과 Google API 동작은 별도 계정으로 검증해야 한다.

## 버전 선택 근거

[Expo SDK 58 템플릿](https://github.com/expo/expo/blob/sdk-58/templates/expo-template-default/package.json)과 [네이티브 모듈 목록](https://github.com/expo/expo/blob/sdk-58/packages/expo/bundledNativeModules.json)에 맞춰 React 19.3.0, React Native 0.88.2, TypeScript 6.0.3, Gesture Handler 3.3, Reanimated 4.7.1, Worklets 0.13.0과 SVG 15.16.0을 지정했다. 실제 npm 의존성 해석은 미확인이다.

[Router 설치](https://docs.expo.dev/router/installation/)와 [탭 구성](https://docs.expo.dev/router/advanced/tabs/), [Reanimated 설정](https://docs.expo.dev/versions/latest/sdk/reanimated/), [ESLint 설정](https://docs.expo.dev/guides/using-eslint/)을 참고했다. Zustand는 UI 선택, TanStack Query는 여행과 장소 조회, SecureStore는 인증 세션을 담당한다.

## Phase 2 외부 설정

유료 설정과 외부 배포는 사전 승인 후 진행한다. 설정을 바꾸면 Metro를 재시작하고 네이티브 키 변경 시 앱을 다시 빌드한다.

1. 로컬에 .env가 없을 때만 `Copy-Item .env.example .env`로 복사한다. 저장소에 키나 서명 파일을 추가하지 않는다.
2. [Supabase 인증 안내](https://supabase.com/docs/guides/auth/quickstarts/react-native)에 따라 개발 프로젝트를 만들고 HTTPS URL과 sb_publishable_ 키를 EXPO_PUBLIC_SUPABASE_URL과 EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY에 넣는다. 이메일 인증과 확인 페이지를 설정한다. supabase/migrations의 SQL을 파일명 순서로 적용한다. 별도 로컬 테스트 DB에서 supabase/tests/isolation.sql을 실행해 사용자 격리, 중복 저장, 호출 한도를 확인한다. secret 또는 service_role 키는 모바일에 넣지 않는다.
3. Google Cloud에서 프로젝트와 결제 연결을 확인하고 Maps SDK for iOS와 Places API (New)를 활성화한다. Android와 Routes는 필요할 때 추가한다. [키 제한 지침](https://developers.google.com/maps/api-security-best-practices)에 따라 GOOGLE_MAPS_IOS_API_KEY는 IOS_BUNDLE_IDENTIFIER와 iOS SDK로, Android 키는 패키지명과 서명 SHA-1 및 해당 SDK로 제한한다. 모바일 키는 빌드 결과에서 추출 가능하다. app.config.js가 설정을 읽으므로 로컬과 EAS 빌드 환경에 동일한 값을 지정한다.
4. Places용 별도 키는 Places API (New)만 허용하고 FastAPI 서버의 `GOOGLE_PLACES_API_KEY`에만 등록한다. 서버는 Supabase 사용자 토큰을 확인한 뒤 PostgreSQL RPC로 앱 전체 공유 한도를 원자적으로 예약한다. Text Search, Nearby Search, Place Details, 사진은 각각 월 800회·일 100회, 자동완성은 월 8,000회·일 300회다. 한도를 채우면 Google 요청을 차단하며 실제 요청 실패와 재시도도 사용량으로 센다. 상세 화면을 열 때만 리뷰·평점·사진 메타데이터를 요청하고 사진 미디어는 사용자가 눌렀을 때만 요청한다. 설정의 Google Places API 사용량에서 남은 호출을 확인한다. Google Maps 정책에 맞춰 작성자 출처와 원문 링크를 표시하고 Place ID 외 응답 데이터는 저장하지 않는다.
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
