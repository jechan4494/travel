// Quest rules shared by the map, the quest list and tests. Pure: no React, no value imports
// outside this folder, so Node's test runner loads it directly.
import type { Category, Quest, QuestType, Saved, Snapshot } from '../../types/adventure';
import { metres, type LngLat } from './motion';

/** Where a quest is in the journey. "arrived" is derived from a check-in at its place. */
export type Phase = 'planned' | 'moving' | 'arrived' | 'done' | 'held';

export const phases: Record<Phase, { label: string; tone: 'muted' | 'secondary' | 'accent' | 'primary' | 'hold' }> = {
  planned: { label: '방문 예정', tone: 'muted' },
  moving: { label: '이동 중', tone: 'secondary' },
  arrived: { label: '도착', tone: 'accent' },
  done: { label: '완료', tone: 'primary' },
  held: { label: '보류', tone: 'hold' },
};

/** Icon names refer to src/components/Icon.tsx. */
export const questTypes: Record<QuestType, { label: string; icon: string; hint: string }> = {
  visit: { label: '방문하기', icon: 'flag', hint: '예: 오사카성 천수각 올라가기' },
  food: { label: '음식 먹기', icon: 'food', hint: '예: 장어덮밥 먹고 별점 남기기' },
  photo: { label: '사진 찍기', icon: 'camera', hint: '예: 글리코상 앞에서 단체 사진 찍기' },
  shop: { label: '쇼핑하기', icon: 'bag', hint: '예: 서로 기념품 하나씩 골라주기' },
  experience: { label: '체험하기', icon: 'ticket', hint: '예: 야경 보면서 사진 찍기' },
  free: { label: '자유 입력', icon: 'sparkle', hint: '예: 강가 벤치에서 쉬어가기' },
};
export const questTypeOrder: QuestType[] = ['visit', 'food', 'photo', 'shop', 'experience', 'free'];

const fromCategory: Record<Category, QuestType> = { food: 'food', cafe: 'food', sight: 'visit', shop: 'shop', stay: 'visit', transport: 'free', other: 'free' };

/** Stored type, or a sensible guess from the place for quests made before types existed. */
export function typeOf(quest: Pick<Quest, 'category'>, place?: Pick<Saved, 'category'>): QuestType {
  return quest.category ?? (place ? fromCategory[place.category] : 'free');
}

type Visits = Pick<Snapshot, 'visits'>['visits'];

export function phaseOf(quest: Pick<Quest, 'status' | 'saved_id'>, visits: Visits): Phase {
  if (quest.status === 'SKIPPED') return 'held';
  if (quest.status === 'COMPLETED') return 'done';
  if (quest.saved_id && visits.some(v => v.saved_id === quest.saved_id)) return 'arrived';
  return quest.status === 'IN_PROGRESS' ? 'moving' : 'planned';
}

export const isOpen = (phase: Phase) => phase === 'planned' || phase === 'moving' || phase === 'arrived';

/** Completion rate; quests on hold do not count against the couple. */
export function progressOf(quests: Pick<Quest, 'status'>[]) {
  const done = quests.filter(q => q.status === 'COMPLETED').length;
  const total = quests.filter(q => q.status !== 'SKIPPED').length;
  return { done, total, fraction: total ? done / total : 0 };
}

type Data = Pick<Snapshot, 'quests' | 'places' | 'visits'>;
type Located = Saved & { lat: number; lng: number };
const located = (p: Saved | undefined): p is Located => !!p && typeof p.lat === 'number' && typeof p.lng === 'number';

/**
 * The quest the couple is on now (moving, then arrived) and the next ones to go to,
 * in the order they arranged. Without a moving quest, the nearest planned one leads
 * only when no order was ever set (older databases).
 */
export function journey(data: Data, from: LngLat | null) {
  const rows = data.quests.map(q => ({ quest: q, phase: phaseOf(q, data.visits),
    place: data.places.find(p => p.id === q.saved_id) }));
  const current = rows.find(r => r.phase === 'moving') ?? rows.find(r => r.phase === 'arrived');
  let upcoming = rows.filter(r => r.phase === 'planned');
  const ordered = data.quests.some(q => q.position != null);
  if (!ordered && from) {
    const d = (r: (typeof rows)[number]) => located(r.place) ? metres(from, [r.place.lng, r.place.lat]) : Infinity;
    upcoming = [...upcoming].sort((a, b) => d(a) - d(b));
  }
  return { current, upcoming, rows };
}

/** Planned route: open quests' places in order, consecutive duplicates merged. Not a road route. */
export function planLine(data: Data): LngLat[] {
  const line: LngLat[] = [];
  let last = '';
  for (const q of data.quests) {
    if (!isOpen(phaseOf(q, data.visits))) continue;
    const place = data.places.find(p => p.id === q.saved_id);
    if (!located(place) || place.id === last) continue;
    last = place.id;
    line.push([place.lng, place.lat]);
  }
  return line;
}

/** Quests planned for a given day (trip-local YYYY-MM-DD), in the couple's order. */
export function dayQuests(quests: Quest[], day: string) {
  return quests.filter(q => q.due === day);
}

/** Swap two quests in the full order (the neighbour may sit past closed quests). */
export function swapped(ids: string[], a: string, b: string | undefined): string[] | null {
  const i = ids.indexOf(a);
  const j = b ? ids.indexOf(b) : -1;
  if (i < 0 || j < 0 || i === j) return null;
  const next = [...ids];
  [next[i], next[j]] = [next[j]!, next[i]!];
  return next;
}

/** "350m" / "1.2km" */
export function distanceLabel(m: number) {
  return m < 995 ? Math.max(1, Math.round(m / 10) * 10) + 'm' : (m / 1000).toFixed(m < 10000 ? 1 : 0) + 'km';
}

/** Spacing, punctuation and case do not make a different quest: "커플 사진 찍기!" equals "커플사진찍기". */
export function questKey(name: string) {
  return name.normalize('NFC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu, '');
}

/** An existing quest with the same name at the same place (or both without a place), other than `except`. */
export function duplicateOf<Q extends Pick<Quest, 'id' | 'name' | 'saved_id'>>(quests: Q[], name: string,
  saved: string | null | undefined, except?: string): Q | undefined {
  const key = questKey(name);
  if (!key) return undefined;
  return quests.find(q => q.id !== except && (q.saved_id ?? null) === (saved ?? null) && questKey(q.name) === key);
}

/** Pixel-art item for a quest, varied within its type and stable for the same quest. Names are sprite extras. */
const art: Record<QuestType, string[]> = {
  visit: ['map', 'binoculars', 'backpack'],
  food: ['bowl', 'skewer', 'melon', 'drink'],
  photo: ['camera'],
  shop: ['bag', 'suitcase'],
  experience: ['binoculars', 'note', 'sparkle'],
  free: ['heart', 'sparkle', 'note'],
};
export function questArt(id: string, kind: QuestType) {
  const pool = art[kind];
  let hash = 0;
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
  return pool[Math.abs(hash) % pool.length]!;
}

/** A check-in the database verified against GPS (not a manual stamp, not a preview arrival). */
export const verified = (v: Pick<Visits[number], 'manual' | 'simulated'>) => !v.manual && !v.simulated;

export type Need = 'arrival' | 'photo' | 'record' | null;
type Proof = Pick<Snapshot, 'visits' | 'experiences' | 'photos' | 'places'>;
/**
 * What a quest still needs before it can be completed. Mirrors public.proven (202612250001): every quest
 * has a proof. A quest at a mapped place ('auto' or 'gps') needs a GPS-verified arrival; a photo quest
 * (and an 'auto' food quest) needs a photo on its record; any other quest needs a written record.
 * A together quest is proven per person: my own arrival, photo or record.
 */
export function needOf(quest: Pick<Quest, 'id' | 'saved_id' | 'category' | 'proof' | 'together'>, data: Proof, me?: string): Need {
  const proof = quest.proof === 'manual' ? 'record' : quest.proof ?? 'auto';
  const mine = (user: string | undefined) => !quest.together || !me || user === me;
  const place = data.places.find(p => p.id === quest.saved_id);
  const kind = typeOf(quest, place);
  const byArrival = (proof === 'gps' || proof === 'auto') && located(place);
  const byPhoto = proof === 'photo' || kind === 'photo' || (proof === 'auto' && kind === 'food');
  if (byArrival && !data.visits.some(v => v.saved_id === place!.id && verified(v) && mine(v.user_id))) return 'arrival';
  const records = data.experiences.filter(e => e.quest_id === quest.id);
  if (byPhoto) {
    const ids = new Set(records.map(e => e.id));
    if (!data.photos.some(p => p.experience_id && ids.has(p.experience_id) && mine(p.user_id))) return 'photo';
  }
  if (!byArrival && !byPhoto && !records.some(e => mine(e.user_id))) return 'record';
  return null;
}

/** What proves a quest, as the creator can pick it. Every choice needs something real: there is no "just press done". */
export const proofs: { id: Exclude<NonNullable<Quest['proof']>, 'manual'>; label: string; hint: string }[] = [
  { id: 'auto', label: '자동', hint: '장소가 있으면 도착, 사진·음식 퀘스트는 사진, 그 밖에는 기록을 남겨야 완료돼요' },
  { id: 'gps', label: 'GPS 도착', hint: '그 장소에 실제로 도착해야 해요 (장소를 골라야 해요)' },
  { id: 'photo', label: '사진 인증', hint: '퀘스트 기록에 사진을 올려야 해요' },
  { id: 'record', label: '기록 작성', hint: '퀘스트 기록을 남겨야 해요' },
];

/** One line on what finishes this quest, for the quest card. */
export function proofLabel(quest: Pick<Quest, 'saved_id' | 'category' | 'proof'>, places: Proof['places']): string {
  const proof = quest.proof === 'manual' ? 'record' : quest.proof ?? 'auto';
  const place = places.find(p => p.id === quest.saved_id);
  const kind = typeOf(quest, place);
  const parts: string[] = [];
  if ((proof === 'gps' || proof === 'auto') && located(place)) parts.push('도착');
  if (proof === 'photo' || kind === 'photo' || (proof === 'auto' && kind === 'food')) parts.push('사진');
  if (!parts.length) parts.push('기록');
  return parts.join(' + ') + ' 인증';
}

/**
 * Open quests by when they can be done. Every one is in a group: a mate's quest without a date once disappeared behind
 * my own one for today. What is left from an earlier day can still be done any time.
 */
export function byDay<Q extends Pick<Quest, 'due'>>(quests: Q[], today: string, underWay: (quest: Q) => boolean) {
  const now: Q[] = [], anytime: Q[] = [], later: Q[] = [];
  for (const q of quests) (q.due === today || underWay(q) ? now : q.due && q.due > today ? later : anytime).push(q);
  return [{ title: '오늘', quests: now }, { title: '언제든', quests: anytime }, { title: '다른 날', quests: later }].filter(g => g.quests.length);
}

/** Who a quest is for, in the order the server resolves it (quest_crew). */
export function crewOf(quest: Pick<Quest, 'audience' | 'assignees' | 'created_by' | 'crew'>, members: string[]): string[] {
  if (quest.crew?.length) return quest.crew;
  if (quest.audience === 'me' && quest.created_by) return [quest.created_by];
  if (quest.audience === 'members' && quest.assignees?.length) return quest.assignees;
  return members;
}
