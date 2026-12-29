import type { TripEvent } from './kinds';

/** What the characters do and say about an event. The words belong to the moment, not to who says them. */
type Act = { who: 'me' | 'them' | 'all'; action?: 'jump' | 'celebrate' | 'love' | 'photo'; ms?: number; say?: string; by?: 'me' | 'them'; /** An exclamation mark first. */ mark?: boolean };
const acts: Partial<Record<TripEvent['kind'], Act>> = {
  trip_start: { who: 'all', action: 'celebrate', ms: 3200, say: '출발! 어디부터 갈까?', by: 'me' },
  trip_end: { who: 'all', action: 'celebrate', ms: 3600, say: '정말 즐거웠어!', by: 'me' },
  coop_done: { who: 'all', action: 'celebrate', ms: 3200, say: '우리가 해냈어!', by: 'them' },
  arrive: { who: 'me', action: 'celebrate', ms: 1800, say: '도착!', by: 'me' },
  stay: { who: 'me', action: 'jump', ms: 900, say: '다녀왔습니다~', by: 'me' },
  close: { who: 'me' },
  mate_join: { who: 'them', action: 'love', say: '잘 부탁해!', by: 'them' },
  mate_done: { who: 'them', action: 'celebrate', say: '해냈다!', by: 'them' },
  mate_part: { who: 'them', action: 'celebrate', say: '난 끝났어!', by: 'them' },
  mate_accept: { who: 'them', action: 'jump', ms: 900, say: '이거 해 볼게!', by: 'them' },
  mate_new: { who: 'them', action: 'love', say: '이거 어때?', by: 'them' },
  discover: { who: 'them', action: 'love', say: '여기 가 보자!', by: 'them' },
  mate_note: { who: 'them', action: 'jump', ms: 900 },
  surprise: { who: 'all', action: 'jump', ms: 700, mark: true, by: 'me' },
  hidden: { who: 'all', action: 'jump', ms: 700, mark: true, by: 'me' },
};
export const actOf = (event: TripEvent): Act | null => event.kind === 'recap' || event.kind === 'day_wrap' || event.kind === 'near' || event.kind === 'day_end' ? null : acts[event.kind] ?? null;
/** Kinds whose place on the map sparkles for a moment. */
export const sparkles = new Set<TripEvent['kind']>(['arrive', 'coop_done', 'discover', 'mate_done', 'hidden']);
