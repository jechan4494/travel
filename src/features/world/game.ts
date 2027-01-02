import type { StayQuest } from './required';
import { createContext, useContext } from 'react';
import { create } from 'zustand';
import type { DayMark, Experience, Item, Quest, QuestType, RecordKind, Saved, Style } from '@/types/adventure';
import type { Band } from '@/features/itinerary/order';
import type { Placing } from '@/features/itinerary/useStops';
import type { Adventure, Ready } from '@/features/trips/useAdventure';
import type { LngLat } from './motion';
import type { Picked } from './places';
import type { Stage } from './stage';
import type { Snap } from './ui';
import type { BackgroundState } from './background-policy';
import type { Spot } from './locations';
import type { Ask } from './ask-api';
import type { Draft, Proposal } from './quest-api';
import type { Stay } from './stays';
import type { LocationFix, MyLocation } from './location-state';
import type { PrepId, PrepStep } from './prepare';

export type Tab = 'map' | 'trip' | 'quests' | 'friends' | 'me';
export const tabs: { id: Tab; label: string; icon: 'map' | 'itinerary' | 'flag' | 'friends' | 'user' }[] = [
  { id: 'map', label: '지도', icon: 'map' },
  { id: 'trip', label: '여행 일정', icon: 'itinerary' },
  { id: 'quests', label: '퀘스트', icon: 'flag' },
  { id: 'friends', label: '친구', icon: 'friends' },
  { id: 'me', label: '마이', icon: 'user' },
];
/** Older links (?tab=us, ?tab=memories) open the tab that holds those screens now. */
export const tabAlias: Record<string, Tab> = { us: 'trip', memories: 'trip' };

export type Panel =
  | { type: 'home' }
  | { type: 'search' }
  | { type: 'place'; saved?: string; picked?: Picked & { address?: string }; arrived?: boolean; simulated?: boolean }
  | { type: 'quests' }
  | { type: 'quest-edit'; quest?: Quest; saved?: string | null }
  | { type: 'record'; saved?: string | null; quest?: Quest | null; kind?: RecordKind; existing?: Experience; simulated?: boolean;
      /** Photo or food quest: the record must carry a photo, and saving it completes the quest. */
      proof?: 'photo' | 'record' }
  | { type: 'memories' }
  | { type: 'us' }
  /** Where my position goes, and where my mates are. */
  | { type: 'location' }
  /** Inviting mates, and answering those who ask to join. */
  | { type: 'invite' }
  | { type: 'dex' }
  | { type: 'wishes' }
  | { type: 'trip' }
  | { type: 'friends' }
  | { type: 'me' }
  /** Someone's character was tapped on the map. */
  | { type: 'person'; id: string }
  /** One quest, small: where it is, who is in it, and the next step. Opened from the tracker or a pin. */
  | { type: 'quest'; id: string }
  /** The one-tap quest sheet: pre-filled from a place; `to` suggests it to a mate instead of creating it. */
  | { type: 'quest-quick'; saved?: string; picked?: Picked & { address?: string }; kind?: QuestType; to?: string; name?: string }
  /** Finishing a quest the quick way, fitted to its kind. */
  | { type: 'quest-done'; id: string }
  /** Choosing or editing a 묵을곳 (place to stay). */
  | { type: 'stay'; saved?: string; /** The 묵을곳 whose quests to start with. */ quests?: string; picked?: Picked & { address?: string } }
  /** "여기 어때?": asking the mates about a saved place. */
  | { type: 'ask'; saved: string }
  /** "일정에 추가": a day and a time for a saved place. */
  | { type: 'schedule'; saved: string; /** Changing this stop instead of adding one. */ item?: string }
  /** One stop of today: everything besides going there and clearing it. */
  | { type: 'stop'; id: string }
  /** Where else to go today. */
  | { type: 'stops' }
  /** Which day and which hours of the plan the map shows. */
  | { type: 'plan-view' }
  /** The morning of a travel day (or whenever the app is first opened on it). */
  | { type: 'briefing' }
  /** Real places around here that fit the hour. */
  | { type: 'explore' }
  /** 계획형 / 자유형. */
  | { type: 'style' }
  /** "오늘의 모험을 마칠까요?" */
  | { type: 'day-end'; day?: string };

/** The tab a panel belongs to (detail panels keep the tab they were opened from). */
export const rootOf: Record<Tab, Panel> = {
  map: { type: 'home' }, trip: { type: 'trip' }, quests: { type: 'quests' }, friends: { type: 'friends' }, me: { type: 'me' },
};

export const tabSnap: Record<Tab, Snap> = { map: 'peek', trip: 'full', quests: 'half', friends: 'full', me: 'full' };

export type Reward = { title: string; lines: string[]; xp?: number; /** 점: the trip's shared score. XP: my own level. */ unit?: '점' | 'XP'; levelUp?: boolean; kind?: 'quest' | 'arrive' | 'level' | 'badge' | 'event';
  /** Events: their own picture, who celebrates, confetti, how long it stays and where its button leads. */
  icon?: string; night?: boolean; who?: string[]; confetti?: boolean; show?: number; action?: { label: string; run: () => void };
  /** Quests: my XP bar before and after, today's progress after, the quest to do next, and two characters together. */
  bar?: { from: number; to: number; rank: number }; progress?: { done: number; total: number };
  next?: { id: string; name: string }; record?: Quest; together?: boolean };

/** The destination the couple is heading to, with the way there drawn on the map. */
export type Goal = { quest?: string; saved?: string; name: string; point: LngLat; routed: boolean; metres: number };

/** Today's plan as I am living it. Numbers are worked out from it each time (itinerary/order.ts), never kept. */
export type Journey = {
  /** False on a server that cannot keep stops per person. */ on: boolean;
  today: string; /** The day new stops go to, or null when the trip has no day left. */ addDay: string | null;
  /** What the map shows: a day, or null for every day; and a time of day. */ shown: string | null; band: Band;
  items: Item[]; heading: Item | null; /** I chose it myself. */ chosen: boolean; numbers: Map<string, number>; waiting: Set<string>;
  style: Style | null; marks: DayMark;
  clear: (item: Item) => Promise<void>; skip: (item: Item) => Promise<void>; reopen: (item: Item) => Promise<void>;
  head: (item: Item | null) => Promise<void>;
  add: (saved: string, placing?: Partial<Placing>) => Promise<string | null>;
  /** "지금 방문하기": today's stop there becomes the destination, added first if there is none. */
  visitNow: (saved: string) => Promise<void>;
  setStyle: (style: Style) => Promise<void>; mark: (mark: keyof DayMark | 'resumed') => Promise<void>;
  view: (day: string | 'all', band: Band) => void; /** 오늘, or DAY n. */ dayName: (day: string) => string;
};

export type Game = {
  state: Adventure;
  ready: Ready | null;
  me: string;
  stage: Stage;
  center: LngLat | null;
  tab: Tab;
  goal: Goal | null;
  /** Live GPS is on: the "실제 여행" mode. Otherwise the map is in planning mode. */
  live: boolean;
  /** Where the couple is now: together (partner walks beside me), apart (each shares), or not said. */
  where: Where | null;
  chooseWhere: (where: Where) => void;
  /** My location is shared with this trip's members (server-checked: ACTIVE trip, my consent, not hidden). */
  sharing: boolean;
  /** Turn my sharing on (asks for consent first) or off; hide for a while. */
  setSharing: (on: boolean) => void;
  hide: (minutes: number) => void;
  /** Background sharing on this phone (null on the web or before it is known). */
  background: BackgroundState | null;
  setBackground: (on: boolean) => void;
  setSaver: (on: boolean) => void;
  /** PLANNING / ACTIVE / COMPLETED / CANCELLED, as the server sees it now. */
  phase: string;
  /** Partners whose live location I am receiving. */
  partners: string[];
  /** Partners' last shared locations (not asked for while we walk together). */
  spots: Spot[];
  /** When a partner's live position last arrived (ms), or null. */
  heardAt: (user: string) => number | null;
  /** My position is really going out: shared, and this phone knows where it is. */
  sending: boolean;
  journey: Journey;
  /** The quest an overnight trip always has, or null (day trips). */
  stayQuest: StayQuest | null;
  open: (panel: Panel, snap?: Snap) => void;
  setTab: (tab: Tab) => void;
  focus: (point: LngLat, zoom?: number, lift?: boolean) => void;
  /** Fit everyone on the trip into view. */
  focusAll: () => void;
  search: (text: string) => Promise<void>;
  results: (Picked & { address?: string })[];
  showResults: (results: (Picked & { address?: string })[]) => void;
  saveSpot: (picked: Picked) => Promise<string | null>;
  /** Set a quest's place (or any place) as the destination: quest becomes "이동 중", route is drawn. */
  headTo: (target: { quest?: Quest; name: string; lat: number; lng: number; saved?: string }) => Promise<void>;
  /** "들를 곳에 추가": a saved place becomes a stop of the trip without asking. */
  addStop: (saved: string) => Promise<void>;
  /** Walk the couple along the drawn route as a preview (planning mode). */
  preview: () => void;
  /** Mark arrival at a place: a check-in (real or simulated), a jump and sparkles. */
  arrive: (saved: string, simulated: boolean) => Promise<boolean>;
  /** fresh: re-read the snapshot first (right after uploading the proof photo). */
  complete: (quest: Quest, fresh?: boolean, quick?: boolean) => Promise<void>;
  /** Its proof was just put in the waiting line: the completion follows it there. */
  completeLater: (quest: Quest) => Promise<void>;
  /** Deletes a quest, with an undo while nobody has begun it. */
  removeQuest: (quest: Quest) => Promise<void>;
  setStatus: (quest: Quest, status: Quest['status']) => Promise<void>;
  clearGoal: () => void;
  celebrate: (reward: Reward) => void;
  toast: (message: string, action?: ToastAction, more?: ToastAction[]) => void;
  savedPlace: (id: string | null | undefined) => Saved | undefined;
  /** The quest the tracker follows (pinned, else the first in order) and the pinned one, if any. */
  tracked: string | null;
  pinned: string | null;
  pin: (id: string | null) => void;
  /** Follow another quest in the tracker (swipe or ‹ ›). */
  track: (id: string, still?: boolean) => void;
  /** Show a quest: the map goes to its place, the pin is highlighted, and a small sheet opens. */
  showQuest: (id: string) => void;
  /** Suggest a quest to a mate: nothing is assigned until they accept. */
  propose: (to: string, draft: Draft) => Promise<boolean>;
  proposals: Proposal[];
  /** Questions about places ("여기 어때?"); null while this server cannot ask. */
  asks: Ask[] | null;
  askPlace: (saved: string, note: string, day: string | null) => Promise<boolean>;
  answerAsk: (ask: Ask, yes: boolean) => Promise<void>;
  cancelAsk: (ask: Ask) => Promise<void>;
  answer: (proposal: Proposal, accept: boolean) => Promise<void>;
  /** The trip's 묵을곳 with their dates. */
  stays: Stay[];
  /** Quests seen in the tracker or the book (a pin's "!" means one not seen yet). */
  seen: Set<string>;
  /** Choosing on the map: any building or place tapped becomes the 묵을곳, or the place to make a quest at. */
  picking: 'stay' | 'quest' | null;
  startPick: (kind: 'stay' | 'quest', search?: boolean) => void;
  stopPick: () => void;
  /** Getting ready: every step, and the one to offer now (null when there is nothing left to ask). */
  prep: PrepStep[];
  prepNow: PrepStep | null;
  prepare: (id: PrepId) => void;
  postpone: (id: PrepId) => void;
  /** The tutorial is on screen. */
  teaching: boolean;
  /** Where my position goes now, and the way to put it right. */
  location: MyLocation;
  fixLocation: (what: LocationFix) => void;
  /** A save or a search outside `act` failed: the tutorial offers to try again or go on. */
  stumbled: () => void;
  /** After a 묵을곳 is saved: back to the map, where the next step waits. */
  stayAdded: (point: LngLat | null) => void;
  /** After a quest is registered: the map stays where it is, and one more is a tap away. */
  questAdded: (id: string, name: string, queued?: boolean) => void;
  /** Close the open sheet one step: to the place it was opened from, else the tab's own page. */
  back: () => void;
  /** Map is being dragged or zoomed: floating UI shrinks. */
  interacting: boolean;
};

export type Where = 'together' | 'apart';

export const GameContext = createContext<Game | null>(null);
export function useGame() {
  const game = useContext(GameContext);
  if (!game) throw Error('Game context missing');
  return game;
}

/** Celebration overlay queue (level up, achievement, quest clear). A store so effects can post. */
/** Two celebrations at one moment (a quest, and the badge or level it brought) are one card: the quest leads, the rest are lines on it. */
export function joinRewards(now: Reward, next: Reward): Reward {
  const rank = (r: Reward) => r.kind === 'badge' ? 0 : r.kind === 'level' ? 1 : 2;
  if (rank(now) === 2 && rank(next) === 2) return next;
  // My own XP leads a badge, so its number is never lost under one.
  const [lead, rest] = rank(next) > rank(now) ? [next, now] : [now, next];
  return { ...lead, who: lead.who ?? rest.who, levelUp: lead.levelUp || rest.levelUp, lines: [...new Set([...lead.lines, ...(rest.kind === 'badge' ? rest.lines.map(l => '배지 · ' + l) : rest.lines)])] };
}
export const useReward = create<{ reward: Reward | null; show: (reward: Reward) => void; clear: () => void }>(set => ({
  reward: null,
  show: next => set(({ reward: now }) => ({ reward: now ? joinRewards(now, next) : next })),
  clear: () => set({ reward: null }),
}));

/** Short on-map notices. A store (not component state) so effects and async code can post them. */
export type ToastAction = { label: string; run: () => void };
export const useToast = create<{ message: string; at: number; action?: ToastAction; more?: ToastAction[]; show: (message: string, action?: ToastAction, more?: ToastAction[]) => void; clear: () => void }>(set => ({
  message: '', at: 0,
  show: (message, action, more) => set({ message, action, more, at: Date.now() }),
  clear: () => set({ message: '', action: undefined, more: undefined }),
}));
