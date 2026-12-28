// Getting a trip ready, as a list anyone on the trip can see: where we sleep, where to go, what to do there, who comes.
// It follows from the trip's own data, so it is the same after a restart and moves on when a mate does a step. Nothing is
// forced: every step can be put off. Pure: Node's test runner loads it directly.

export type PrepId = 'stay' | 'place' | 'quest' | 'invite';
export type PrepStep = { id: PrepId; title: string; hint: string; /** Words on the button that does it. */ action: string;
  done: boolean; /** Put off by me ("나중에"). */ later: boolean };
export type PrepFacts = {
  nights: number; /** The server keeps 묵을곳. */ staysKept: boolean;
  stays: number; /** Nights without a 묵을곳. */ open: number;
  /** Saved places other than 묵을곳. */ places: number; quests: number;
  owner: boolean; mates: number; /** Travelling alone on purpose. */ solo: boolean;
};

/** Where this phone keeps what I put off, per person and trip. */
export const laterKey = (me: string, trip: string) => 'prep-later-' + me + '-' + trip;

export function prepare(now: PrepFacts, later: readonly string[] = []): PrepStep[] {
  const steps: (Omit<PrepStep, 'later'> & { when: boolean })[] = [
    { id: 'stay', when: now.nights > 0 && now.staysKept, done: now.stays > 0 && !now.open, action: now.stays && !now.open ? '묵을곳 보기' : '묵을곳 정하기',
      title: now.stays && now.open ? `묵을곳이 없는 밤 ${now.open}박` : '묵을곳 정하기',
      hint: now.stays && !now.open ? `${now.nights}박 모두 정했어요` : now.stays ? '남은 밤에 묵을 곳도 정해요' : '여행을 마치고 돌아올 곳이에요' },
    { id: 'place', when: true, done: now.places > 0, action: '장소 고르기', title: '가고 싶은 곳 고르기',
      hint: now.places ? `${now.places}곳을 골랐어요` : '지도에서 누르거나 검색해요' },
    { id: 'quest', when: true, done: now.quests > 0, action: now.quests ? '퀘스트 추가' : '첫 퀘스트 만들기', title: '할 일을 퀘스트로 만들기',
      hint: now.quests ? `퀘스트 ${now.quests}개` : '그곳에서 하고 싶은 일을 정해요' },
    { id: 'invite', when: !now.solo && (now.owner || now.mates > 0), done: now.mates > 0, action: '메이트 초대하기', title: '함께 갈 메이트 초대하기',
      hint: now.mates ? `메이트 ${now.mates}명과 함께해요` : '혼자 간다면 건너뛰어도 돼요' },
  ];
  return steps.filter(s => s.when).map(({ when: _when, ...s }) => ({ ...s, later: !s.done && later.includes(s.id) }));
}

/** The one step to offer now: the first that is neither done nor put off. */
export const nextStep = (steps: PrepStep[]) => steps.find(s => !s.done && !s.later) ?? null;

/** While planning, preparing leads; on the way it only does while there is nothing to do yet. */
export const preparing = (phase: string, steps: PrepStep[], quests: number) =>
  !!nextStep(steps) && (phase === 'PLANNING' || phase === 'ACTIVE' && !quests);
