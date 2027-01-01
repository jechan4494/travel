# 여행 이벤트

여행 중 일어난 일을 게임처럼 알리는 시스템. 서버 변경 없이 기존 스냅샷·제안·GPS에서 이벤트를 만들고, 한 줄로 세워 하나씩 재생한다.

```
스냅샷 비교 changes.ts ┐
제안의 답 answers()     ├─ emit → 큐 queue.ts → useTripEvents → EventCard / RewardBurst / 캐릭터(acts.ts) / 지도 반짝임(stage.spark)
GPS (World.tsx)         │
돌발 퀘스트 surprise.ts ┘
```

| 파일 (`src/features/events`) | 하는 일 |
| --- | --- |
| `kinds.ts` | 이벤트 종류와 등급: bubble(말풍선), pill(한 줄), card(펼쳐지는 카드), moment(가운데 축하). 우선순위, 노출 시간, 유효 시간, 진동 |
| `queue.ts` | 우선순위, 중복 제거, 만료, 간격, 재생 이력(최대 400), 밀린 소식 3개 이상은 한 장으로 요약. 순수 함수 |
| `changes.ts` | 마지막으로 본 상태와 새 스냅샷의 차이 → 이벤트. 푸시·폴링·재연결·재실행이 모두 같은 경로를 쓴다 |
| `surprise.ts` | 돌발·숨겨진 퀘스트를 언제, 무엇을 제안할지 |
| `store.ts` | 사용자+여행별로 이 기기에 저장 (`events-`, `events-seen-`, `surprises-`) |
| `useTripEvents.ts` | 바쁠 때 기다리고, 아닐 때 재생 |

## 규칙
- **키가 곧 중복 방지다.** 같은 일은 어느 기기에서나 같은 키를 갖는다(`coop:<퀘스트>:<revision>`). 다시 일어날 수 있는 일은 `again`(ms)을 준다.
- 내가 방금 버튼으로 한 일은 버튼이 축하한다. 요청을 보내기 **전에** `did()`로 표시한다(결과보다 새 스냅샷이 먼저 올 수 있다).
- 기다리는 때: 글쓰기, 지도 조작, 장소 고르기, 튜토리얼, 다른 축하·팝업, 작성 중인 시트, 다른 화면, 백그라운드, 화면 전환 직후.
- 권한: 이벤트는 서버가 그 멤버에게 읽게 해 준 스냅샷에서만 나온다. 따로 보내는 메시지가 없으므로 새로 지킬 권한도 없다.
- 돌발 퀘스트에는 목적지가 없거나, 이미 서 있는 장소만 쓴다. 8–22시, 걷는 속도 이하, 45분 안에 일정이 없을 때, 하루 3번까지. 거절 두 번이면 그날은 그만한다.
- GPS가 말이 안 되게 튀면 4초 기다렸다가, 다음 위치가 원래 자리면 취소한다.

## 이벤트 추가하기
`kinds.ts`에 종류와 등급을 넣고, 일어나는 곳에서 `emit({ key, kind, at, scope, title })`. 캐릭터 반응은 `acts.ts`, 시험용 버튼은 `src/features/dev/EventLab.tsx`.

## 시험
설정 → "이벤트 실험실 (개발용)"에서 모든 이벤트를 강제로 재생한다. `__DEV__`에서만 require하므로 운영 번들에는 들어가지 않는다.
`tests/events.test.mjs`(순수 로직), `tests/e2e/flow/events.mjs`(`RUN=mates|place|surprise|queue|load`, 두 사람).
