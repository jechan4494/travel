# 꾸미기 캐릭터

옷과 머리를 직접 고르는 캐릭터다. 이미지 파일 없이 `src/features/character/svg.ts`가 부위별로 그린다. 외부 그림이나 모델은 쓰지 않는다. 윤곽선 없는 단순한 면과 2.6등신 비율은 DiceBear(https://github.com/dicebear/dicebear)의 Personas, Toon Head 같은 공개 아바타 세트의 방향을 참고했다.

- 면마다 그림자 한 단계만 쓴다. 그라데이션, 필터, 마스크는 쓰지 않는다.
- 색의 `value`는 앱이 정한다. DB는 id만 검사하므로 색조를 바꿀 때 마이그레이션이 필요 없다.
- 방향: `front`, `side`(오른쪽. 왼쪽은 반전), `back`
- `characterLayers()`는 팔, 다리, 몸, 머리, 눈을 관절 위치와 함께 따로 돌려준다. `characterSvg()`는 정지 그림 한 장이다.

## 여행 캐릭터 20종 × 남녀 (에셋 팩)

처음 고르는 기본 캐릭터다. 그림은 사용자가 준 `Travel_RPG_40_Character_Asset_Pack` v2.0에서 왔다.

- 저장: 계정의 캐릭터(`user_characters.look`)에 `base: 'travel'`, `characterId`, `appearanceGender`(`male`/`female`)를 따로 둔다. 프로필의 성별, 레벨, XP, 업적과는 관계없다. 꾸며 둔 옷도 같은 값 안에 남아 있어 다른 그림체로 돌아가면 그대로다. 외형이 없으면 팩의 `defaultGender`를 쓴다.
- 파일: `assets/characters/travel/<id>-<gender>.webp`(자세 아틀라스 960×768, 행 정면/오른쪽/뒤/왼쪽, 열 idle/walk_a/walk_b/jump/cheer)와 `-portrait.webp`. 원본 팩은 저장소에 넣지 않는다.
- 팩의 모션 스트립 640개는 자세 20개를 정해진 순서로 놓고 몇 픽셀 올린 것과 픽셀까지 같다. 그래서 스트립(54MB) 대신 아틀라스 한 장을 쓰고 `travel/motions.ts`의 표로 재생한다. 색은 255단계 중 최대 4만큼 다르고 투명도는 같다.
- 다시 가져오기: `python scripts/characters/import_pack.py <압축을 푼 폴더>`. 640개를 모두 비교하고 `travel/assets.ts`를 새로 쓴다.
- 재생: 대기·걷기는 반복, 점프·환호는 한 번 재생한 뒤 대기. 달리기는 걷기를 빠르게, 하트는 환호로 보여 준다. 먹기·사진·휴식은 그림이 없어 대기로 선다. 앱 화면은 `TravelSprite`, 웹 지도는 `map-puppets.ts`의 CSS가 같은 표를 쓴다.

시험: `RUN=lab|pair|old node tests/e2e/flow/travel.mjs` (`lab`은 40종 × 4방향 × 4모션을 모두 재생해 비교)

## 움직임

- 걸음은 `move.ts`의 `stride()` 한 곳에서 정한다. 웹 지도는 이것을 CSS 키프레임으로(`map-puppets.ts`), 그 밖의 화면은 `Animated`로(`ChibiView.tsx`) 바꿔 쓴다. 다리 그림은 다시 그리지 않고 돌리기만 한다.
- 동작이 바뀌면 지금 자세에서 이어서 바뀐다(0.2초 안팎).
- 실제 위치를 따라갈 때는 `motion.ts`의 `glide()`가 속도를 이어 간다. 이동 여부는 한 프레임의 이동 거리가 아니라 속도로 판단한다.
- 재는 법: `tests/e2e/flow/walk.mjs`(배포용 빌드). `still`은 걷는 동안 멈춰 있던 프레임의 비율, `uneven`은 프레임 사이 속도 차이다.

## 종류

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
