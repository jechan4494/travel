import { createContext, useContext } from 'react';
import { create } from 'zustand';
import type { Experience, Quest, RecordKind, Saved } from '@/types/adventure';
import type { Adventure, Ready } from '@/features/trips/useAdventure';
import type { LngLat } from './motion';
import type { Picked } from './places';
import type { Stage } from './stage';
import type { Snap } from './ui';
import type { Spot } from './locations';

export type Tab = 'map' | 'quests' | 'memories' | 'us';
export const tabs: { id: Tab; label: string; icon: 'map' | 'flag' | 'memory' | 'heart' }[] = [
  { id: 'map', label: '지도', icon: 'map' },
  { id: 'quests', label: '퀘스트', icon: 'flag' },
  { id: 'memories', label: '추억', icon: 'memory' },
  { id: 'us', label: '우리', icon: 'heart' },
];

export type Panel =
  | { type: 'home' }
  | { type: 'search' }
  | { type: 'place'; saved?: string; picked?: Picked & { address?: string }; arrived?: boolean; simulated?: boolean }
  | { type: 'quests' }
  | { type: 'quest-edit'; quest?: Quest; saved?: string | null }
  | { type: 'record'; saved?: string | null; quest?: Quest | null; kind?: RecordKind; existing?: Experience; simulated?: boolean;
      /** Photo or food quest: the record must carry a photo, and saving it completes the quest. */
      proof?: boolean }
  | { type: 'memories' }
  | { type: 'us' }
  | { type: 'dex' }
  | { type: 'wishes' };

/** The tab a panel belongs to (detail panels keep the tab they were opened from). */
export const rootOf: Record<Tab, Panel> = {
  map: { type: 'home' }, quests: { type: 'quests' }, memories: { type: 'memories' }, us: { type: 'us' },
};

export const tabSnap: Record<Tab, Snap> = { map: 'peek', quests: 'half', memories: 'full', us: 'full' };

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
  /** My location is shared with the partner. */
  sharing: boolean;
  /** Partners whose live location I am receiving. */
  partners: string[];
  /** Partners' last shared locations while we are apart. */
  spots: Spot[];
  open: (panel: Panel, snap?: Snap) => void;
  setTab: (tab: Tab) => void;
  focus: (point: LngLat, zoom?: number) => void;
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
