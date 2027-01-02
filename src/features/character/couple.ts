// 찬 and 찌스: two characters met on the way (docs/hidden-couple.md). The server works out from arrivals whether I have met
// them (202701070001); an older server answers 404, and then they can simply be picked as before.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { useUser } from '@/features/auth/user';
import { localDate } from '@/features/trips/model';
import { api, ApiError, configured } from '@/services/api';
import type { Snapshot } from '@/types/adventure';

export type Couple = { met: boolean; via?: 'together' | 'alone' | 'kept' | 'gift'; fresh?: boolean };

export function useCouple() {
  const user = useUser();
  return useQuery({ queryKey: ['couple', user], enabled: !!user && configured, staleTime: 60_000,
    retry: (count, error) => !(error instanceof ApiError && error.status < 500 && error.status > 0) && count < 2,
    queryFn: async ({ signal }): Promise<Couple> => {
      try { return await api<Couple>('/me/couple', { signal }); }
      catch (error) { if (error instanceof ApiError && error.status === 404) return { met: true, via: 'kept', fresh: false }; throw error; }
    } });
}

/** Told once, on any device. */
export function useCoupleSeen() {
  const user = useUser();
  const client = useQueryClient();
  return () => api('/me/couple/seen', { method: 'PUT' })
    .then(() => client.setQueryData<Couple>(['couple', user], now => now && { ...now, fresh: false })).catch(() => {});
}

/** A day they celebrate: the day they met, or one's birthday. Which days these are is known only to the database. */
export type CoupleDay = { kind: 'met' | 'boy' | 'girl'; fresh: boolean; years: number | null } | null;
export function useCoupleDay(on = true) {
  const user = useUser(), day = localDate();
  return useQuery({ queryKey: ['couple-day', user, day], enabled: on && !!user && configured, staleTime: 60 * 60_000,
    retry: (count, error) => !(error instanceof ApiError && error.status < 500 && error.status > 0) && count < 2,
    queryFn: async ({ signal }): Promise<CoupleDay> => {
      try { return await api<CoupleDay>('/me/couple/day?on=' + day, { signal }); }
      catch (error) { if (error instanceof ApiError && error.status === 404) return null; throw error; }
    } });
}
export function useCoupleDaySeen() {
  const user = useUser();
  const client = useQueryClient();
  const day = localDate();
  return () => api('/me/couple/day/seen?on=' + day, { method: 'PUT' })
    .then(() => client.setQueryData<CoupleDay>(['couple-day', user, day], now => now && { ...now, fresh: false })).catch(() => {});
}

/** Asks again after each arrival on the trip, mine or a mate's, and opens the meeting when nothing else is going on. */
export function useCoupleNews(data: Snapshot | undefined, quiet: boolean) {
  const user = useUser();
  const client = useQueryClient();
  const now = useCouple().data;
  const stamp = data ? `${data.trip?.phase ?? ''}:${data.visits.filter(v => !v.manual).length}` : '';
  const last = useRef(stamp), opened = useRef(false);
  const met = now?.met;
  const party = useCoupleDay(!!met).data, celebrated = useRef('');
  useEffect(() => {
    if (last.current === stamp) return;
    last.current = stamp;
    if (!met) void client.invalidateQueries({ queryKey: ['couple', user] });
  }, [stamp, met, client, user]);
  useEffect(() => {
    if (quiet || !now?.fresh || opened.current) return;
    opened.current = true;
    router.push('/couple');
  }, [quiet, now]);
  // Their meeting comes first; the day waits until the map is back.
  useEffect(() => {
    const today = localDate();
    if (quiet || !now || now.fresh || !party?.fresh || celebrated.current === today) return;
    celebrated.current = today;
    router.push({ pathname: '/couple', params: { day: '1' } });
  }, [quiet, now, party]);
}
