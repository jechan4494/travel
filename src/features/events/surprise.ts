// Quests nobody planned: small things to do right where we already are. When to offer one, which, and when to keep quiet.
// They never send anyone anywhere: an offer has no destination, or is at the place we stand at. Pure and testable.
import type { Snapshot } from '../../types/adventure';
import { metres, type LngLat } from '../world/motion';
import { FOUND, SURPRISE } from './changes';
import type { Offer } from './kinds';

const MIN = 60_000, HOUR = 60 * MIN;
export const LIMITS = {
  /** Offers in one day, hidden ones apart; "no" this often means enough for today. */ perDay: 3, noes: 2,
  gap: 75 * MIN, /** After a no, or no answer. */ afterNo: 3 * HOUR, afterSilence: 2 * HOUR,
  /** Trip-local hours in which the app may suggest anything at all. */ from: 8, until: 22,
  /** Faster than a brisk walk (m/s): on a bike, in a car, running for a train. */ speed: 2.2, accuracy: 60,
  /** Nothing this close before a plan (minutes). */ before: 45,
  /** Chance per look (one a minute): it should come as a surprise, not on the hour. */ chance: 0.15,
};

export type Entry = { idea: string; at: number; day: string; answer: 'yes' | 'no' | 'none' | null; hidden?: boolean };
export type Now = {
  data: Pick<Snapshot, 'quests' | 'places' | 'visits' | 'experiences' | 'items' | 'members' | 'radius'>;
  me: string; phase: string; at: number; /** Trip-local. */ today: string; minutes: number;
  /** The time zone's own way to put a moment on a day. */ dayOf: (iso: string) => string;
  /** My position, or null without GPS. */ point: LngLat | null; accuracy: number | null; speed: number | null;
  /** Mates whose live position is near mine, or who walk with me. */ mates: string[];
  /** On the way to a destination, or anything else going on. */ busy: boolean;
};

const at = (now: Now, id: string | null) => {
  const p = now.data.places.find(x => x.id === id);
  return !!(p && now.point && p.lat != null && p.lng != null && metres(now.point, [p.lng, p.lat]) <= Math.max(60, now.data.radius));
};
const minutesOf = (time: string) => +time.slice(0, 2) * 60 + +time.slice(3, 5);

/** Why nothing may be offered now, or null. The words are for the developer panel. */
export function quiet(now: Now, log: Entry[]): string | null {
  const hour = Math.floor(now.minutes / 60);
  if (now.phase !== 'ACTIVE') return '여행 중이 아님';
  if (hour < LIMITS.from || hour >= LIMITS.until) return '쉬는 시간';
  if (now.data.members.length && !now.data.members.some(m => m.user_id === now.me)) return '이 여행의 멤버가 아님';
  if (now.busy) return '이동 중이거나 다른 일을 하는 중';
  if (now.speed != null && now.speed > LIMITS.speed) return '빠르게 이동 중';
  const plan = now.data.items.find(i => i.day === now.today && i.starts && !i.done && i.state !== 'skipped' && minutesOf(i.starts) - LIMITS.before <= now.minutes && now.minutes < minutesOf(i.starts) + (i.minutes ?? 60));
  if (plan) return '곧 일정이 있음';
  if (now.data.quests.some(q => q.due === now.today && (q.activity === SURPRISE || q.activity === FOUND) && (q.status === 'NOT_STARTED' || q.status === 'IN_PROGRESS') && !q.done_by?.includes(now.me))) return '진행 중인 돌발 퀘스트가 있음';
  const last = log.at(-1);
  if (last) {
    const wait = last.answer === 'no' ? LIMITS.afterNo : last.answer === 'yes' ? LIMITS.gap : LIMITS.afterSilence;
    if (now.at - last.at < wait) return '방금 제안했음';
  }
  if (log.filter(e => e.day === now.today && e.answer === 'no').length >= LIMITS.noes) return '오늘은 그만 받고 싶어 함';
  return null;
}

type Idea = { id: string; weight: number; when: (now: Now, hour: number) => boolean; offer: (now: Now) => Omit<Offer, 'idea' | 'hidden' | 'reward'> };
/** GPS good enough to say anything about where we are. */
const placed = (now: Now) => !!now.point && (now.accuracy ?? 0) <= LIMITS.accuracy;
const visitsToday = (now: Now) => now.data.visits.filter(v => !v.simulated && now.dayOf(v.created_at) === now.today);
const here = (now: Now) => now.data.places.find(p => p.category !== 'stay' && at(now, p.id) && now.data.visits.some(v => v.saved_id === p.id && !v.simulated));
const nameOf = (p: { label: string | null; name: string | null } | undefined) => p?.label || p?.name || '이곳';

export const ideas: Idea[] = [
  { id: 'scenery', weight: 3, when: (n, h) => placed(n) && h < 18 && (n.speed ?? 0) < 0.8,
    offer: () => ({ name: '지금 보이는 풍경 한 장 남기기', description: '서 있는 자리에서 마음에 드는 풍경을 찍어요. 찾으러 가지 않아도 괜찮아요.', category: 'photo', proof: 'photo', saved_id: null, together: false }) },
  { id: 'pair', weight: 4, when: (n, h) => n.mates.length > 0 && h < 21 && (n.speed ?? 0) < 0.8,
    offer: () => ({ name: '서로 한 장씩 찍어 주기', description: '잠깐 멈춰서 서로의 여행 사진을 찍어 줘요. 각자 한 장씩 올리면 함께 완료돼요.', category: 'photo', proof: 'photo', saved_id: null, together: true }) },
  // Only by daylight and while already strolling; the words ask for nothing beyond the way we are going.
  { id: 'alley', weight: 2, when: (n, h) => placed(n) && h >= 10 && h < 16 && n.speed != null && n.speed >= 0.4,
    offer: () => ({ name: '새로운 골목 풍경 하나 발견하기', description: '가던 길에서 보이는 밝고 사람 다니는 골목을 눈여겨봐요. 멀리 돌아가거나 외진 길로 들어가지는 마세요.', category: 'experience', proof: 'record', saved_id: null, together: false }) },
  { id: 'food', weight: 3, when: (n, h) => placed(n) && (h >= 11 && h < 14 || h >= 17 && h < 20) && !n.data.experiences.some(e => e.kind === 'food' && n.dayOf(e.visited_at) === n.today),
    offer: () => ({ name: '이 동네 음식 한 입 먹어보기', description: '근처에서 눈에 띄는 현지 음식이나 간식을 하나 맛봐요. 알레르기가 있으면 먼저 확인해요.', category: 'food', proof: 'photo', saved_id: null, together: false }) },
  { id: 'best', weight: 4, when: (n, h) => h >= 19 && visitsToday(n).length > 0,
    offer: () => ({ name: '오늘 가장 기억에 남는 곳 적기', description: '오늘 다녀온 곳 중 하나를 골라 한 줄로 남겨요.', category: 'free', proof: 'record', saved_id: null, together: false }) },
  { id: 'memory', weight: 4, when: n => placed(n) && n.data.members.length > 1 && !!here(n) && !n.data.experiences.some(e => e.saved_id === here(n)!.id && n.dayOf(e.visited_at) === n.today),
    offer: n => { const p = here(n); return { name: `${nameOf(p).slice(0, 40)}에서 추억 한 줄 남기기`, description: '지금 여기에서 함께 느낀 것을 한 줄로 남겨요.', category: 'free', proof: 'record', saved_id: p?.id ?? null, together: false }; } },
];

/** Found by doing what we were doing anyway: each once a trip, one a day. */
const secrets: Idea[] = [
  { id: 'three', weight: 1, when: n => new Set(visitsToday(n).filter(v => v.user_id === n.me).map(v => v.saved_id)).size >= 3,
    offer: () => ({ name: '오늘 들른 세 곳에 나만의 이름 붙이기', description: '하루에 세 곳을 다녀온 여행자에게만 열리는 퀘스트예요.', category: 'free', proof: 'record', saved_id: null, together: false }) },
  { id: 'sweep', weight: 1, when: n => { const day = n.data.quests.filter(q => q.due === n.today && q.status !== 'SKIPPED'); return day.length >= 2 && day.every(q => q.status === 'COMPLETED'); },
    offer: n => ({ name: n.data.members.length > 1 ? '오늘 서로에게 고마웠던 순간 적기' : '오늘의 나를 칭찬하는 한 줄 적기', description: '오늘의 퀘스트를 모두 끝내면 열리는 퀘스트예요.', category: 'free', proof: 'record', saved_id: null, together: n.data.members.length > 1 }) },
  { id: 'again', weight: 1, when: n => placed(n) && !!again(n),
    offer: n => { const p = again(n); return { name: `다시 찾은 ${nameOf(p).slice(0, 40)}, 달라진 점 적기`, description: '전에 왔던 곳을 다시 찾으면 열리는 퀘스트예요.', category: 'free', proof: 'record', saved_id: p?.id ?? null, together: false }; } },
];
const again = (n: Now) => n.data.places.find(p => p.category !== 'stay' && at(n, p.id) && n.data.visits.some(v => v.saved_id === p.id && v.user_id === n.me && !v.simulated && n.dayOf(v.created_at) < n.today));

const make = (idea: Idea, now: Now, hidden: boolean): Offer => ({ ...idea.offer(now), idea: idea.id, hidden, reward: hidden ? 80 : 50 });
const has = (now: Now, offer: Offer) => now.data.quests.some(q => q.name === offer.name && (q.saved_id ?? null) === offer.saved_id && q.status !== 'COMPLETED' && q.status !== 'SKIPPED');

/** The offer to make now, if any. `roll` is 0–1 (chance first, then which), so tests decide the luck. */
export function choose(now: Now, log: Entry[], roll: () => number): Offer | null {
  if (quiet(now, log)) return null;
  const hour = Math.floor(now.minutes / 60);
  if (!log.some(e => e.hidden && e.day === now.today)) for (const s of secrets)
    if (!log.some(e => e.idea === s.id) && s.when(now, hour)) { const offer = make(s, now, true); if (!has(now, offer)) return offer; }
  if (log.filter(e => e.day === now.today && !e.hidden).length >= LIMITS.perDay || roll() >= LIMITS.chance) return null;
  const open = ideas.filter(i => !log.some(e => e.idea === i.id && e.day === now.today) && i.when(now, hour) && !has(now, make(i, now, false)));
  let pick = roll() * open.reduce((sum, i) => sum + i.weight, 0);
  for (const i of open) { pick -= i.weight; if (pick < 0) return make(i, now, false); }
  return null;
}
