// What can happen on a trip and how loudly the app says it. Pure: Node's test runner loads it directly.
import type { LngLat } from '../world/motion';

export type EventKind = 'trip_start' | 'trip_end' | 'day_end' | 'day_wrap' | 'arrive' | 'stay' | 'near' | 'close' | 'discover'
  | 'mate_join' | 'mate_near' | 'mate_accept' | 'mate_new' | 'mate_part' | 'mate_done' | 'mate_note' | 'coop_done' | 'surprise' | 'hidden' | 'recap';

/**
 * bubble: my character says it on the map. pill: one line at the top. card: opens into a card, may have buttons.
 * moment: the celebration in the middle of the screen (world/Reward). The louder, the rarer.
 */
export type Tier = 'bubble' | 'pill' | 'card' | 'moment';
export type Spec = {
  tier: Tier; /** Higher goes first. */ priority: 1 | 2 | 3 | 4 | 5;
  /** How long it stays, and how long it may wait for its turn before it is old news (ms). */ show: number; ttl: number;
  /** At least this long between two of the same kind (ms). */ gap?: number;
  icon: string; tone: 'green' | 'orange' | 'butter' | 'blue' | 'night';
  haptic: 'tick' | 'light' | 'medium' | 'success' | 'special';
  /** Sparkles around it: kept for what is special. */ sparkle?: boolean;
  /** News about mates: several waiting together become one card. */ news?: boolean;
};
const MIN = 60_000, HOUR = 60 * MIN;
export const specs: Record<EventKind, Spec> = {
  trip_start: { tier: 'moment', priority: 5, show: 6000, ttl: 12 * HOUR, icon: 'flag', tone: 'orange', haptic: 'special', sparkle: true },
  trip_end: { tier: 'moment', priority: 5, show: 7000, ttl: 72 * HOUR, icon: 'album', tone: 'butter', haptic: 'special', sparkle: true },
  coop_done: { tier: 'moment', priority: 5, show: 5000, ttl: 24 * HOUR, icon: 'users', tone: 'orange', haptic: 'special', sparkle: true },
  day_end: { tier: 'moment', priority: 5, show: 6000, ttl: 30 * MIN, icon: 'moon', tone: 'night', haptic: 'success' },
  arrive: { tier: 'card', priority: 4, show: 9000, ttl: 5 * MIN, icon: 'pin', tone: 'orange', haptic: 'success' },
  stay: { tier: 'card', priority: 4, show: 9000, ttl: 10 * MIN, icon: 'bed', tone: 'night', haptic: 'success' },
  hidden: { tier: 'card', priority: 4, show: 25_000, ttl: 10 * MIN, icon: 'sparkle', tone: 'butter', haptic: 'special', sparkle: true },
  mate_join: { tier: 'card', priority: 3, show: 7000, ttl: 24 * HOUR, icon: 'friends', tone: 'green', haptic: 'success', sparkle: true },
  surprise: { tier: 'card', priority: 3, show: 25_000, ttl: 5 * MIN, icon: 'sparkle', tone: 'orange', haptic: 'medium' },
  recap: { tier: 'card', priority: 3, show: 9000, ttl: 24 * HOUR, icon: 'bell', tone: 'green', haptic: 'light' },
  day_wrap: { tier: 'card', priority: 2, show: 9000, ttl: HOUR, icon: 'moon', tone: 'night', haptic: 'light' },
  near: { tier: 'pill', priority: 2, show: 5000, ttl: 2 * MIN, gap: MIN, icon: 'navigate', tone: 'blue', haptic: 'tick' },
  close: { tier: 'bubble', priority: 2, show: 3200, ttl: 40_000, icon: 'pin', tone: 'blue', haptic: 'tick' },
  discover: { tier: 'pill', priority: 2, show: 4800, ttl: 12 * HOUR, icon: 'pin', tone: 'butter', haptic: 'light', news: true },
  mate_accept: { tier: 'pill', priority: 2, show: 4500, ttl: 12 * HOUR, icon: 'flag', tone: 'orange', haptic: 'light', news: true },
  mate_new: { tier: 'pill', priority: 2, show: 4500, ttl: 12 * HOUR, icon: 'plus', tone: 'orange', haptic: 'tick', news: true },
  mate_part: { tier: 'pill', priority: 2, show: 4500, ttl: 12 * HOUR, icon: 'check', tone: 'green', haptic: 'light', news: true },
  mate_done: { tier: 'pill', priority: 2, show: 4500, ttl: 12 * HOUR, icon: 'check', tone: 'green', haptic: 'light', news: true },
  mate_note: { tier: 'pill', priority: 1, show: 4000, ttl: 2 * HOUR, icon: 'heart', tone: 'green', haptic: 'tick', news: true },
  mate_near: { tier: 'bubble', priority: 1, show: 3000, ttl: 30_000, icon: 'heart', tone: 'orange', haptic: 'light' },
};

/** Where a tap leads. Data, not functions: an event survives a restart while it waits. */
export type Target = { type: 'quest'; id: string } | { type: 'place'; id: string; arrived?: boolean } | { type: 'person'; id: string }
  | { type: 'point'; point: LngLat } | { type: 'panel'; panel: 'quests' | 'day-end' | 'memories' | 'trip'; day?: string };

/** A quest offered by the app itself. Nothing exists until it is accepted. */
export type Offer = { idea: string; hidden: boolean; name: string; description: string; category: 'visit' | 'food' | 'photo' | 'shop' | 'experience' | 'free';
  proof: 'auto' | 'photo' | 'record'; saved_id: string | null; together: boolean; reward: number };

export type TripEvent = {
  /** The same thing that happened always has the same key, on every phone and after every restart. */
  key: string; kind: EventKind; at: number;
  /** Not before this time: leaves room for the message that explains it better. */ readyAt?: number;
  title: string; body?: string; lines?: string[];
  /** What a character says about it. */ say?: string;
  /** me: only my phone. mate: what a mate did. crew: everyone sees the same moment. */
  scope: 'me' | 'mate' | 'crew';
  /** Whose characters react. */ who?: string[];
  /** Where on the map it happened. */ point?: LngLat;
  target?: Target; /** Words on the card's button. */ action?: string;
  offer?: Offer;
  /** Events this one already tells. */ covers?: string[];
  /** It can really happen again: shown again only this long (ms) after the last time. */ again?: number;
};
