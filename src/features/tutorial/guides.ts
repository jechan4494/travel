// What the tutorial teaches, step by step. To add a guide for a new feature: describe its steps here (scenes point at
// anchors, `done` looks at saved data) and put it in `guides`. Settings lists it and the engine runs it on its own.
// Pure: Node's test runner loads it directly.
import type { Guide } from './engine';

/** The app right now, as far as the guides care. World.tsx fills it in. */
export type Facts = {
  /** The map has drawn itself. */
  map: boolean;
  /** The plain map with the sheet down: nothing open over it. */
  home: boolean;
  tab: string;
  /** The open sheet: 'place', 'stay', 'search', 'quest-quick'… */
  panel: string;
  /** The open sheet is about one particular place. */
  placed: boolean;
  /** Search results are listed. */
  results: boolean;
  picking: 'stay' | 'quest' | null;
  nights: number;
  /** The server keeps 묵을곳 (202612260001). */
  staysKept: boolean;
  stays: number;
  /** Saved places other than 묵을곳. */
  places: number;
  quests: number;
  /** A place was asked about or made a stop, or a quest is under way. */
  going: boolean;
  owner: boolean;
  mates: number;
  /** An invite code is in use. */
  code: boolean;
  phase: string;
  gps: boolean;
  /** The practice quest of this screen was finished. */
  practised: boolean;
  solo: boolean;
  /** The current page of a step with several. */
  page: string;
};

const backToMap = { say: '지도로 돌아가서 이어서 해 보자!', target: 'tab-map' };

export const basics: Guide<Facts> = {
  id: 'basics', title: '앱 사용법', about: '첫 여행을 준비하는 방법을 처음부터 함께 해 봐요',
  steps: [
    { id: 'map', title: '여행 지도', scenes: [
      { when: f => !f.map, say: '지도를 펼치는 중이야. 잠깐만 기다려 줘!' },
      { when: f => f.home, say: '여기가 우리의 여행 지도야! 손가락으로 움직이고 벌려서 둘러본 다음 ‘다음’을 눌러 줘.', ready: f => f.map },
      backToMap] },

    { id: 'stay', title: '묵을곳', applies: f => f.nights > 0 && f.staysKept, done: f => f.stays > 0, scenes: [
      { when: f => f.panel === 'stay' && f.placed, say: '이름과 날짜가 맞으면 ‘이곳을 묵을곳으로’를 눌러 줘!', target: 'sheet:stay-save' },
      { when: f => f.panel === 'stay', say: '호텔 이름으로 찾거나 ‘지도에서 선택하기’를 눌러 봐!' },
      { when: f => f.panel === 'search' && f.results, say: '묵을 곳을 목록에서 골라 줘!' },
      { when: f => f.panel === 'search', say: '묵을곳 이름을 적고 ‘검색’을 눌러 봐!' },
      { when: f => f.picking === 'stay', say: '지도에서 묵을 건물을 눌러 봐! 이름을 알면 아래 ‘장소 검색하기’가 빨라.' },
      { when: f => f.home, say: '우리 이번 여행에서 어디에 묵을까? 묵을곳을 등록해 보자!', target: 'stay-pick' },
      backToMap] },

    { id: 'place', title: '가고 싶은 곳', done: f => f.places > 0 || (f.panel === 'place' && f.placed), scenes: [
      { when: f => f.panel === 'search' && f.results, say: '마음에 드는 곳을 목록에서 골라 봐!' },
      { when: f => f.panel === 'search', say: '가고 싶은 곳 이름을 적고 ‘검색’을 눌러 봐!' },
      { when: f => f.home, say: '가보고 싶은 장소를 지도에서 찾아봐! 가게 아이콘을 누르거나, 돋보기로 검색해도 돼.', target: 'search', light: true },
      backToMap] },

    { id: 'go', title: '들를 곳 정하기', done: f => f.going, scenes: [
      { when: f => f.panel === 'ask', say: '하고 싶은 말을 적고 물어보기를 눌러 봐! 메이트에게 알림이 가.' },
      { when: f => f.panel === 'place' && f.placed && f.mates > 0, say: '여기에 들르고 싶다면 ‘여기 어때?’로 메이트에게 물어봐!', target: 'sheet:place-go',
        missing: '장소 이름을 적으면 ‘여기 어때?’ 버튼이 나타나!' },
      { when: f => f.panel === 'place' && f.placed, say: '여기에 들르고 싶다면 ‘들를 곳에 추가’를 눌러 봐! 메이트가 있으면 ‘여기 어때?’로 물어볼 수 있어.', target: 'sheet:place-go',
        missing: '장소 이름을 적으면 ‘들를 곳에 추가’ 버튼이 나타나!' },
      { when: f => f.panel === 'search', say: '가고 싶은 곳을 골라 봐!' },
      { when: f => f.home, say: '지도에서 가고 싶은 장소를 한 번 더 눌러 줘. 들를 곳으로 정해 보자!', target: 'search', light: true },
      backToMap] },

    { id: 'quest', title: '첫 퀘스트', done: f => f.quests > 0, cheer: '첫 퀘스트가 등록됐어!', scenes: [
      { when: f => f.panel === 'quest-quick', say: '무엇을 할지 고르고 ‘퀘스트 만들기’를 누르면 등록돼!', target: 'sheet:quest-save' },
      { when: f => f.panel === 'quest-edit', say: '하고 싶은 일을 적고 저장해 봐!' },
      { when: f => f.panel === 'place' && f.placed, say: '여기에서 하고 싶은 일이 있어? ‘퀘스트 만들기’를 눌러 봐!', target: 'sheet:place-quest',
        missing: '장소 이름을 적으면 ‘퀘스트 만들기’ 버튼이 나타나!' },
      { when: f => f.panel === 'search', say: '퀘스트를 할 장소를 골라 봐!' },
      { when: f => f.picking === 'quest', say: '퀘스트를 할 장소를 지도에서 눌러 봐!' },
      { when: f => f.home, say: '이번 여행에서 꼭 하고 싶은 일이 있어? 퀘스트를 만들어 보자!', target: 'quest-new', other: 'quest-first' },
      backToMap] },

    // The practice card is drawn by Coach.tsx and lives only on the screen: no request, no visit, no experience points.
    { id: 'finish', title: '퀘스트 완료', scenes: [
      { when: f => f.practised, say: '바로 그거야! 진짜 퀘스트도 도착하고, 남기고, 완료하면 돼.', ready: () => true },
      { say: '퀘스트는 이렇게 끝내! 연습용이니까 마음껏 눌러 봐.', ready: () => false }] },

    { id: 'invite', title: '동료 초대', applies: f => f.owner && !f.solo && f.phase !== 'COMPLETED' && f.phase !== 'CANCELLED',
      done: f => f.mates > 0, alone: '혼자 가는 여행이야', scenes: [
        { when: f => f.tab !== 'trip' || f.panel !== 'trip', say: '친구와 함께 여행한다면 초대해 봐! ‘여행 일정’을 열어 줘.', target: 'tab-trip' },
        { when: f => f.code, say: '여행 코드가 준비됐어! 보내고 싶은 친구에게 직접 알려 주면 돼. 자동으로 보내지는 않아.',
          target: 'sheet:invite', reveal: true, ready: () => true },
        { say: '‘초대 코드 만들기’를 누르면 여행 코드가 나와. 친구에게 보내는 건 네가 정해!', target: 'sheet:invite-code', reveal: true,
          ready: () => true }] },

    { id: 'share', title: '캐릭터와 위치', pages: f => f.solo ? ['look'] : ['where', 'look'], scenes: [
      { when: f => f.page === 'where' && (f.tab !== 'trip' || f.panel !== 'trip'), say: '함께 가는 친구와 위치를 나누는 방법도 볼까? ‘여행 일정’을 열어 줘.',
        target: 'tab-trip' },
      { when: f => f.page === 'where', say: '여행이 시작되면 여기에서 위치를 공유할 수 있어. 네가 동의할 때만 켜지고, 언제든 끌 수 있어.',
        target: 'sheet:location', reveal: true, ready: () => true },
      { when: f => f.tab !== 'me' || f.panel !== 'me', say: '마지막으로 지도 위의 내 캐릭터! ‘마이’를 열어 줘.', target: 'tab-me' },
      { say: '여기에서 내 캐릭터를 꾸밀 수 있어. 친구들 지도에도 똑같이 보여!', target: 'sheet:character', reveal: true, ready: () => true }] },
  ],
  end: { title: '이제 여행을 떠날 준비가 끝났어!', say: '잊어버려도 괜찮아. 설정의 ‘앱 사용법 다시 보기’에서 언제든 다시 볼 수 있어.' },
};

/** Shown when it is needed: the trip has begun and there is a quest to arrive at. */
export const arriving: Guide<Facts> = {
  id: 'arriving', title: '도착 기록하기', about: '여행 중에 현재 위치를 켜고 퀘스트에 도착하는 방법',
  after: 'basics', auto: f => f.phase === 'ACTIVE' && f.home && f.map && f.quests > 0 && !f.gps,
  steps: [
    { id: 'gps', title: '현재 위치', done: f => f.gps, scenes: [
      { when: f => f.home, say: '여행 시작이야! 이 버튼으로 현재 위치를 켜면 퀘스트 장소에 도착했을 때 알려 줄게. 켤지는 네가 정해.',
        target: 'gps', ready: () => true },
      backToMap] },
  ],
  end: { title: '즐거운 여행 되자!', say: '장소 가까이에 가면 ‘도착’ 버튼이 나타나. 그걸 눌러 퀘스트를 이어 가면 돼.' },
};

export const guides = [basics, arriving];
export const guideOf = (id: string | null) => guides.find(g => g.id === id) ?? null;
