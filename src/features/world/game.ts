import { createContext, useContext } from 'react';
import { create } from 'zustand';
import type { Experience, Quest, RecordKind, Saved } from '@/types/adventure';
import type { Adventure, Ready } from '@/features/trips/useAdventure';
import type { LngLat } from './motion';
import type { Picked } from './places';
import type { Stage } from './stage';
import type { Snap } from './ui';

export type Panel =
  | { type: 'home' }
  | { type: 'place'; saved?: string; picked?: Picked; arrived?: boolean; simulated?: boolean }
  | { type: 'quests' }
  | { type: 'quest-edit'; quest?: Quest; saved?: string | null }
  | { type: 'record'; saved?: string | null; quest?: Quest | null; kind?: RecordKind; existing?: Experience; simulated?: boolean }
  | { type: 'dex' }
  | { type: 'party' }
  | { type: 'replay' }
  | { type: 'memories' }
  | { type: 'inventory' };

export type Reward = { title: string; lines: string[]; xp?: number; levelUp?: boolean };

export type Game = {
  state: Adventure;
  ready: Ready | null;
  me: string;
  stage: Stage;
  center: LngLat | null;
  open: (panel: Panel, snap?: Snap) => void;
  focus: (point: LngLat, zoom?: number) => void;
  showResults: (results: Picked[]) => void;
  saveSpot: (picked: Picked) => Promise<string | null>;
  travelTo: (place: { name: string; lat: number; lng: number; saved?: string; picked?: Picked }) => Promise<void>;
  /** Start a quest: mark it in progress and walk there in the simulation. */
  begin: (quest: Quest) => Promise<void>;
  complete: (quest: Quest) => Promise<void>;
  celebrate: (reward: Reward) => void;
  toast: (message: string) => void;
  savedPlace: (id: string | null | undefined) => Saved | undefined;
};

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
