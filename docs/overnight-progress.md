# 야간 자율 작업 진행 로그 (2026-12-23)

컨텍스트가 끊겨도 이어서 할 수 있도록 단계마다 기록합니다.

## 완료
- [x] Phase 0 백업: `D:\Backups\travel\20261223-014534` (worktree 전체 + .env, `travel-all.bundle`(git bundle verify OK), `uncommitted.patch`, `status.txt`, `untracked.txt`, `HEAD.txt`). `D:\Backups`는 현재 사용자·SYSTEM만 접근(icacls).
- [x] Phase 1 이전: `D:\Projects\travel` (feat/multiplayer, HEAD e25fa1f, 변경 94개 동일, `git diff HEAD` sha256 동일, 추적/미추적 384개 파일 해시 동일, .env·server/.env 해시 동일). node_modules(npm ci), .venv(python 3.11) D에서 재생성. 하드코딩된 C 경로 없음.
- [x] Phase 2 캐시: npm cache → `D:\DevCache\npm`(사용자 npmrc), `PIP_CACHE_DIR`·`GRADLE_USER_HOME` 사용자 환경변수 → D. 이전 값 `D:\Backups\travel\cache-settings-before.txt`.
  - 정리: npm 캐시 5.2GB, pip 캐시 0.25GB, Temp의 테스트 브라우저 프로필 23개·metro-cache, C 원본의 node_modules/.venv/dist/.expo/.checks/로그, Gradle 캐시 1.1GB는 D로 이동.
  - C 여유 공간 578MB → 8.9GB. 추가 삭제는 보류(`docs/cleanup-candidates.md`).
- [x] Phase 3 보안: 16건(High 11, Moderate 5) → Moderate 3건.
  - `overrides`: `@expo/fingerprint > minimatch ^11.0.21`, `simple-plist > plist ^5.2.2`.
  - 확인: simple-plist 왕복, `expo config --type introspect`, xcode/config-plugins 로드, `@expo/fingerprint` 해시, expo install --check, expo-doctor 20/20.
  - 남은 3건: css-what(react-native-svg > css-select). `react-native-svg/css`를 쓰지 않아 런타임 도달 경로 없음.

- [x] Phase 6/7 (부분): 실제 PostgreSQL 18(로컬, D 드라이브 pgdata)에서 `tests/e2e/sqltest.mjs` 14/14 (3회 반복 통과).
  - SQL 테스트 8개 각각, 한 DB 연속 실행, 업그레이드(기존 데이터 보존), 롤백→스키마 비교→재적용, 재빌드 결정성, 실패 마이그레이션 원자성, 동시 요청.
  - **버그 수정**: 서로 동시에 친구 요청 시 친구가 된 뒤에도 대기 요청 1건이 남음 → `request_friend`에서 친구 여부 확인을 쌍 잠금 뒤로 이동(202612240001, 운영 미적용 마이그레이션).
  - 3인 E2E(run.mjs), 사진(photo.mjs), 네트워크 장애(net.mjs) 모두 통과.
- [x] Phase 4 (부분): 누수·경쟁 수정 — background 전송이 지도 실시간 채널을 끊던 문제, Sync 채널 재구독 무음 실패, 여행 전환 시 이전 활동 토스트, 혼자인 여행 4초 폴링 무기한, 포커스 복귀 중복 요청, 여행 전환/로그아웃 시 stop 미전송, 권한 거부 후 GPS 상태, 절전 모드 변경 실패 처리. World.tsx 알림 효과를 `useTripNotices`로 분리.

## 진행 중 / 다음
- Phase 4 코드 품질 → Phase 5 UI → Phase 6/7 검증 → Phase 8 배포 설정 → Phase 9 전체 테스트 → Phase 10 커밋 → Phase 11 보고서
