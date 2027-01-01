// My own level, home town and expeditions (FastAPI /v1, backed by 202701020001). The server works out every amount;
// nothing here computes XP. An older server answers 404: then these screens simply are not there.
import { useEffect, useRef } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useUser } from '@/features/auth/user';
import { ApiError, api, configured } from '@/services/api';
import type { Snapshot } from '@/types/adventure';
import { newsOf, type Expedition, type News, type Row, type Slot } from './words';
import { useReward } from '@/features/world/game';

export type City = { id: number; name: string; country: string; code: string };
export type Traveler = {
  xp: number; level: number; floor: number; next: number;
  rank: string; rank_level: number; next_rank: string | null; next_rank_level: number | null;
  home: (City & { change_after: string }) | null;
  expeditions: number; km: number; quests: number; cities: number; countries: number;
  /** Earned, and not celebrated on any device yet. */
  news: News | null;
  recent: (Row & { at: string; expedition: string | null })[];
};
export type Forecast = { home: boolean; known: boolean; km: number | null; distance_xp: number; quest_xp: number; all_bonus: number; first_xp: number; max_xp: number;
  first_city: boolean; first_country: boolean; quests: { slot: Slot; name: string; description: string; xp: number }[] };

const retry = (count: number, error: unknown) => !(error instanceof ApiError && error.status < 500 && error.status > 0) && count < 2;

export function useTraveler() {
  const user = useUser();
  return useQuery({ queryKey: ['traveler', user], enabled: !!user && configured, staleTime: 60_000, retry,
    queryFn: ({ signal }) => api<Traveler>('/me/traveler', { signal }) });
}

const stampOf = (data: Snapshot | undefined) => `${data?.activity[0]?.id ?? ''}:${data?.trip?.phase ?? ''}`;

/**
 * What I earned since anyone told me, on any device: shown once, then marked as seen. XP is paid where the record is saved,
 * so the traveller is asked again whenever something new is on the trip.
 */
export function useTravelerNews(data: Snapshot | undefined, quiet: boolean) {
  const user = useUser();
  const client = useQueryClient();
  const now = useTraveler().data;
  const show = useReward(s => s.show);
  const stamp = stampOf(data), last = useRef(stamp);
  const told = useRef(0);
  useEffect(() => {
    if (last.current === stamp) return;
    last.current = stamp;
    void client.invalidateQueries({ queryKey: ['traveler', user] });
  }, [stamp, client, user]);
  useEffect(() => {
    if (quiet || !now?.news || now.news.entry <= told.current) return;
    told.current = now.news.entry;
    const { title, lines, grown, settled } = newsOf(now.news, now.level);
    show({ title, lines, xp: now.news.xp, unit: 'XP', kind: 'level', icon: 'trophy', levelUp: grown, confetti: grown || settled, show: settled ? 12_000 : undefined });
    // Not reached: it is told once more next time, never lost.
    void api('/me/traveler/seen', { method: 'PUT', body: { entry: now.news.entry } }).catch(() => {});
  }, [now, quiet, show]);
}

/** My side of this trip. Asked again whenever something new was recorded on it. */
export function useExpedition(trip: string | undefined, data: Snapshot | undefined) {
  const user = useUser();
  const stamp = stampOf(data);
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
  const change = (path: string, method: 'POST' | 'PUT', body?: object) => async (trip: string) => {
    const result = await api<Expedition>(`/trips/${trip}/expedition/${path}`, { method, ...(body ? { body } : {}) });
    await refresh();
    return result;
  };
  return {
    start: change('start', 'POST'),
    plan: change('plan', 'POST'),
    finish: (trip: string, anyway: boolean) => change('finish', 'POST', { anyway })(trip),
    choose: (trip: string, slot: Slot, template: string) => change('quests/' + slot, 'PUT', { template })(trip),
    setHome: async (city: number) => { client.setQueryData(['traveler', user], await api<Traveler>('/me/home', { method: 'PUT', body: { city } })); await refresh(); },
  };
}
