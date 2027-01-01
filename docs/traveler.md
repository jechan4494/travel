# 여행자 레벨과 원정

한 사람의 레벨입니다. 여행마다 일행이 함께 쌓는 점수(`xp_transactions`, 화면에는 "원정 점수")와는 별개입니다.
지급량과 거리는 모두 DB 함수가 기록에서 계산하며, 클라이언트는 어떤 값도 보내지 않습니다.

- 수치: `traveler_balance.rules` 한 곳(거리 구간, 도시·나라, 월 한도 등). 레벨 곡선은 `25(L-1)(L+2)`.
- 원장: `traveler_xp`, `(user_id, key)`가 유일해서 같은 보상은 한 번만 들어갑니다. 여행을 지워도 남습니다.
- 원정: 여행 참가자마다 `expeditions` 한 줄과 퀘스트 4개. 시작할 때의 거주 도시를 함께 적어 둡니다.
- 퀘스트는 여행 중에도 받고, 거리·첫 도시·첫 나라·완료 보너스는 여행이 끝난 뒤 정산합니다(활동 2개 이상, 장소가 있는 기록 필요).
- GPS 인증이 없으면 거리 보상은 최대 80 XP이고 나라 보상은 없습니다.
- 이미 끝난 여행은 거리 없이 같은 규칙으로 정산합니다.
- 거주 도시는 본인에게만 보입니다. 거리도 집을 짐작하게 하므로 다른 사람에게 보여 주지 않습니다.

적용 순서: `202701010001_xp_integrity` → `202701020001_traveler` → `202701020002_cities`(약 400 KB) → 서버 → 웹.
되돌리기: `supabase/rollback/`의 같은 번호를 최신 것부터. 되돌리면 여행자 레벨, 거주 도시, 스탬프가 사라집니다.

도시 자료: [GeoNames](https://www.geonames.org/) cities15000, CC BY 4.0. `node scripts/cities.mjs <cities15000.txt> <out.sql>`로 만듭니다.
시험: `supabase/tests/traveler.sql`, `tests/traveler.test.mjs`, `server/test_traveler.py`, `tests/e2e/flow/traveler.mjs`.
