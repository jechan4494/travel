# 여행자 레벨과 원정

한 사람의 레벨입니다. 여행마다 일행이 함께 쌓는 점수(`xp_transactions`, 화면에는 "원정 점수")와는 별개입니다.
지급량과 거리는 모두 DB 함수가 기록에서 계산하며, 클라이언트는 어떤 값도 보내지 않습니다.

- 수치: `traveler_balance`에 버전별로 한 줄. 원정은 만들어질 때의 버전을 끝까지 씁니다. 레벨 곡선은 `25(L-1)(L+2)`.
- 원장: `traveler_xp`, `(user_id, key)`가 유일해서 같은 보상은 한 번만 들어갑니다. 여행을 지워도 남습니다.
- 추천: 여행마다 한 벌(`trip_quests`). 참여자는 각자 `expeditions` 한 줄과 퀘스트 4개를 갖고, 완료 전에는 저장된 후보로 바꿀 수 있습니다.
- 활동: 기록이 저장될 때 트리거가 `expedition_activities`에 적고, 맞는 칸 하나에만 배정한 뒤 같은 트랜잭션에서 지급합니다.
  도착 → 탐험, 장소 기록 → 현지 경험(기록이 곧 첫 방문이면 탐험), 30자 이상의 일기나 사진 → 추억. 지우고 다시 써도 더 받지 않습니다.
  이 과정이 실패해도 기록 저장은 막지 않습니다(DB 로그에 `expedition:` 경고).
- 준비: 본인이 "내 계획 확인 완료"를 눌러야 하고, 첫 활동 때 지급합니다.
- 출발지: 시작할 때 고정합니다. 첫 활동 때까지 없으면 이번 원정의 거리 보상은 없습니다.
- 정산: 각자 마칠 때 거리, 첫 도시(2곳), 첫 나라(1곳), 완료 보너스를 지급합니다. 활동 2개 이상, 장소가 있는 활동 1개 이상이 필요합니다.
  미리보기와 지급이 같은 함수(`settlement`)를 읽습니다.
- 제한: GPS 도착이 없으면 거리 보상은 최대 300 XP이고 30일에 4번까지. 집에서 50km 미만은 30일에 2번까지. 날짜가 겹치는 여행은 한 번만.
- 이미 끝난 여행은 XP 없이 스탬프만 남깁니다(`202701020003_past_visits`).
- 도시별 퀘스트: 앱이 제공하는 33개 도시는 테마와 전용 퀘스트 3개가 있고(`202701020004_city_quests`), 그 밖의 도시는 공통 퀘스트를 씁니다.
  최근 시작한 원정 두 번에서 한 퀘스트는 뒤로 미룹니다.
- 화면: `app/expedition.tsx`가 원정 상태에 따라 공개, 출발 확인(`view=start`), 정산(`view=settle`), 결과를 보여 줍니다. 공개는 사람마다 한 번(`met_at`).
  지도로 돌아갈 때는 `dismissTo`를 씁니다. `replace`는 지도를 하나 더 쌓아 실시간 갱신이 엇갈립니다.
- 숨겨진 퀘스트: 활동이 저장될 때 `hidden_find`가 조건(세 종류의 장소, 명소 3곳, 음식점과 카페 3곳, 사흘의 기록)을 보고 원정마다 하나를 정해 둡니다. 50 XP이고 정산할 때 지급합니다.
- 수집품(`202701020005_collection`): `collectibles` 한 표에 칭호 7개, 업적 6개, 레벨 꾸미기 15개. 칭호와 업적은 정산된 원정의 기록만 세고, 한 번 얻으면 여행을 지워도 남습니다. XP는 주지 않습니다.
  앱은 무엇을 쓸지만 보내고, 가진 것인지는 DB가 확인합니다. 새 꾸미기를 넣으면 `src/features/traveler/collection.ts`에 그림도 넣어야 하며 단위 시험이 빠진 것을 찾습니다.
- 수집품 화면은 `app/collection.tsx`(여권, 지도, 칭호, 업적, 꾸미기). 모두 본인에게만 보입니다.
- 거주 도시는 본인에게만 보입니다. 거리도 집을 짐작하게 하므로 다른 사람에게 보여 주지 않습니다.

적용 순서: `202701010001_xp_integrity` → `202701020001_traveler` → `202701020002_cities`(약 400 KB) → `202701020003_past_visits` → `202701020004_city_quests` → `202701020005_collection` → 서버 → 웹.
되돌리기: `supabase/rollback/`의 같은 번호를 최신 것부터. 되돌리면 여행자 레벨, 거주 도시, 스탬프가 사라집니다.

도시 자료: [GeoNames](https://www.geonames.org/) cities15000, CC BY 4.0. `node scripts/cities.mjs <cities15000.txt> <out.sql>`로 만듭니다.
나라 윤곽: [Natural Earth](https://www.naturalearthdata.com/) 1:110m, 퍼블릭 도메인. `scripts/world-shape.mjs`로 만듭니다.
시험: `supabase/tests/traveler.sql`, `tests/traveler.test.mjs`, `server/test_traveler.py`, `tests/e2e/flow/traveler.mjs`, `tests/e2e/flow/mate.mjs`, `tests/e2e/flow/collection.mjs`.
