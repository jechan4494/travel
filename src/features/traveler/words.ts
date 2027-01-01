// What an expedition says on screen. Pure, so tests can read it.
export type Slot = 'prep' | 'explore' | 'local' | 'memory';
export type Row = { kind: string; delta: number; label: string | null };
export type ExpeditionQuest = { slot: Slot; template: string; name: string; description: string; xp: number; done: boolean; verified: boolean;
  /** pending: done, and paid with the first activity. none: not done, or this trip earns nothing. */
  reward: 'none' | 'pending' | 'paid';
  /** Getting ready only: there is a plan to look over. */
  ready: boolean | null;
  options: { id: string; name: string; description: string; common: boolean }[] };
export type Settlement = { lines: { kind: string; key: string; label: string; amount: number }[]; total: number; paid: number; due: number;
  km: number | null; verified: boolean; activities: number; activities_needed: number; visits: number; ready: boolean;
  block: 'cancelled' | 'overlap' | 'month' | 'near' | null };
export type Expedition = {
  id: string; phase: 'PLANNING' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED';
  /** waiting: the trip has not begun. startable, started, ended (without the remaining rewards), settled: my own side of it. */
  state: 'waiting' | 'startable' | 'started' | 'ended' | 'settled';
  name: string; country: string; city: string; theme: string | null;
  /** Somebody else made the trip. met: I have been shown this expedition. */
  mate: boolean; met: boolean;
  /** What I record now still counts. */
  open: boolean; quests: ExpeditionQuest[];
  /** none: can still be set for this expedition. missed: the first activity came before a home was set. */
  home: 'set' | 'none' | 'missed'; home_name: string | null; ahead_km: number | null; ahead_xp: number; all_bonus: number;
  /** Come upon while travelling; paid with the settlement. told: I have been shown it. */
  hidden?: { name: string; description: string; xp: number; told: boolean } | null;
  settlement: Settlement; earned: number; rows: Row[];
  stamps: { kind: 'city' | 'country'; id?: number; code: string; name: string; country: string; verified: boolean }[];
  xp: number; level: number;
};
export type News = { entry: number; xp: number; level_before: number; rows: Row[];
  /** What the new levels brought. */
  unlocks?: string[] };

export const slotIcons: Record<Slot, string> = { prep: 'itinerary', explore: 'pin', local: 'food', memory: 'memory' };
const num = (n: number) => n.toLocaleString('ko-KR');

export function stateOf(q: ExpeditionQuest): { label: string; tone: 'muted' | 'secondary' | 'primary' } {
  if (q.reward === 'paid') return { label: '보상 받음', tone: 'primary' };
  if (q.reward === 'pending') return { label: '완료 · 첫 활동 때 지급', tone: 'secondary' };
  return q.done ? { label: '완료', tone: 'muted' } : { label: '진행 전', tone: 'muted' };
}

/** I can begin, or end, my own expedition now. */
export const canStart = (e: Expedition) => e.state === 'startable';
export const canFinish = (e: Expedition) => e.state === 'started' && (e.phase === 'ACTIVE' || e.phase === 'COMPLETED') && e.settlement.activities > 0;

/** One line on what holds the rewards back, or what comes next. */
export function hintOf(e: Expedition): string | null {
  switch (e.settlement.block) {
    case 'cancelled': return '취소한 여행에는 원정 보상이 없어요.';
    case 'overlap': return '같은 날짜의 다른 여행에서 이미 보상을 받았어요. 기록은 그대로 남아요.';
    case 'month': return 'GPS로 도착한 곳이 없는 여행은 30일에 네 번까지 보상을 받아요. 이번 여행에서 도착 인증을 하면 보상을 받을 수 있어요.';
    case 'near': return '집 근처 여행은 30일에 두 번까지 보상을 받아요. 이번 여행은 기록으로만 남아요.';
  }
  if (e.state === 'settled') return null;
  if (e.state === 'ended') return '남은 보상 없이 마친 원정이에요. 받은 경험치는 그대로예요.';
  if (!e.open) return '기록을 남길 수 있는 기간이 지났어요.';
  if (e.phase === 'PLANNING') return '여행을 떠나 첫 활동을 남기면 경험치를 받기 시작해요.';
  return e.settlement.activities ? null : '장소에 도착하거나 기록을 남기면 경험치를 바로 받아요.';
}

export function homeLine(e: Expedition): string | null {
  if (e.state === 'settled' || e.state === 'ended' || e.settlement.block) return null;
  if (e.home === 'missed') return '첫 활동을 남길 때 출발지가 없어서 이번 원정에는 거리 보상이 없어요.';
  if (e.home === 'none') return '첫 활동 전에 출발지를 정하면 거리 보상도 받아요. 그 뒤에는 이번 원정에 적용되지 않아요.';
  return e.ahead_km == null ? null : `예상 원정 거리 ${num(e.ahead_km)}km (직선) · 거리 보상 최대 +${e.ahead_xp} XP`;
}

/** What is still missing for the settlement, or null. */
export function missing(s: Settlement): string | null {
  if (s.ready) return null;
  return [s.activities < s.activities_needed ? `활동 ${s.activities}/${s.activities_needed}개` : '', s.visits ? '' : '장소가 있는 활동 0/1개'].filter(Boolean).join(' · ');
}

const kinds: Record<string, string> = { all: '', distance: '', city: '새로운 도시 · ', country: '새로운 나라 · ', hidden: '숨겨진 퀘스트 · ', correction: '정정 · ' };
const fallback: Record<string, string> = { all: '퀘스트 모두 완료', distance: '원정 거리' };
/** Rewards in words: the quests in one line, then one line each. They add up to the sum shown beside them. */
export function resultLines(rows: Row[], km?: number | null): string[] {
  const quests = rows.filter(r => r.kind === 'quest');
  return [
    ...(quests.length ? [`퀘스트 ${quests.length}개 +${quests.reduce((sum, r) => sum + r.delta, 0)}`] : []),
    ...rows.filter(r => r.kind !== 'quest').map(r => `${kinds[r.kind] ?? ''}${r.label ?? fallback[r.kind] ?? ''}${r.kind === 'distance' && km != null ? ` ${num(km)}km` : ''} ${r.delta > 0 ? '+' : ''}${r.delta}`),
  ];
}
/** The same for a settlement that has not been paid yet. */
export const previewLines = (s: Settlement) => resultLines(s.lines.map(l => ({ kind: l.kind, delta: l.amount, label: l.label })), s.km);

/** What was earned while nobody looked: one popup, whatever it was for. */
export function newsOf(news: News, level: number) {
  const settled = news.rows.some(r => !['quest', 'correction'].includes(r.kind)), grown = level > news.level_before;
  const lines = settled ? resultLines(news.rows) : news.rows.map(r => `${r.label ?? '여행 퀘스트'} ${r.delta > 0 ? '+' : ''}${r.delta} XP`);
  return { title: settled ? '원정 완료!' : '원정 퀘스트 완료!', grown, settled, lines: [...lines, ...(grown ? [`여행자 Lv.${news.level_before} → Lv.${level}`] : []),
    ...(grown && news.unlocks?.length ? [`새로 열림: ${news.unlocks.join(', ')}`] : [])] };
}

/** The one thing to do next on my expedition: a screen of its own, or the quests. */
export function nextAction(e: Expedition): { label: string; view: 'start' | 'settle' | 'result' | 'quests' } {
  if (e.state === 'settled' || e.state === 'ended') return { label: '원정 결과 보기', view: 'result' };
  if (e.state === 'startable') return { label: '내 원정 시작하기', view: 'start' };
  if (canFinish(e) && (e.phase === 'COMPLETED' || e.quests.every(q => q.done))) return { label: '원정 마치고 보상 받기', view: 'settle' };
  return { label: e.state === 'started' ? '퀘스트 이어 하기' : '원정 퀘스트 보기', view: 'quests' };
}

/** What may be told to others: never the distance, which hints at where home is. */
export function shareLine(e: Expedition): string {
  const stamps = e.stamps.map(s => s.name).join(', ');
  return [`${e.city} 원정을 완료했어요!`, `퀘스트 ${e.quests.filter(q => q.done).length}/${e.quests.length} · 여행자 Lv.${e.level}`, stamps && `스탬프 ${stamps}`].filter(Boolean).join('\n');
}
