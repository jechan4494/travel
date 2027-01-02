// 찬 and 찌스: two characters met on the way (docs/hidden-couple.md). The server works out from arrivals whether I have met
// them (202701070001); an older server answers 404, and then they can simply be picked as before.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { useUser } from '@/features/auth/user';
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

/** Asks again after each arrival on the trip, mine or a mate's, and opens the meeting when nothing else is going on. */
export function useCoupleNews(data: Snapshot | undefined, quiet: boolean) {
  const user = useUser();
  const client = useQueryClient();
  const now = useCouple().data;
  const stamp = data ? `${data.trip?.phase ?? ''}:${data.visits.filter(v => !v.manual).length}` : '';
  const last = useRef(stamp), opened = useRef(false);
  const met = now?.met;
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
}
