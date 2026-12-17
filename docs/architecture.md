# TripQuest 설계

## 경계와 데이터 흐름

- app은 Expo Router 경로와 화면 조합만 담당한다. 첫 화면(`app/index.tsx`)은 전체 화면 월드맵이고 탭은 없다. 장소·퀘스트·기록·도감·파티는 지도 위 하단 시트에서 열리고, 여행 선택·추억 앨범·일정·경비·설정은 Root Stack의 모달이다.
- 지도 렌더링은 플랫폼별로 분리한다(`WorldMap.web.tsx` = MapLibre, `WorldMap.native.tsx` = react-native-maps). 캐릭터 위치는 React 상태가 아닌 `Stage`가 소유하고, 지도 구현이 프레임마다 마커만 옮긴다. 카메라 이동도 `Stage.look`으로 전달한다.
- 장소는 `saved_places`에 이름·분류·좌표·OSM 참조로 저장한다(기존 Google Place ID 행과 공존). 경험 기록은 `experiences`, 사진은 `travel_photos.experience_id`로 연결한다. 모든 쓰기는 `trip_action` RPC 하나를 거친다.
- 실시간 위치는 저장하지 않는다. `trip:<여행 ID>` 비공개 Realtime 브로드캐스트를 쓰고, `realtime.messages` 정책이 여행 멤버만 송수신하도록 제한한다.
- src/components와 theme는 접근성, 여백, 색, 공통 상태를 담당한다. features는 도메인별 화면과 순수 규칙을 소유한다. 다른 기능의 내부 구현 대신 공개 훅과 식별자를 사용한다.
- Zustand는 테마와 이후 선택 여행 ID, 필터 등 UI 상태에 사용한다. Phase 2부터 TanStack Query 키에 사용자 ID, 여행 ID, 리소스, 필터를 포함한다. Realtime 이벤트는 해당 키만 갱신하고 화면 이탈 시 위치 감시, 여행 전환 시 채널, 로그아웃 시 개인 캐시를 정리한다.
- services는 Supabase, 위치, 플랫폼별 저장소(`offline.*`, `photo-data.*`) 어댑터를 격리한다. 플랫폼 파일은 자기 기본 이름을 import하지 않는다(테스트로 검사). lib는 클라이언트 초기화, hooks는 공유 생명주기, utils는 순수 함수, types와 constants는 공통 계약과 상수를 둔다. 키가 없으면 해당 기능 진입을 제한한다.

## FastAPI 서버

앱은 Supabase Auth에서 받은 세션의 access token을 FastAPI로 전달한다. FastAPI는 요청마다 Supabase Auth의 사용자 조회로 토큰을 확인하고 검증된 사용자의 ID를 여행 소유자로 설정한다. PostgreSQL 접근은 같은 JWT와 공개 키로 Supabase Data API를 사용한다. 서비스 역할 키로 RLS를 우회하지 않는다. 따라서 공개 Data API에 직접 접근해도 지켜야 하는 권한과 데이터 제약은 SQL에서 보장한다.

server/main.py는 FastAPI 라우트와 입력 계약, gateway.py는 Supabase 요청, places.py는 Google Places 요청을 담당한다. 사용자별 검색 한도는 PostgreSQL RPC로 여러 서버 인스턴스가 공유한다. 모바일 Google 지도 SDK는 기기에서 렌더링하며 Places 서버 키는 FastAPI에만 둔다.

## 데이터베이스 설계안

profiles는 Auth 사용자와 연결한다. trips와 trip_members가 접근 범위이며 trip_invites는 만료와 사용 이력을 검증한다. 모든 여행 리소스에 멤버십 RLS를 적용하고 소유자만 여행 삭제와 멤버 관리를 허용한다. UUID PK, 생성·수정 시각, 여행 ID 인덱스, 복합 FK로 여행 간 참조를 차단한다.

places는 Google Place ID를 고유 키로 삼고 saved_places는 여행과 사용자 작성 내용만 연결한다. 지도 타일과 Google 응답은 영속화하지 않는다. 검색은 디바운스, 취소, 필드 제한 및 사용자별 한도를 적용한다. itineraries와 itinerary_items는 현지 날짜와 순서를 관리한다. 사건 시각은 timestamptz로 저장하고 여행 IANA 시간대로 표시한다.

quests는 장소를 선택적으로 참조한다. NOT_STARTED, IN_PROGRESS, COMPLETED, SKIPPED 전이를 서버에서 검증한다. RPC 한 트랜잭션에서 멤버십 확인, 행 잠금, quest_completions 및 xp_transactions 기록을 수행한다. 공동 퀘스트당 활성 완료 1건, 요청 UUID 고유 제약과 취소 역분개로 재시도 및 재완료 시 순 보상의 중복을 막는다. 레벨 계산과 achievements 규칙을 분리하고 user_achievements에 고유 제약을 둔다.

checkins는 전경에서 정확도와 Haversine 거리(기본 100m)를 확인하고 수동 방문을 구분한다. 실시간 위치는 공유하지 않는다. travel_photos는 비공개 Storage 경로와 연결하고 크기, 실제 형식과 권한을 검사한다. travel_notes는 여행별로 격리한다. expenses는 원 통화, 적용 환율, 결제자, 분담액을 분리해 정산한다.

오프라인에서는 사용자별 작성 데이터와 요청 UUID, 기준 버전이 있는 작업 큐만 보존한다. 세션은 SecureStore로 보호한다. 복구 시 권한을 재확인하고 지수 백오프로 재시도한다. 버전 충돌은 사용자에게 표시하고 보상은 서버 확정 후 반영한다.
