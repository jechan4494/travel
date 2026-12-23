# 멀티플레이어 소셜 여행 (202612240001) — 적용·배포·실기기 안내

찬이/혜지 2인 고정 구조를 계정 기반 다인원 구조로 바꾼 작업의 적용, 배포, iPhone 설치, 검증 방법입니다.

## 1. Supabase 적용 순서

원격 DB 상태(2026-12-22, 공개 키로 읽기 전용 확인): `202612230001_last_location`까지 적용됨, `202612240001_social`은 **미적용**.
이미 적용된 마이그레이션은 바꾸지 않았고, 미적용인 `202612240001_social.sql`만 이번에 고쳤습니다.

1. **백업 먼저** (무료 플랜은 대시보드 백업이 없거나 내려받을 수 없을 수 있음 — 직접 덤프를 권장)
   ```bash
   # Dashboard › Project Settings › Database › Connection string(URI, Session pooler) 값을 사용
   pg_dump "postgresql://postgres.<ref>:<DB 비밀번호>@<host>:5432/postgres" -Fc -f tripquest-before-social.dump
   ```
2. **SQL Editor에서 `supabase/migrations/202612240001_social.sql` 전체를 한 번 실행** (트랜잭션 하나, 기존 데이터 삭제 없음)
   - 같은 여행 멤버끼리 **자동으로 친구가 되지 않습니다.** 친구는 요청 → 수락으로만 생깁니다.
   - 기존 위치 공유 동의는 **이어지지 않습니다.** 범위가 넓어졌으므로(다인원·백그라운드) 다시 묻습니다.
     기존 마지막 위치 행은 지우지 않지만, 본인이 다시 동의하기 전에는 누구에게도 보이지 않습니다.
   - 백그라운드 공유는 위치 공유 동의가 있어야만 켤 수 있고(서버가 거부), 동의를 끄면 같이 꺼집니다.
   - 기존 회원마다 친구 코드가 생기고, 여행별 캐릭터(boy/girl·색)는 계정 캐릭터의 기본값으로만 옮겨집니다(기존 아바타 행은 그대로).
   - 비공개 `avatars` 버킷(1MB, JPEG)과 정책: 본인 폴더에만 업로드/삭제, 열람은 본인·친구·친구 요청 상대·같은 여행 멤버만.
3. **확인 쿼리**
   ```sql
   select count(*) = (select count(*) from auth.users) as codes_ok from public.friend_codes;
   select count(*) as friendships from public.friendships;          -- 적용 직후 0이어야 정상(자동 친구 없음)
   select count(*) as consents from public.location_settings where consent;  -- 적용 직후 0
   select id, public from storage.buckets where id = 'avatars';     -- public = false
   ```
4. **되돌리기(필요할 때만)**: `supabase/rollback/202612240001_social_down.sql` 실행.
   새 함수·트리거·정책·새 테이블을 지우고 바뀐 함수들을 이전 정의로 되돌립니다. 추가된 컬럼과 `avatars` 버킷(파일)은
   데이터 보존을 위해 남깁니다. **새 테이블(친구, 알림, 초대, 위치 설정 등)의 데이터는 사라지므로** 1번 백업이 필요합니다.
   이 롤백은 PGlite에서 "적용 → 롤백 → 카탈로그 비교 → 재적용"으로 검증했습니다(원격에서는 실행하지 않음).

### Supabase 대시보드 설정
- Database › Publications › `supabase_realtime`에 `notifications`가 있는지 확인(마이그레이션이 추가).
- Realtime › Settings: **Allow public access 끄기**(Private channel만). 위치 채널 권한은 `realtime.messages` 정책이 검사합니다.
- Auth › URL Configuration: 웹 주소와 `/join`, `/invite`를 Redirect URLs에 추가. 앱 딥링크 `tripquest://`도 추가.
- Auth › Email: 메일 확인을 켜 두면 가입 후 "확인 메일" 안내가 나오고, 끄면 바로 온보딩으로 넘어갑니다(둘 다 지원).

## 2. Render(API) 재배포
- 환경 변수: 기존 값 유지 + `EXPO_PUSH_ENABLED=1`, (Expo "Enhanced push security"를 켰다면) `EXPO_ACCESS_TOKEN`.
  `render.yaml`에도 두 항목을 추가했습니다(`sync: false` 값은 대시보드에서 입력).
- 이 브랜치를 Render가 배포하는 브랜치(보통 `main`)에 병합하면 자동 배포됩니다. 수동: Render › tripquest-api › Manual Deploy.
- 확인: `curl https://tripquest-api.onrender.com/health` → `{"status":"ok"}`.
- 무료 플랜은 15분 유휴 후 잠들어 첫 요청이 최대 1분 걸립니다. 앱은 6초 이상 걸리면 "서버를 깨우는 중" 배너를 띄우고,
  실패하면 "연결하지 못했어요 · 자동 재시도"를 보여 줍니다(무한 로딩 없음). 여행 중에는 유료 플랜(Starter)을 권장합니다.

## 3. iPhone 설치 (Development Build)

| 기능 | Expo Go | Development/설치 빌드 |
|---|---|---|
| 지도, 친구, 여행, 퀘스트, 앱 내 알림(Realtime) | ✅ | ✅ |
| 앱을 연 동안 위치 공유 | ✅ | ✅ |
| **앱을 닫아도 위치 공유(백그라운드)** | ❌ (iOS Expo Go 미지원) | ✅ |
| 원격 푸시 알림 | ❌ (SDK 53+) | ✅ (EAS projectId + APNs 키 필요) |
| QR 카메라 스캔, 사진 선택 | ✅ | ✅ |

**Apple 개발자 계정(연 99달러) 없이 가능한 것**: 위 표의 Expo Go 열, 웹 버전 전체, 로컬 E2E 테스트.
**Apple 개발자 계정이 필요한 것**: iPhone 개발 빌드 설치(기기 등록), 백그라운드 위치 실기기 테스트, 푸시(APNs), TestFlight.

본인 로그인이 필요한 단계(대신 실행하지 않았습니다):
```bash
npx eas-cli@latest login                     # Expo 계정
npx eas-cli@latest init                      # 최초 1회: app.json에 extra.eas.projectId 기록 (푸시에 필요)
npx eas-cli@latest device:create             # iPhone 등록(Safari로 프로필 설치)
npx eas-cli@latest build --profile development --platform ios   # Apple ID 로그인, 인증서·프로비저닝 자동 생성
# 빌드가 끝나면 링크/QR로 설치 → 설정 › 일반 › VPN 및 기기 관리에서 개발자 신뢰(iOS 16+는 개발자 모드 켜기)
npx expo start --dev-client                  # 코드 수정을 개발 빌드 앱에서 바로 확인
```
- 번들 ID: 기본 `com.jeongchan.osakatravel`(app.json, `.env`의 `IOS_BUNDLE_IDENTIFIER`와 동일).
  개발 빌드는 `APP_VARIANT=development`라서 `com.jeongchan.osakatravel.dev`, 이름 "TripQuest Dev"로 정식 앱과 따로 설치됩니다.
- `eas.json`의 각 프로필은 운영 API(`https://tripquest-api.onrender.com`)와 Supabase 공개 키를 씁니다(공개 키는 앱에 들어가도 되는 값,
  서비스 롤/비밀 키는 앱에 넣지 않음). `.env`의 `EXPO_PUBLIC_API_URL=http://192.168.x.x`는 `expo start` 로컬 개발용이며,
  배포 빌드에서는 HTTP 주소가 자동으로 거부됩니다.
- iOS 지도는 Apple 지도(키 불필요). Android 구글 지도는 `GOOGLE_MAPS_ANDROID_API_KEY`(패키지명 제한 권장).
- 푸시: `eas init` 후 첫 iOS 빌드에서 EAS가 APNs 키 생성을 물어보면 "예".
- 딥링크: `tripquest://invite?id=…`, `tripquest://join?code=…` (개발 빌드는 `tripquest-dev://`).

## 4. 백그라운드 위치 공유
- 켜는 곳: 여행 일정 탭 › 내 위치 › "백그라운드 공유 켜기". 조건: 여행이 **진행 중(ACTIVE)**, 위치 공유 동의, 별도 확인창 동의,
  iOS 위치 권한 "항상". 기존 위치 공유 사용자를 백그라운드 공유에 동의한 것으로 처리하지 않습니다.
- 일반 모드: 약 15m 이동마다(최소 10초 간격) 정확한 위치. **절전 모드**: 약 60m·60초마다 대략적 위치(Wi-Fi/기지국).
  멈춰 있으면 5분에 한 번만 보냅니다. 화면을 켜고 앱을 쓰는 동안에는 앱 화면 쪽 전송과 중복 전송하지 않습니다.
- 즉시 중지: 공유 끄기, 백그라운드 끄기, 여행 나가기, 여행 종료/취소, 로그아웃, 서버가 권한 거부(42501) 시,
  여행 마지막 날의 다음 날 밤 자동 종료. "30분 숨기기" 동안은 전송하지 않습니다.
- 앱을 다시 열면 서버 설정과 맞춰 다시 켜거나 끕니다(권한 "항상"이 그대로일 때만 자동 재시작).
- 상대 지도에는 마지막 위치와 시간이 보이고, 2~3분 넘게 새 위치가 없으면 실시간 이동을 멈추고 "○분 전" 마지막 위치로 표시됩니다.

**iOS가 정한 한계(앱이 바꿀 수 없음)**
- 앱 전환기에서 **위로 밀어 완전히 종료하면 iOS가 위치 전송을 멈춥니다.** 다시 열 때까지 마지막 위치만 보입니다.
- 저전력 모드, 위치 서비스 끔, 권한을 "앱 사용 중"으로 낮추면 멈추거나 줄어듭니다. 상단에 파란 위치 표시가 보입니다.
- 지하·실내에서는 정확도가 떨어져 80m(절전 250m)보다 부정확한 위치는 버립니다.
- 휴대폰을 재부팅한 뒤 한 번도 잠금을 풀지 않았다면 로그인 정보를 읽을 수 없어 전송되지 않습니다.
- 웹(Safari)은 화면이 켜져 있고 탭이 열려 있는 동안만 보냅니다.

## 5. 3계정 실기기 시나리오 (실제로 가입한 계정으로만)

계정 A(여행장), B(친구), C(친구 아님).

| # | 단계 | 기대 결과 |
|---|---|---|
| 1 | A 가입 → 바로 온보딩(닉네임·성별·사진, 여행 유형, 캐릭터, 친구 코드) | 지도에 A 캐릭터 |
| 2 | B 가입 → 친구 탭에서 A 친구 코드 입력 → 요청 | A에게 알림(벨·토스트·푸시) |
| 3 | A 수락 | 둘 다 친구 목록, 위치는 안 보임 |
| 4 | A 여행 생성 + 친구 B 선택 | B 알림 → 초대 화면(이름·도시·날짜만) → 참여 |
| 5 | A 초대 코드 생성 → C가 링크로 참여 요청 → A 승인 | 3명 지도 |
| 6 | 여행 기간이 되거나 A가 "여행 시작" | ACTIVE, 위치 공유 동의 안내 |
| 7 | A·B 위치 공유 동의, "따로 있어요" | 서로 위치 보임, C는 동의 전이라 안 보임 |
| 8 | B "백그라운드 공유 켜기" → "항상" 허용 → 화면 잠금, 카카오톡·카메라·구글맵 사용 | A 지도에서 B가 계속 이동 |
| 9 | B 앱 완전 종료(위로 밀기) | A 지도에 B 마지막 위치와 "○분 전" 표시 |
| 10 | 장소 추가, 퀘스트 생성/완료 | 다른 기기에 수 초 안에 반영 |
| 11 | C "여행 나가기" | C 위치·설정 삭제, C는 여행·위치·채널 접근 불가 |
| 12 | A "여행 종료" | 모두의 위치 공유·백그라운드 전송 중지, 마지막 위치 삭제 |

## 6. 자동 검증
```bash
npx tsc --noEmit && npm run lint && npm test
.venv/Scripts/python -m unittest server.test_routes server.test_commands server.test_services server.test_contract server.test_places_quota server.test_social
EXPO_PUBLIC_API_URL=https://tripquest-api.onrender.com npm run build:web
npx expo-doctor && npx expo install --check
```
- SQL(`supabase/tests/*.sql`, `supabase/tests/upgrade/*`): 로컬 Supabase나 PostgreSQL에서 `psql -f`. CI(`.github/workflows/ci.yml`)에 추가됨.
  `upgrade/before_social.sql`을 social 마이그레이션 **직전**에, `upgrade/after_social.sql`을 직후에 실행하면 기존 데이터 보존을 확인합니다.
- 다중 사용자 화면 테스트: `tests/e2e/README.md` (로컬 전용, 운영 DB에 계정을 만들지 않음).
