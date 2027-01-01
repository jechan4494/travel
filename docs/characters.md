# 꾸미기 캐릭터 (말랑한 인형)

대부분의 사람이 쓰는 캐릭터다. 이미지 파일 없이 `src/features/character/svg.ts`가 부위별로 그린다. 외부 그림이나 모델은 쓰지 않는다.

- 입체감은 그라데이션과 하이라이트로만 낸다. 필터와 마스크는 네이티브에서 다르게 보이므로 쓰지 않는다.
- 방향: `front`, `side`(오른쪽. 왼쪽은 반전), `back`
- 포즈: `stand`, `stepA`/`stepB`(뒤뚱뒤뚱 걷기), `jump`, `cheer`
- 한 화면에 여러 명이 있으면 그라데이션 id가 겹치지 않게 `id`를 다르게 준다.
- 종류(`kind`)는 사람과 동물 11종. 동물은 피부와 머리 대신 털 색(`fur`)을 쓰고, 옷과 소품은 똑같이 입는다.

## 부위 추가하기

1. `catalog.ts`의 해당 칸 맨 뒤에 추가하고 `svg.ts`에 그림을 넣는다.
2. 새 마이그레이션으로 `public.character_items`에 같은 행을 넣는다. `tests/social.test.mjs`가 둘을 비교한다.
3. 앱은 DB에 있는 항목만 고를 수 있게 보여 준다(`useCharacterItems`). 그래서 앱이 DB보다 먼저 배포돼도 저장이 실패하지 않는다.

시험: `RUN=new|old node tests/e2e/flow/character.mjs`

# 커플 캐릭터 스프라이트

## 원본과 추출

- 원본(수정하지 않음): `assets/characters/source/couple-sprites-01.png`(어두운 시트), `couple-sprites-02.png`(밝은 시트), `couple-scene.png`(오사카 일러스트)
- 추출: `python scripts/sprites/extract_sprites.py` (Pillow, numpy, scipy 필요. Anaconda Python에 포함)
- 결과
  - `assets/characters/frames/{boy,girl}/<동작>_<n>.png`: 128×128 투명 프레임, 발바닥 기준선 y=118
  - `assets/characters/{boy,girl}.png`: 앱에서 쓰는 아틀라스(256색 팔레트, nearest-neighbor)
  - `assets/characters/emotes/*`, `icons/*`: 표정 얼굴, 이펙트·아이템 아이콘
  - `assets/characters/preview.png`: 검수용 미리보기(체크무늬 배경, 빨간 기준선, 파란 중심선). 앱 번들에는 들어가지 않는다
  - `src/features/world/sprite-frames.ts`, `sprite-assets.ts`: 자동 생성 매니페스트

시트는 정확한 격자가 아니라 라벨이 붙은 패널 그림이다. 스크립트는 패널마다 넉넉한 탐색 영역만 정하고, 그 안에서 다음 순서로 처리한다.

1. 영역 가장자리에서 배경을 flood fill로 지운다.
   - 밝은 시트: 거의 흰 배경
   - 어두운 시트: 차가운 보라·회색 배경과 부드러운 드롭섀도. 머리카락·옷의 따뜻한 갈색과 질감은 남긴다.
2. 연결 요소 분석으로 실제 캐릭터를 찾는다. 가로 띠로 라벨 글자를 제외하고, 먼지·별·하트 같은 이펙트는 가장 가까운 캐릭터에 붙인다.
3. 시트에 적힌 장수와 다르면, 기대 경계 주변에서 픽셀이 가장 적은 열을 찾아 나눈다. 이때도 고정 격자로 자르지 않는다.
4. 크기를 맞춘다.
   - 대기·걷기·달리기·점프: 같은 패널 크기이므로 대기 높이 기준
   - 방향 스프라이트: 전체 높이 기준
   - 포즈·어두운 시트: 머리 너비 기준. 앉거나 팔을 들어도 머리 크기는 일정하기 때문이다.

## 애니메이션 매핑 (`src/features/world/character-anim.ts`)

| 동작 | 사용 프레임 | 방향 처리 |
|---|---|---|
| idle | 정면 대기 4장 (밝은 시트) | 좌·우·후면은 방향별 정지 + 숨쉬기 |
| walk / run | 측면 4장씩 (오른쪽) | 왼쪽은 좌우 반전, 정면·후면은 정지 + 상하 흔들림 |
| jump | 4장 (밝은 시트) | 왼쪽 반전 |
| celebrate | 퀘스트 완료 3장 (어두운 시트) + 반짝이 | 정면 |
| eat / photo | 각 3장 (어두운 시트) | 정면 |
| love | 여자: 하트 포즈 1장 + 둥실, 남자: 대기 루프 + 하트 이펙트 | 정면 |
| sleep | 남자: 피곤(앉기) 1장 + 숨쉬기 + Zzz, 여자: 정면 정지 + Zzz | 정면 |

설정 화면의 "캐릭터 애니메이션 테스트"(`/dev/characters`)에서 모든 조합과 대체 방식을 확인할 수 있다.

## 추가로 그리면 좋은 이미지

- 정면·후면 걷기와 달리기 연속 프레임(4~8장)
- 좌·우 대기 호흡 프레임
- 정면·후면 점프
- 먹기·사진·환호의 방향별 프레임과 4번째 프레임. 시트 라벨은 4F지만 실제로는 3장이다.
- 남자 캐릭터의 하트(좋아함) 포즈
- 여자 캐릭터의 휴식·졸기 포즈
- 휴식 연속 프레임

새 프레임을 시트에 추가하면 `extract_sprites.py`의 `WINDOWS`에 탐색 영역을 더하고 `character-anim.ts`의 매핑을 바꾼다. 투명 배경 PNG로 같은 크기로 받으면 스크립트 없이 `frames/`에 넣어도 된다.
