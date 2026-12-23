import { createContext, useContext } from 'react';
import { create } from 'zustand';
import type { Experience, Quest, RecordKind, Saved } from '@/types/adventure';
import type { Adventure, Ready } from '@/features/trips/useAdventure';
import type { LngLat } from './motion';
import type { Picked } from './places';
import type { Stage } from './stage';
import type { Snap } from './ui';
import type { BackgroundState } from './background-policy';
import type { Spot } from './locations';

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
  | { type: 'dex' }
  | { type: 'wishes' }
  | { type: 'trip' }
  | { type: 'friends' }
  | { type: 'me' }
  /** Someone's character was tapped on the map. */
  | { type: 'person'; id: string };

/** The tab a panel belongs to (detail panels keep the tab they were opened from). */
export const rootOf: Record<Tab, Panel> = {
  map: { type: 'home' }, trip: { type: 'trip' }, quests: { type: 'quests' }, friends: { type: 'friends' }, me: { type: 'me' },
};

export const tabSnap: Record<Tab, Snap> = { map: 'peek', trip: 'full', quests: 'half', friends: 'full', me: 'full' };

export type Reward = { title: string; lines: string[]; xp?: number; levelUp?: boolean; kind?: 'quest' | 'arrive' | 'level' | 'badge' };

/** The destination the couple is heading to, with the way there drawn on the map. */
export type Goal = { quest?: string; saved?: string; name: string; point: LngLat; routed: boolean; metres: number };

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
  /** Partners' last shared locations while we are apart. */
  spots: Spot[];
  open: (panel: Panel, snap?: Snap) => void;
  setTab: (tab: Tab) => void;
  focus: (point: LngLat, zoom?: number) => void;
  /** Fit everyone on the trip into view. */
  focusAll: () => void;
  search: (text: string) => Promise<void>;
  results: (Picked & { address?: string })[];
  showResults: (results: (Picked & { address?: string })[]) => void;
  saveSpot: (picked: Picked) => Promise<string | null>;
  /** Set a quest's place (or any place) as the destination: quest becomes "이동 중", route is drawn. */
  headTo: (target: { quest?: Quest; name: string; lat: number; lng: number; saved?: string }) => Promise<void>;
  /** Walk the couple along the drawn route as a preview (planning mode). */
  preview: () => void;
  /** Mark arrival at a place: a check-in (real or simulated), a jump and sparkles. */
  arrive: (saved: string, simulated: boolean) => Promise<boolean>;
  /** fresh: re-read the snapshot first (right after uploading the proof photo). */
  complete: (quest: Quest, fresh?: boolean) => Promise<void>;
  setStatus: (quest: Quest, status: Quest['status']) => Promise<void>;
  clearGoal: () => void;
  celebrate: (reward: Reward) => void;
  toast: (message: string) => void;
  savedPlace: (id: string | null | undefined) => Saved | undefined;
};

export type Where = 'together' | 'apart';

export const GameContext = createContext<Game | null>(null);
export function useGame() {
  const game = useContext(GameContext);
  if (!game) throw Error('Game context missing');
  return game;
}

/** Celebration overlay queue (level up, achievement, quest clear). A store so effects can post. */
export const useReward = create<{ reward: Reward | null; show: (reward: Reward) => void; clear: () => void }>(set => ({
  reward: null,
  show: reward => set({ reward }),
  clear: () => set({ reward: null }),
}));

/** Short on-map notices. A store (not component state) so effects and async code can post them. */
export const useToast = create<{ message: string; at: number; show: (message: string) => void; clear: () => void }>(set => ({
  message: '', at: 0,
  show: message => set({ message, at: Date.now() }),
  clear: () => set({ message: '' }),
}));
