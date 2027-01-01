// What an expedition says on screen. Pure, so tests can read it.
export type Slot = 'prep' | 'explore' | 'local' | 'memory';
export type ExpeditionQuest = { slot: Slot; name: string; description: string; xp: number; value: number; goal: number;
  done: boolean; verified: boolean; paid: boolean; swaps: number };
export type Expedition = {
  phase: 'PLANNING' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED'; quests: ExpeditionQuest[];
  home: boolean; ahead_km: number | null; ahead_xp: number; km: number | null; verified: boolean;
  activities: number; activities_needed: number; placed: boolean;
  block: 'cancelled' | 'overlap' | 'month' | 'near' | null; settled: boolean; earned: number; all_bonus: number;
  rows: { kind: string; delta: number; label: string | null }[];
  stamps: { id: number; name: string; country: string; verified: boolean }[];
  xp: number; level: number; level_before: number;
};
export type Claimed = Expedition & { gained: number };

export const slotIcons: Record<Slot, string> = { prep: 'itinerary', explore: 'pin', local: 'food', memory: 'memory' };

/** 진행 전 · 진행 중 · 완료 · 보상 받음. */
export function stateOf(q: ExpeditionQuest): { label: string; tone: 'muted' | 'secondary' | 'accent' | 'primary' } {
  if (q.paid) return { label: '보상 받음', tone: 'muted' };
  if (q.done) return { label: '완료', tone: 'primary' };
  return q.value > 0 ? { label: `진행 중 ${q.value}/${q.goal}`, tone: 'secondary' } : { label: '진행 전', tone: 'muted' };
}

/** What the button does now, or null when there is nothing to collect. */
export function nextClaim(e: Expedition): { label: string; kind: 'quests' | 'settle' } | null {
  if (e.block || e.phase === 'PLANNING' || e.phase === 'CANCELLED') return null;
  const ready = e.quests.filter(q => q.done && !q.paid);
  if (e.phase === 'COMPLETED' && !e.settled && e.activities >= e.activities_needed && e.placed) return { label: '원정 결과 보기', kind: 'settle' };
  if (!ready.length || !e.activities) return null;
  return { label: `보상 받기 +${ready.reduce((sum, q) => sum + q.xp, 0)} XP`, kind: 'quests' };
}

/** One line on what holds the rewards back, or what comes next. */
export function hintOf(e: Expedition): string | null {
  switch (e.block) {
    case 'cancelled': return '취소한 여행에는 원정 보상이 없어요.';
    case 'overlap': return '같은 날짜의 다른 여행에서 이미 보상을 받았어요. 기록은 그대로 남아요.';
    case 'month': return '30일 안에 보상을 받은 여행이 많아서 이번 여행은 기록으로만 남아요.';
    case 'near': return '집 근처 여행은 30일에 두 번까지 보상을 받아요. 이번 여행은 기록으로만 남아요.';
  }
  if (e.phase === 'PLANNING') return '보상은 여행을 시작하고 첫 기록을 남긴 뒤부터 받을 수 있어요.';
  if (e.phase === 'ACTIVE') return e.activities ? '거리 보상과 완료 보너스는 여행을 마치면 정산해요.' : '첫 장소에 도착하거나 기록을 남기면 보상을 받을 수 있어요.';
  if (!e.settled && (e.activities < e.activities_needed || !e.placed))
    return `장소가 있는 기록을 포함해 ${e.activities_needed}개 이상 남기면 원정을 정산해요. 여행이 끝나고 7일 안에 남긴 기록까지 세요.`;
  return null;
}

/** What this settlement added: the lines add up to the number beside them; what was collected earlier is only in the sum. */
export function settledLines(before: Expedition, now: Expedition): string[] {
  const had = new Set(before.rows.map(r => r.kind + r.label));
  const rows = now.rows.filter(r => !had.has(r.kind + r.label));
  return [...resultLines({ ...now, rows }), ...(rows.length < now.rows.length ? [`이번 원정 합계 ${now.earned} XP`] : [])];
}

const kinds: Record<string, string> = { quest: '퀘스트', all: '보너스', distance: '거리', city: '새로운 도시', country: '새로운 나라', own: '', correction: '정정' };
/** The settlement, one line per kind of reward. */
export function resultLines(e: Expedition): string[] {
  const quests = e.rows.filter(r => r.kind === 'quest');
  return [
    ...(quests.length ? [`퀘스트 ${quests.length}개 +${quests.reduce((s, r) => s + r.delta, 0)}`] : []),
    ...e.rows.filter(r => r.kind !== 'quest').map(r => `${[kinds[r.kind], r.kind === 'distance' && e.km != null ? `${e.km.toLocaleString('ko-KR')}km` : r.kind === 'distance' ? '' : r.label]
      .filter(Boolean).join(' · ')} ${r.delta > 0 ? '+' : ''}${r.delta}`),
    ...(e.stamps.length ? [`스탬프 ${e.stamps.map(s => s.name).join(', ')}`] : []),
  ];
}
