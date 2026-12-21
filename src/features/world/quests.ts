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
  photo: { label: '사진 찍기', icon: 'camera', hint: '예: 글리코상 앞에서 커플 사진 찍기' },
  shop: { label: '쇼핑하기', icon: 'bag', hint: '예: 서로 기념품 하나씩 골라주기' },
  experience: { label: '체험하기', icon: 'ticket', hint: '예: 야경 보면서 사진 찍기' },
  free: { label: '자유 입력', icon: 'sparkle', hint: '예: 강가 벤치에서 쉬어가기' },
};
export const questTypeOrder: QuestType[] = ['visit', 'food', 'photo', 'shop', 'experience', 'free'];

const fromCategory: Record<Category, QuestType> = { food: 'food', cafe: 'food', sight: 'visit', shop: 'shop', other: 'free' };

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
  return m < 1000 ? Math.max(1, Math.round(m / 10) * 10) + 'm' : (m / 1000).toFixed(m < 10000 ? 1 : 0) + 'km';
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

export type Need = 'arrival' | 'photo' | null;
type Proof = Pick<Snapshot, 'visits' | 'experiences' | 'photos' | 'places'>;
/**
 * What a quest still needs before it can be completed (same rules as the database, 202612210001):
 * a quest at a mapped place needs someone's GPS-verified arrival; photo and food quests need a
 * photo on a record of the quest. Place-free quests of other kinds need nothing.
 */
export function needOf(quest: Pick<Quest, 'id' | 'saved_id' | 'category'>, data: Proof): Need {
  const place = data.places.find(p => p.id === quest.saved_id);
  if (place && located(place) && !data.visits.some(v => v.saved_id === place.id && verified(v))) return 'arrival';
  const kind = typeOf(quest, place);
  if (kind === 'photo' || kind === 'food') {
    const records = new Set(data.experiences.filter(e => e.quest_id === quest.id).map(e => e.id));
    if (!data.photos.some(p => p.experience_id && records.has(p.experience_id))) return 'photo';
  }
  return null;
}
