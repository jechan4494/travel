# 야간 자율 작업 보고서 (2026-12-23)

> 운영 DB, Render, Cloudflare 웹, GitHub 원격에는 아무것도 하지 않았습니다(push·병합·배포·유료 리소스 없음).
> 모든 작업은 `D:\Projects\travel`의 `feat/multiplayer` 브랜치에서 했고, 커밋은 로컬에만 있습니다.

## 1. 전체 작업 요약

| 단계 | 결과 |
|---|---|
| 0 백업 | `D:\Backups\travel\20261223-014534`에 작업 트리 전체(.env 포함)를 복사했습니다. git bundle(검증 OK), 미커밋 diff, 상태 목록도 함께 저장했습니다. 접근 권한은 본인 계정과 SYSTEM만 갖습니다. |
| 1 D 이전 | `D:\Projects\travel`로 옮겼습니다. 파일 384개, `git diff`, .env 해시가 원본과 모두 같습니다. node_modules와 .venv는 D에서 새로 만들었습니다. |
| 2 캐시/용량 | npm·pip·Gradle 캐시를 D로 바꿨습니다. C 여유 공간은 0.58GB에서 약 8.3~8.9GB로 늘었다가, 저녁 기준 6.3GB입니다. 목표 10GB는 안전한 정리만으로는 미달이라 삭제 후보 목록으로 넘겼습니다. |
| 3 보안 | npm audit 16건(High 11, Moderate 5)을 3건(Moderate)으로 줄였습니다. 그런데 **밤사이 domutils 권고가 새로 나와 High 2건이 다시 생겼습니다**(7절). `--force`도, SDK 다운그레이드도 쓰지 않았습니다. |
| 4 코드 품질 | 실제로 확인된 누수와 경쟁 조건 8건을 고쳤습니다. World.tsx 일부를 분리했습니다. |
| 5 UI | 22개 화면을 4개 폭(375/390/393/430)과 다크 모드에서 스크린샷으로 확인했습니다. 2건을 고쳤습니다(전후 스크린샷 있음). |
| 6 실제 DB 검증 | 공식 Supabase는 Docker와 CLI가 없어 보류했습니다. 대신 **실제 PostgreSQL 18**에서 SQL 전체, 업그레이드, 롤백, 동시성 14개 시나리오를 통과했습니다. |
| 7 다중 사용자 | 3계정(찬이·혜지·외부인) 브라우저 E2E, 사진 권한, 네트워크와 서버 장애 복구를 모두 통과했습니다. 동시 요청 테스트에서 버그 1건을 찾아 고쳤습니다. |
| 8 배포 준비 | 설정 파일을 점검했습니다. 로그인이나 결제가 필요한 단계는 14절에 정리했습니다. |
| 9 최종 테스트 | 12개 항목 중 11개 통과. npm audit만 실패했습니다(새 High 권고, 8절). |
| 10 커밋 | 로컬 커밋 9개 (10절) |

## 2. 프로젝트 경로
- 기존: `C:\Users\82102\travel`. 소스는 그대로 두고 재생성 가능한 node_modules, .venv, dist, .expo만 지웠습니다.
- 이전: **`D:\Projects\travel`**. 앞으로는 여기서 작업하세요.
- 백업: `D:\Backups\travel\20261223-014534`
  - `worktree\`: 작업 트리 전체
  - `travel-all.bundle`
  - `uncommitted.patch`
  - `status.txt`
  - `untracked.txt`
  - `HEAD.txt`
- 하드코딩된 `C:\Users\...` 경로는 소스에 없었습니다. 새 스크립트는 모두 `$PSScriptRoot` 기준입니다.

## 3. C 드라이브 여유 공간
| 시점 | 여유 공간 |
|---|---|
| 시작 | 0.58 GB |
| npm 캐시(5.2GB)·pip 캐시 정리 후 | 6.0 GB |
| Temp의 테스트용 브라우저 프로필 23개·metro-cache 정리 후 | 6.9 GB |
| Gradle 캐시(1.1GB)를 D로 **이동** 후 | 8.1 GB |
| C 원본의 node_modules·.venv·dist·.expo 정리 후 | 8.8~8.9 GB |
| 새벽 작업 종료 시점 | 약 8.3 GB |
| 최종 확인(12/23 저녁) | **6.3 GB** (낮 동안 PC를 쓰면서 다른 프로그램이 C를 다시 사용) |

- 10GB까지 남은 양은 `docs/cleanup-candidates.md`에 있습니다(CrashDumps, electron 캐시 등).
- `C:\Users\82102\.cache\anny`(1.9GB)는 어떤 프로그램 것인지 몰라 건드리지 않았습니다.

## 4. D 드라이브로 옮긴 캐시
| 도구 | 새 경로 | 설정 방법(공식 방식) |
|---|---|---|
| npm | `D:\DevCache\npm` | `npm config set cache ... --location=user` (사용자 `.npmrc`) |
| pip | `D:\DevCache\pip` | 사용자 환경변수 `PIP_CACHE_DIR` |
| Gradle | `D:\DevCache\gradle` | 사용자 환경변수 `GRADLE_USER_HOME` (기존 캐시는 이동) |
| Metro/Expo 임시 파일, 테스트 브라우저 | `D:\DevCache\temp` | 스크립트에서 `TMP`/`TEMP` 지정(전역 TEMP는 바꾸지 않음) |
| Python 가상환경 | `D:\Projects\travel\.venv` | D에서 다시 만듦 |
| 테스트용 PostgreSQL 데이터 | `D:\Projects\travel\tests\e2e\pgdata` | (git 제외) |

- 이전 설정값은 `D:\Backups\travel\cache-settings-before.txt`에 기록했습니다. 되돌리는 명령도 같은 파일에 있습니다.

## 5. 수정한 기능
- **iPhone 폭 UI:** 여행 목록, 여행 편집, 설정 화면이 예전 초록 팔레트를 쓰고 있었습니다. 지도와 같은 크림·코랄 톤으로 맞췄고, 라이트와 다크 모두 WCAG AA 대비를 확인했습니다.
- **친구 코드 입력 줄:** 375px에서 QR 버튼이 카드 밖으로 밀려나던 문제를 고쳤습니다.
- **폴링 줄이기:** 혼자인 여행은 처음 10분만 4초마다 확인하고, 이후에는 30초마다 확인합니다. 전에는 무기한 4초마다 확인해서 Render 무료 서버가 잠들지 못했습니다.
- **World.tsx 분리:** 알림 효과(활동, 가고 싶은 곳, 레벨/배지)를 `useTripNotices.ts`로 분리했습니다(794줄에서 743줄로).
- **실행 스크립트 4개:** `start-dev.ps1`, `start-server.ps1`, `run-tests.ps1`, `check-environment.ps1`

## 6. 발견하고 해결한 버그
| # | 버그 | 영향 | 수정 |
|---|---|---|---|
| 1 | 백그라운드 위치 전송이 지도와 같은 실시간 채널을 받아 쓴 뒤 **지워 버림** | 앱이 살아 있을 때 위치가 전송될 때마다 실시간 공유가 끊기고 다시 연결됨. 그 사이 상대 위치를 놓침 | 자기가 만든 채널만 제거 |
| 2 | Sync 채널이 같은 이름으로 재구독될 때 **이벤트를 조용히 잃음** | 파트너 참여나 여행 이름 변경 뒤 실시간 동기화가 멈추고 폴링만 남음 | 여행 목록을 ref로 읽어 불필요한 재구독 제거 |
| 3 | 서로 동시에 친구 요청을 보내면 친구가 된 뒤에도 **대기 요청이 남음** | 이미 친구인데 "요청 대기" 표시 | DB 함수에서 친구 여부 확인을 잠금 뒤로 이동(실제 PG 동시성 테스트로 발견·검증) |
| 4 | 여행을 바꾸면 **이전 여행의 마지막 활동 알림이 다시 뜸** | 잘못된 토스트와 애니메이션 | 여행별로 기록 |
| 5 | 혼자인 여행이 **무기한 4초 폴링** | 분당 약 30회 요청, 무료 서버가 잠들지 못함 | 10분 뒤 30초 간격 |
| 6 | 앱으로 돌아올 때 같은 데이터를 **여러 번 요청**하고 진행 중이던 요청을 취소 | 불필요한 트래픽 | `refetchOnWindowFocus: true`, `cancelRefetch: false` |
| 7 | 공유 중에 여행을 바꾸거나 로그아웃하면 상대 화면에 **멈춘 "실시간" 캐릭터**가 2분간 남음 | 혼란 | 채널을 정리할 때 stop 전송 |
| 8 | 권한 창이 떠 있을 때 GPS를 끄고 거부하면 GPS가 **켜진 것처럼** 보임 | 상태 표시 오류 | 중지 후에는 문제를 보고하지 않음 |
| 9 | 절전 모드를 바꾸다 실패하면 저장된 설정과 실제 동작이 어긋나고 **처리되지 않은 Promise 오류**가 남 | 설정 불일치 | 성공한 뒤에 저장, 실패하면 이전 설정 유지 |
| 10 | 기존 E2E(`scripts/e2e-journey.mjs`)가 새 탭 구조와 문구를 몰라 실패. `playwright-core`가 의존성에 없음 | 회귀 테스트 불가 | 새 탭 이름·버튼으로 갱신, devDependency 추가 |

## 7. 보안 취약점
- **조치 전(새벽):** 16건(High 11, Moderate 5). 실제 원인은 3개 패키지였습니다.
  - `plist`
  - `minimatch`
  - `css-what`
  - 나머지 13건은 이 3개 때문에 함께 표시된 상위 Expo 패키지입니다.
- **plist <5.0.1 (High, GHSA-rwwr-mcmf-whxp, 간접 의존성)**
  - 경로: expo → @expo/config-plugins → xcode → simple-plist → plist
  - 빌드할 때 iOS 설정 파일을 다루는 도구에서만 쓰여, 앱 실행 중에는 쓰이지 않습니다.
  - `overrides`로 5.2.2를 적용하고 실제 동작을 확인했습니다.
- **minimatch ≤11.0.7 (Moderate 2건, 간접 의존성)**
  - 경로: expo → @expo/fingerprint → minimatch
  - 빌드할 때만 쓰입니다. 11.0.21로 올렸고, fingerprint 해시가 정상인지 확인했습니다.
- **남은 3건: css-what <8.1 (Moderate)**
  - 경로: react-native-svg(직접 의존성) → css-select → css-what
  - 이 패키지는 `react-native-svg/css` 기능에서만 쓰는데, 앱은 그 기능을 쓰지 않아 **실행 중에 닿는 경로가 없습니다.**
  - 패치된 css-select 7과 css-what 8.1은 ESM 전용이고 API도 달라졌습니다. react-native-svg 15.16의 호환성을 보장할 수 없어 강제로 바꾸지 않았습니다. react-native-svg가 올라가면 다시 확인하세요.
- **최종 실행 때 새로 나온 권고: domutils ≤4.0.2 (High 2건으로 집계, GHSA-42h4-gpjh-8xhf 외 5건)**
  - 경로: react-native-svg → css-select 5.2.2 → domutils 3.2.2 (위 css-what과 같은 경로)
  - 내용: 깊게 중첩된 HTML/XML 문서를 처리할 때 CPU 과다 사용과 스택 오버플로(DoS)
  - 3.x 패치는 없고 4.1 이상에서만 고쳐졌습니다. 4.x는 ESM 전용이고 domhandler 6이 필요해서, CommonJS인 css-select 5에 강제로 넣으면 동작을 보장할 수 없습니다. 그래서 적용하지 않았습니다.
  - 실제 영향: 이 코드는 `react-native-svg/css`(`lib/module/css/css.js`)에서만 불립니다. 앱은 그 경로를 import하지 않아서(`grep` 확인) 번들에 들어가지 않고, 외부 HTML을 처리하지도 않습니다. **실행 중 공격 경로는 없습니다.**
  - 해결 방법: react-native-svg가 css-select 6/7로 올라간 버전이 나오면 `npx expo install react-native-svg`로 올리세요.
  - `scripts/audit-dependencies.mjs`의 High 기준은 **낮추지 않았습니다**. 그래서 CI의 audit 단계는 이 문제가 풀릴 때까지 실패합니다.
- `npm audit --force`, Expo SDK 다운그레이드, 검증 삭제는 하지 않았습니다.
- 확인 결과:
  - `expo install --check`: 최신
  - `expo-doctor`: 20/20
  - 비밀 키 스캔: 398개 파일, 노출 없음


## 8. 전체 테스트 결과
최종 실행: `.\run-tests.ps1 -E2E -Release` (12/23 18:50, D 드라이브). 전체 로그는 `D:\Verification\travel\final-run.txt`에 있습니다.

| 항목 | 결과 | 비고 |
|---|---|---|
| TypeScript typecheck | PASS | |
| ESLint | PASS | |
| 단위 테스트 (`npm test`) | PASS 69/69 | |
| FastAPI 테스트 | PASS 37/37 | |
| SQL: RLS·RPC 8개 파일, 순차 실행, 마이그레이션 업그레이드, 롤백→재적용, 재빌드, 실패 원자성, 동시성 | PASS 14/14 | 실제 PostgreSQL 18 |
| E2E 3계정 (찬이·혜지 역할 + 외부인) | PASS | 친구, 초대, 참여, 외부인 403과 채널 거부, 실시간 장소·퀘스트, 위치 동의, 나가기 후 차단 |
| E2E 사진 권한 3계정 | PASS | 외부인 서명 400, 업로드 403, 삭제된 사진 서명 불가 |
| E2E 네트워크 장애 (`steps/net.mjs`) | PASS (새벽 실행) | 오프라인 배너, 서버 다운 배너, 새로고침 없이 복구 |
| 기존 mock E2E `--flow` 17단계, `--places-gps` 8단계 | PASS | 새 화면 구조에 맞게 선택자와 문구만 갱신(검사 기준은 그대로) |
| 기존 mock E2E `--invite` | **미검증** | 없어진 `/v1/join` API를 흉내 내는 테스트입니다. 새 초대 흐름은 위 3계정 E2E와 SQL 동시성 테스트가 검증합니다. 테스트는 지우지 않았습니다. |
| expo-doctor | 처음 FAIL → 수정 후 **PASS 20/20** | 밤사이 나온 SDK 58 패치 4개를 `expo install`로 적용 |
| expo install --check | 처음 FAIL → 수정 후 **PASS** | 위와 같음 |
| npm audit (High·Critical 없음) | **FAIL** | domutils High 2건(7절). 기준은 낮추지 않음 |
| 비밀 키 스캔 | PASS | 397개 파일 |
| 운영 웹 빌드 (`expo export --platform web`) | PASS | Expo 패치 적용 후 다시 빌드해서도 통과 |
| Expo 패치 적용 후 재확인 | typecheck, lint, 단위 69/69, 웹 빌드 PASS | 3계정 E2E는 패치 전 실행분(패치 버전 차이뿐) |
| iOS 실기기, iOS prebuild | 미실행 | Windows에서는 iOS prebuild를 실행할 수 없습니다. 실기기 확인이 필요합니다. |

## 9. UI 검증 스크린샷 (Phase 5)
- 수정 전: `D:\Verification\travel\before\{375,390,393,430,dark}\*.png`, `layout-report.json`
- 수정 후: `D:\Verification\travel\after\...`
- 기존 E2E 스크린샷: `D:\Verification\travel\legacy-e2e\`
- **화면별 결과**
  - 확인한 화면: 로그인, 회원가입, 온보딩 4단계, 캐릭터 꾸미기, 지도(여행 없음/있음), 장소 만들기·상세, 퀘스트 생성, 퀘스트 목록, 기록(사진) 작성, 여행 일정, 친구, 알림, 여행 목록, 마이페이지, 설정, 키보드 입력 상태
  - 가로 스크롤 버튼 줄은 의도된 동작입니다. 시트를 펼쳤을 때 상단 바와 겹친다는 보고는 시트가 위에 덮이는 정상 동작입니다.
- **남은 UI 과제**
  - 지도와 시트 UI에는 다크 모드가 없습니다. 기기가 다크 모드여도 밝게 보이고, 계정 화면만 다크가 됩니다.
  - 로그아웃 상태 지도에서 지명 라벨과 캐릭터 이름표가 겹칠 때가 있습니다(지도 라벨 충돌, 사소함).
  - Safe Area, 키보드, 카메라, 사진 보관함은 실제 iPhone에서 확인해야 합니다. 웹 에뮬레이션으로는 알 수 없습니다.

## 10. Git 커밋 (feat/multiplayer, 로컬만. push, main 병합, 배포 없음)
| 해시 | 메시지 |
|---|---|
| 8b94209 | feat(social): multiplayer social travel with friends, invites and consented location (이전 세션의 소셜 작업 전체, 백업 시점 그대로) |
| eca7485 | fix(db): leave no pending friend request when two people ask each other at once |
| d7a01ea | fix(realtime): stop channel, GPS and polling leaks and races |
| 8ae768c | fix(ui): match account screens to the app's colors and fit the friend code row |
| 0909fab | build(deps): patch plist and minimatch through overrides; add playwright-core |
| 25f78ec | test: SQL suite on real PostgreSQL, concurrency checks and an iPhone-width UI tour |
| 7cc402a | test(e2e): follow the social navigation in the mocked journey |
| 78ee05e | chore(scripts): PowerShell helpers to check the machine, start the app and run every test |
| 4731fbd | build(deps): take the SDK 58 patch releases expo-doctor asks for |
| (마지막) | docs: overnight report, progress log and cleanup candidates |

- 커밋에서 뺀 것:
  - `.env`, `server/.env`
  - `.bkit/`(플러그인 실행 기록)
  - `safari-test-qr.svg`
  - 테스트 출력(`tests/e2e/*.out`, `*.log`, `pgdata`, `shots`)
  - 스크린샷(D:\Verification에 따로 보관)

## 11. 실제 Supabase 검증 여부
- **공식 Supabase(로컬 스택, Docker 필요): 실행하지 못함.** 이 PC에는 Docker와 Supabase CLI가 없습니다.
  - Docker Desktop을 설치하면 이미지와 볼륨이 기본으로 C 드라이브에 쌓입니다. C 공간이 부족해 설치하지 않았습니다.
  - GitHub Actions `database-security` 작업(`.github/workflows/ci.yml`)이 공식 Supabase CLI로 같은 SQL 테스트를 돌립니다. push하면 그때 공식 환경에서 검증됩니다.
- **대신 실제 PostgreSQL 18에서 검증함** (`tests/e2e/sqltest.mjs`, 14/14, 3회 반복 통과)
  - RLS와 RPC 권한: isolation, adventure, world, journey, join_requests, last_location, verified_arrival, social
  - 마이그레이션 업그레이드: 기존 데이터 보존
  - 롤백 → 스키마 비교 → 재적용: 의도적으로 남기는 컬럼과 제약만 차이
  - 재빌드 결정성
  - 실패한 마이그레이션 원자성: 실제 PostgreSQL 트랜잭션 롤백
  - 동시 요청: 참여 요청 폭주, 이중 승인, 퀘스트 동시 완료(XP 1회), 같은 버전 동시 편집(한쪽만 성공), 상호 동시 친구 요청
- **Auth, Realtime, Storage:** 로컬 대체 서버(`tests/e2e/localbase.mjs`)가 실제 Postgres 정책으로 권한을 판정하는 방식으로 검증했습니다.
  - Realtime 비공개 채널은 `realtime.messages` 정책으로 판정합니다.
  - Storage는 `storage.objects` 정책으로 판정합니다.
  - 공식 서버 구현과 100% 같지는 않습니다(`tests/e2e/README.md`의 한계 참고).

## 12. 운영 배포 준비 상태
| 항목 | 상태 |
|---|---|
| GitHub Actions | CI가 있습니다: DB 보안(공식 Supabase CLI), 타입/린트/테스트, 웹 export, expo-doctor, audit, 비밀 스캔, Docker 헬스체크. audit 스크립트와 비밀 스캔은 로컬에서도 통과했습니다. |
| Render (FastAPI) | `render.yaml`에 `EXPO_PUSH_ENABLED`와 `EXPO_ACCESS_TOKEN`이 추가돼 있습니다. **main에 병합해야 배포됩니다.** |
| Supabase migration | `202612240001_social.sql`은 **운영 미적용**입니다(이번 밤 친구 요청 버그 수정 포함). 적용 순서는 `docs/multiplayer.md` 1절에 있습니다. |
| Supabase Realtime, Storage | 마이그레이션이 publication과 `avatars` 비공개 버킷, 정책을 만듭니다. 대시보드에서 "Allow public access"를 꺼야 합니다. |
| Expo EAS | `eas.json`에 development, development-simulator, preview, production 프로필이 있습니다. `extra.eas.projectId`는 `eas init`으로 직접 만들어야 합니다. |
| iOS Dev/Preview build, TestFlight | Apple Developer 계정(연 99달러)과 본인 로그인이 필요해서 실행하지 않았습니다. |
| Google Maps | iOS는 Apple 지도라 키가 필요 없습니다. Android와 Places를 쓸 때만 키가 필요합니다. |
| Expo Push | 서버 코드(`server/push.py`)는 준비돼 있습니다. `eas init`, APNs 키, `EXPO_PUSH_ENABLED=1`이 필요합니다. |

**PC를 꺼 둔 상태에서 한국이나 일본에서 iPhone 2대로 쓰려면**
- 서버는 이미 PC와 독립적입니다.
  - 웹: Cloudflare Workers
  - API: Render
  - DB: Supabase
- **가장 빠른 방법(추가 비용 0원): 웹 앱을 Safari "홈 화면에 추가"로 쓰기**
  - 단, 새 소셜 기능을 쓰려면 ① 마이그레이션 적용 ② main 병합(Render 배포) ③ 웹을 다시 빌드해 배포해야 합니다.
  - 웹은 화면이 켜져 있는 동안에만 위치를 보냅니다.
- **앱을 닫아도 위치를 공유하고 푸시를 받으려면:** EAS 개발 빌드나 TestFlight가 필요합니다(Apple 계정 필요).
- **Render 무료 플랜 주의:** 15분 동안 요청이 없으면 잠들어서, 첫 요청에 최대 1분이 걸립니다. 앱은 "서버를 깨우는 중" 안내 후 자동으로 재시도합니다. 여행 기간에는 Starter 플랜(약 7달러/월)을 권장합니다.

## 13. 남은 미구현·미검증 사항
- 공식 Supabase 로컬 스택 검증(Docker 필요). CI에 맡겼습니다.
- 지도와 시트 UI의 다크 모드
- iPhone 실기기 항목: 백그라운드 위치, 푸시, 카메라와 QR, 사진 보관함, Safe Area, 키보드
- 토큰 만료와 위치 권한 변경: 코드 경로(`onAuthStateChange` → `stopBackground`, 서버 42501 → 중지)는 확인했지만, 실제 만료 시나리오의 E2E는 없습니다.
- `World.tsx` 추가 분리 후보:
  - 공유 설정: `useSharingControls`
  - 파트너 표시: `usePartnerPresence`
  - 만남 반응: `useMeetings`
  - 상태가 많이 얽혀 있어 회귀 위험이 커서, 이번에는 알림 부분만 분리했습니다.
- css-what Moderate, domutils High(7절): react-native-svg 업데이트를 기다려야 합니다.
- 기존 mock E2E `--invite`: 새 초대 API에 맞춘 mock으로 다시 써야 합니다.
- **캐릭터 기본값:** 소셜 작업에서 캐릭터가 계정 단위로 바뀌었습니다. 꾸미지 않은 계정은 찬이/혜지 대신 기본 치비 캐릭터로 보이고, 프리셋 이름도 '기본 캐릭터 A/B'로 바뀌었습니다. 예전 요청과 충돌하는 부분이라 사용자 결정을 기다립니다.

## 14. 사용자가 직접 해야 하는 작업
1. `docs/overnight-report.md`(이 문서)와 `git log`를 확인하세요.
2. `docs/cleanup-candidates.md`를 보고 삭제할 항목을 고르세요. C 여유 공간 10GB 목표용입니다.
3. 원하면 GitHub에 push하세요. CI가 공식 Supabase에서 DB 테스트를 돌립니다.
4. 소셜 기능을 운영에 반영하려면 다음 순서로 진행하세요(모두 본인 판단으로).
   1. Supabase를 백업합니다.
   2. `202612240001_social.sql`을 SQL Editor에서 실행합니다.
   3. 확인 쿼리를 실행합니다.
   4. Render 환경변수를 확인합니다.
   5. main에 병합합니다(Render 자동 배포).
   6. 웹을 다시 빌드해 배포합니다.
5. 캐릭터 기본값(찬이/혜지 복원 여부)을 정해 주세요.
6. iPhone 앱 빌드를 원하면 Apple Developer 가입 → `eas login`/`eas init`/`eas device:create`/`eas build` 순서로 진행합니다.

## 15. 정확한 명령어
```powershell
cd D:\Projects\travel
.\check-environment.ps1                 # 도구·캐시·용량 점검
.\run-tests.ps1                         # 타입·린트·단위·API·실제 PostgreSQL SQL 테스트
.\run-tests.ps1 -E2E -Release           # + 3계정 브라우저 E2E, expo-doctor, audit, 운영 웹 빌드
.\start-server.ps1                      # API (server\.env 사용, :8000)
.\start-dev.ps1                         # 웹 개발 서버 (:8081)
.\start-dev.ps1 -Phone                  # 같은 Wi-Fi iPhone(Expo Go/개발 빌드)

git log --oneline main..feat/multiplayer
git push -u origin feat/multiplayer     # 원할 때(이번 밤에는 실행하지 않음)
```
운영 반영(직접 실행):
```bash
# 1) Supabase 백업 → SQL Editor에서 supabase/migrations/202612240001_social.sql 실행
# 2) PR 병합 후 Render 자동 배포 확인
curl https://tripquest-api.onrender.com/health
# 3) 웹 재배포 (C:\Users\82102\tripquest-web-deploy 사용 방식 그대로, 빌드는 D에서)
$env:EXPO_PUBLIC_API_URL="https://tripquest-api.onrender.com"; npm run build:web
# 4) iPhone 개발 빌드
npx eas-cli@latest login; npx eas-cli@latest init; npx eas-cli@latest device:create
npx eas-cli@latest build --profile development --platform ios
```

## 16. 예상 추가 비용
| 항목 | 비용 | 필요 여부 |
|---|---|---|
| Apple Developer Program | 연 99달러(약 14만 원) | iPhone 설치 빌드, TestFlight, 백그라운드 위치, 푸시를 쓰려면 필요 |
| Render Starter | 월 약 7달러 | 권장(잠들지 않는 서버). 무료도 동작은 함 |
| Supabase | 무료 플랜으로 충분(2인 규모) | 무료 프로젝트는 7일 동안 활동이 없으면 일시정지되므로 주의 |
| EAS Build | 무료 플랜 월 빌드 한도 안에서 0원 | |
| Cloudflare Workers | 무료 | |
| Google Places API | 서버 한도(사용자 100/일, 전체 500/일, 12,000/월) 안에서 무료 크레딧 범위 | 키를 쓸 때만 |
