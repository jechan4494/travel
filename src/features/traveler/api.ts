// My own level, home town and expeditions (FastAPI /v1, backed by 202701020001). The server works out every amount;
// nothing here computes XP. An older server answers 404: then these screens simply are not there.
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useUser } from '@/features/auth/user';
import { ApiError, api, configured } from '@/services/api';
import type { Snapshot } from '@/types/adventure';
import type { Claimed, Expedition, Slot } from './words';

export type City = { id: number; name: string; country: string; code: string };
export type Traveler = {
  xp: number; level: number; floor: number; next: number;
  rank: string; rank_level: number; next_rank: string | null; next_rank_level: number | null;
  home: (City & { change_after: string }) | null;
  expeditions: number; km: number; cities: number; countries: number;
  recent: { kind: string; delta: number; label: string | null; at: string; expedition: string | null }[];
};
export type Forecast = { home: boolean; known: boolean; km: number | null; distance_xp: number; all_bonus: number; max_xp: number;
  first_city: boolean; first_country: boolean; quests: { slot: Slot; name: string; description: string; xp: number }[] };

const retry = (count: number, error: unknown) => !(error instanceof ApiError && error.status < 500 && error.status > 0) && count < 2;

export function useTraveler() {
  const user = useUser();
  return useQuery({ queryKey: ['traveler', user], enabled: !!user && configured, staleTime: 60_000, retry,
    queryFn: ({ signal }) => api<Traveler>('/me/traveler', { signal }) });
}

/** My side of this trip. Asked again whenever something new was recorded on it. */
export function useExpedition(trip: string | undefined, data: Snapshot | undefined) {
  const user = useUser();
  const stamp = `${data?.activity[0]?.id ?? ''}:${data?.trip?.phase ?? ''}`;
  return useQuery({ queryKey: ['expedition', user, trip, stamp], enabled: !!user && !!trip && !!data && configured, retry,
    placeholderData: keepPreviousData, staleTime: 30_000,
    queryFn: ({ signal }) => api<Expedition>('/trips/' + trip + '/expedition', { signal }) });
}

export function useForecast(draft: { country: string; city: string; start_date: string; end_date: string; relation?: string | null }, on: boolean) {
  const user = useUser();
  const params = new URLSearchParams({ country: draft.country.trim(), city: draft.city.trim(), start: draft.start_date, end: draft.end_date,
    ...(draft.relation ? { relation: draft.relation } : {}) }).toString();
  return useQuery({ queryKey: ['forecast', user, params], enabled: on && !!user && configured, retry, staleTime: 300_000,
    queryFn: ({ signal }) => api<Forecast>('/expeditions/preview?' + params, { signal }) });
}

export const findCities = (q: string, signal: AbortSignal) => api<City[]>('/cities?q=' + encodeURIComponent(q), { signal });

export function useTravelerActions() {
  const user = useUser();
  const client = useQueryClient();
  const refresh = () => Promise.all(['traveler', 'expedition', 'forecast'].map(k => client.invalidateQueries({ queryKey: [k, user] })));
  return {
    claim: async (trip: string) => {
      const result = await api<Claimed>(`/trips/${trip}/expedition/claim`, { method: 'POST' });
      await refresh();
      return result;
    },
    swap: async (trip: string, slot: Slot) => { await api(`/trips/${trip}/expedition/swap/${slot}`, { method: 'POST' }); await refresh(); },
    setHome: async (city: number) => { client.setQueryData(['traveler', user], await api<Traveler>('/me/home', { method: 'PUT', body: { city } })); await refresh(); },
  };
}
