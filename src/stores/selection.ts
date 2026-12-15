import { create } from 'zustand';
import { read, remember } from '@/services/offline';

type Selection = { ids: Record<string, string>; select: (user: string, trip: string) => void };
export const useSelection = create<Selection>(set => ({
  ids: {},
  select: (user, trip) => {
    remember('active-' + user, trip);
    set(state => ({ ids: { ...state.ids, [user]: trip } }));
  },
}));
export function useTripId(user: string) {
  return useSelection(s => s.ids[user] ?? read<string>('active-' + user));
}
