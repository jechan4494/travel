// Quests on the map: which ones the tracker shows, what the map pin says, when a nearby quest is worth a word,
// and what a one-tap quest is called. Pure: no React, so Node's test runner loads it directly.
import type { Category, Quest, QuestType, Saved, Snapshot } from '../../types/adventure';
import { metres, type LngLat } from './motion';
import { crewOf, isOpen, needOf, phaseOf, type Need, type Phase } from './quests';

type Data = Pick<Snapshot, 'quests' | 'places' | 'visits' | 'experiences' | 'photos' | 'members'>;
type Located = Saved & { lat: number; lng: number };
const located = (p: Saved | undefined): p is Located => !!p && typeof p.lat === 'number' && typeof p.lng === 'number';

/**
 * When a nearby quest gets a word, in metres. "arrived" uses the trip's own check-in radius, so the map never says
 * "도착" where the database would refuse the arrival. GPS readings worse than `accuracy` are not trusted for it.
 */
export const DISCOVERY = { near: 500, close: 100, accuracy: 60, cooldown: 10 * 60_000, moving: 4.2 };

export type Row = { quest: Quest; place?: Saved; phase: Phase; distance: number | null; mine: boolean; mineDone: boolean };

/** A quest is mine to do when I am in its crew and have not done my part (together quests) or it is still open. */
export function rowsOf(data: Data, me: string, from: LngLat | null): Row[] {
  const members = data.members.map(m => m.user_id);
  return data.quests.map(quest => {
    const place = data.places.find(p => p.id === quest.saved_id);
    const crew = crewOf(quest, members);
    return {
      quest, place, phase: phaseOf(quest, data.visits),
      distance: from && located(place) ? metres(from, [place.lng, place.lat]) : null,
      mine: crew.includes(me), mineDone: (quest.done_by ?? []).includes(me),
    };
  });
}

/**
 * What the tracker follows, in order: the pinned quest, then the one under way (moving, then arrived), quests
 * planned for today, then the rest by distance and the couple's own order. Only open quests that are mine to do.
 */
export function trackerOrder(rows: Row[], pinned: string | null, today: string): Row[] {
  const open = rows.filter(r => isOpen(r.phase) && r.mine && !r.mineDone);
  const rank = (r: Row) => r.quest.id === pinned ? 0 : r.phase === 'moving' ? 1 : r.phase === 'arrived' ? 2
    : r.quest.due === today ? 3 : 4;
  return [...open].sort((a, b) => rank(a) - rank(b)
    || (a.distance ?? Infinity) - (b.distance ?? Infinity)
    || (a.quest.position ?? 1e9) - (b.quest.position ?? 1e9));
}

/** Today's progress for the tracker: quests due today, else the whole trip (held quests do not count). */
export function todayProgress(quests: Pick<Quest, 'status' | 'due'>[], today: string) {
  const todays = quests.filter(q => q.due === today);
  const scope = (todays.length ? todays : quests).filter(q => q.status !== 'SKIPPED');
  return { done: scope.filter(q => q.status === 'COMPLETED').length, total: scope.length, today: todays.length > 0 };
}

export type Stage = 'near' | 'close' | 'arrived';
/** How close a place is, or null when it is too far, or the reading too rough, to say anything. */
export function proximity(distance: number, accuracy: number | null, radius: number): Stage | null {
  if (accuracy != null && accuracy > Math.max(DISCOVERY.accuracy, radius)) return null;
  if (distance <= radius) return 'arrived';
  if (distance <= DISCOVERY.close) return 'close';
  if (distance <= DISCOVERY.near) return 'near';
  return null;
}

const order: Record<Stage, number> = { near: 1, close: 2, arrived: 3 };
export type Heard = Map<string, { stage: Stage; at: number }>;
/**
 * The one nearby quest worth a word now, if any. A quest is announced once per stage as it gets closer; the same or a
 * farther stage stays quiet for the cooldown, so walking back and forth at a border does not repeat it. While moving
 * fast (a car, a train) nothing is announced: no one should be asked to look at the phone then.
 */
export function discover(rows: Row[], heard: Heard, now: number, accuracy: number | null, radius: number,
  speed: number | null, today: string): { row: Row; stage: Stage } | null {
  if (speed != null && speed > DISCOVERY.moving) return null;
  const found = rows.filter(r => isOpen(r.phase) && r.mine && !r.mineDone && r.distance != null)
    .map(r => ({ row: r, stage: proximity(r.distance!, accuracy, radius) }))
    .filter((x): x is { row: Row; stage: Stage } => !!x.stage)
    .filter(x => {
      const last = heard.get(x.row.quest.id);
      return !last || order[x.stage] > order[last.stage] || now - last.at > DISCOVERY.cooldown && x.stage !== last.stage;
    })
    // Closest stage first, then today's plan, then the nearest.
    .sort((a, b) => order[b.stage] - order[a.stage] || Number(b.row.quest.due === today) - Number(a.row.quest.due === today)
      || a.row.distance! - b.row.distance!);
  return found[0] ?? null;
}

/** Walking speed in m/s from two GPS fixes, or null when they are too close in time to tell. */
export function speedOf(a: { point: LngLat; at: number } | null, b: { point: LngLat; at: number }) {
  if (!a || b.at - a.at < 2000) return null;
  return metres(a.point, b.point) / ((b.at - a.at) / 1000);
}

/** What the map pin of a place shows for its quests. */
export type Marker = 'tracked' | 'ready' | 'new' | 'photo' | 'food' | 'goal' | 'done' | null;
export function markerOf(rows: Row[], tracked: string | null, seen: Set<string>, data: Data, me: string): Marker {
  if (!rows.length) return null;
  const open = rows.filter(r => isOpen(r.phase));
  if (!open.length) return rows.some(r => r.phase === 'done') ? 'done' : null;
  if (open.some(r => r.quest.id === tracked)) return 'tracked';
  const mine = open.filter(r => r.mine && !r.mineDone);
  if (mine.some(r => needOf(r.quest, data, me) === null)) return 'ready';
  if (open.some(r => !seen.has(r.quest.id))) return 'new';
  const kinds = open.map(r => r.quest.category);
  if (kinds.includes('photo')) return 'photo';
  if (kinds.includes('food')) return 'food';
  return 'goal';
}

/** Words for a marker, so state never rides on colour alone (screen readers, colour blindness). */
export const markerLabels: Record<NonNullable<Marker>, string> = {
  tracked: '추적 중인 퀘스트', ready: '완료할 수 있는 퀘스트', new: '새 퀘스트', photo: '사진 퀘스트', food: '음식 퀘스트',
  goal: '가야 할 곳', done: '완료한 퀘스트',
};

/**
 * Where an off-screen target sits on the screen's edge: the point where the line from the screen centre to it
 * leaves the inset rectangle, and the angle to draw the arrow at (0 = right, clockwise, degrees). Null when on screen.
 * The projection already accounts for map rotation and tilt, so the arrow agrees with the map as drawn.
 */
export function edgePoint(width: number, height: number, x: number, y: number, inset: { top: number; right: number; bottom: number; left: number }) {
  const inside = x >= inset.left && x <= width - inset.right && y >= inset.top && y <= height - inset.bottom;
  if (inside && Number.isFinite(x) && Number.isFinite(y)) return null;
  const cx = (inset.left + width - inset.right) / 2, cy = (inset.top + height - inset.bottom) / 2;
  const dx = x - cx, dy = y - cy;
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || (dx === 0 && dy === 0)) return null;
  const hw = (width - inset.left - inset.right) / 2, hh = (height - inset.top - inset.bottom) / 2;
  const t = Math.min(dx ? hw / Math.abs(dx) : Infinity, dy ? hh / Math.abs(dy) : Infinity);
  return { x: cx + dx * t, y: cy + dy * t, angle: Math.atan2(dy, dx) * 180 / Math.PI };
}

/** The quick choices of the one-tap quest sheet. "함께하기" is an experience done together. */
export const quickKinds: { id: QuestType; label: string; icon: string; together?: boolean }[] = [
  { id: 'visit', label: '방문하기', icon: 'flag' },
  { id: 'food', label: '음식 먹기', icon: 'food' },
  { id: 'photo', label: '사진 찍기', icon: 'camera' },
  { id: 'shop', label: '쇼핑하기', icon: 'bag' },
  { id: 'experience', label: '함께하기', icon: 'users', together: true },
  { id: 'free', label: '자유 퀘스트', icon: 'sparkle' },
];

/** What a food place is known for, read from its name: "○○스시" → 초밥. */
const dishes: [RegExp, string][] = [
  [/스시|초밥|sushi|寿司|鮨/i, '초밥'], [/라멘|라면|ramen|ラーメン|拉麺/i, '라멘'], [/타코야키|たこ焼/i, '타코야키'],
  [/오코노미야키|お好み焼/i, '오코노미야키'], [/우동|udon|うどん/i, '우동'], [/소바|そば|蕎麦/i, '소바'],
  [/야키니쿠|焼肉|고기|bbq/i, '고기'], [/규카츠|돈카츠|돈까스|とんかつ|カツ/i, '돈카츠'], [/장어|うなぎ|鰻/i, '장어덮밥'],
  [/카레|curry|カレー/i, '카레'], [/피자|pizza/i, '피자'], [/버거|burger/i, '버거'], [/빵|베이커리|bakery|パン/i, '빵'],
  [/커피|카페|cafe|coffee|珈琲|喫茶/i, '커피'], [/디저트|케이크|cake|パフェ/i, '디저트'], [/이자카야|居酒屋/i, '안주'],
];
export function dishOf(name: string, category?: Category) {
  for (const [pattern, dish] of dishes) if (pattern.test(name)) return dish;
  return category === 'cafe' ? '커피' : null;
}

/**
 * A ready-made title for a one-tap quest, filled from the place: "노구치타로 라멘에서 라멘 먹기". The person can keep it
 * or change it. Without a place, a short generic line.
 */
export function quickTitle(kind: QuestType, place?: { name: string; category?: Category } | null) {
  const at = place?.name?.trim();
  if (!at) return { visit: '새로운 곳 가보기', food: '현지 음식 먹어보기', photo: '함께 사진 찍기', shop: '기념품 하나씩 사기',
    experience: '함께 특별한 체험하기', free: '' }[kind];
  switch (kind) {
    case 'visit': return place?.category === 'stay' ? `${at}에 도착하기` : `${at} 방문하기`;
    case 'food': {
      const dish = dishOf(at, place?.category);
      return place?.category === 'cafe' ? `${at}에서 ${dish ?? '음료'} 마시기` : `${at}에서 ${dish ?? '맛있는 음식'} 먹기`;
    }
    case 'photo': return `${at}에서 같이 사진 찍기`;
    case 'shop': return `${at}에서 마음에 드는 물건 사기`;
    case 'experience': return `${at}에서 함께 즐기기`;
    case 'free': return `${at}에서 `;
  }
}

/** The quest type that fits a place best, for the first highlighted choice. */
export function kindFor(category: Category | undefined): QuestType {
  return category === 'food' || category === 'cafe' ? 'food' : category === 'shop' ? 'shop' : category === 'sight' ? 'photo'
    : category === 'stay' ? 'visit' : 'visit';
}

/** How a quest of this kind is completed, in a few words, as the quick sheet shows it before saving. */
export function finishLine(kind: QuestType, hasPlace: boolean): string {
  if (hasPlace) return kind === 'photo' || kind === 'food' ? '도착하고 사진 남기면 완료' : '그 장소에 도착하면 완료';
  return kind === 'photo' || kind === 'food' ? '사진을 남기면 완료' : '한 줄 기록을 남기면 완료';
}

/** The proof a quick quest needs before it can be finished; mirrors public.proven (no shortcut past it). */
export function quickNeed(quest: Pick<Quest, 'id' | 'saved_id' | 'category' | 'proof' | 'together'>, data: Data, me: string): Need {
  return needOf(quest, data, me);
}

/** Sort for the quest book: what can be done now first, then by distance, finished last. */
export function bookOrder(rows: Row[], pinned: Set<string>, today: string) {
  const weight = (r: Row) => pinned.has(r.quest.id) ? 0 : r.phase === 'arrived' ? 1 : r.phase === 'moving' ? 2
    : r.quest.due === today ? 3 : isOpen(r.phase) ? 4 : r.phase === 'held' ? 5 : 6;
  return [...rows].sort((a, b) => weight(a) - weight(b) || (a.distance ?? Infinity) - (b.distance ?? Infinity)
    || (a.quest.position ?? 1e9) - (b.quest.position ?? 1e9));
}
