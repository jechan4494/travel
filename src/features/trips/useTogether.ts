import { useQueries, useQueryClient } from '@tanstack/react-query';
import { randomUUID } from 'expo-crypto';
import { create } from 'zustand';
import { useFriends, useInvitations } from '@/features/social/api';
import type { Stay } from '@/features/world/stays';
import { api, configured } from '@/services/api';
import { read, remember } from '@/services/offline';
import type { Snapshot } from '@/types/adventure';
import { advise, ahead, missing, movable, twin, type Crew } from './together';
import { send, useActive } from './useAdventure';

/** My other trips that are still to come or under way, with who is on them. Only what the server lets me see. */
export function useCrews(): Crew[] {
  const { id, trip, list } = useActive();
  const others = (list.data ?? []).filter(t => t.id !== trip?.id && ahead(t)).slice(0, 6);
  return useQueries({
    queries: others.map(t => ({ queryKey: ['crew', id, t.id], enabled: !!id && configured, staleTime: 60_000, refetchInterval: 120_000, retry: 1,
      queryFn: ({ signal }: { signal: AbortSignal }) => api<Snapshot>('/trips/' + t.id + '/snapshot', { signal }) })),
    combine: results => results.flatMap((r, i) => r.data && others[i] ? [{ trip: others[i], data: r.data, mates: r.data.members.filter(m => m.user_id !== id).map(m => m.user_id) }] : []),
  });
}

/** Notices put away, on this device. */
const useClosed = create<{ of: Record<string, string[]> }>(() => ({ of: {} }));
export function useTogether(mates: number) {
  const { id, trip } = useActive();
  const crews = useCrews(), invitations = useInvitations(), friends = useFriends();
  const closed = useClosed(s => s.of[id]) ?? read<string[]>('together-closed-' + id) ?? [];
  const advice = !id ? null : advise({ trip, mates, crews, invitations: invitations.data ?? [], friends: friends.data?.length ?? 0, closed });
  const close = (key: string) => {
    const next = [...closed.filter(k => k !== key), key].slice(-50);
    remember('together-closed-' + id, next);
    useClosed.setState(s => ({ of: { ...s.of, [id]: next } }));
  };
  return { advice, close, friends: friends.data ?? [] };
}

/**
 * Copies what I saved on a trip of my own to the trip we share: places, where we stay, and stops on days both trips
 * have. Nothing is taken away from the old trip, and what is there already is not added twice.
 */
export function useBring() {
  const client = useQueryClient();
  return async (from: Crew, to: { trip: Crew['trip']; data: Snapshot }) => {
    const act = (operation: 'spot' | 'place' | 'schedule', payload: Record<string, unknown>) => send(to.trip.id, { operation, payload, request_id: randomUUID() });
    const fresh = await api<Snapshot>('/trips/' + to.trip.id + '/snapshot'), there = new Map<string, string>();
    let places = 0;
    try {
      for (const p of from.data.places) { const same = twin(p, fresh.places); if (same) there.set(p.id, same.id); }
      for (const p of missing(from.data.places, fresh.places)) {
        const made = await act('spot', { name: p.name || p.label, category: p.category, lat: p.lat, lng: p.lng, favorite: p.favorite, ...(p.osm_ref ? { osm_ref: p.osm_ref } : {}), ...(p.reason ? { reason: p.reason } : {}) });
        if (!made.id) continue;
        there.set(p.id, made.id); places++;
        if (p.label && p.label !== p.name) await act('place', { id: made.id, label: p.label, favorite: p.favorite });
      }
      const inside = (day: string | null) => day && day >= to.trip.start_date && day <= to.trip.end_date ? day : undefined;
      const had = new Set((await api<Stay[]>('/trips/' + to.trip.id + '/stays')).map(s => s.saved_id));
      for (const s of await api<Stay[]>('/trips/' + from.trip.id + '/stays')) {
        const place = there.get(s.saved_id), first = inside(s.check_in), last = inside(s.check_out);
        if (!place || had.has(place)) continue;
        const body = { saved_id: place, check_in: first && last ? first : undefined, check_out: first && last ? last : undefined, check_in_time: s.check_in_time, check_out_time: s.check_out_time, booking: s.booking, memo: s.memo };
        await api('/trips/' + to.trip.id + '/stays', { method: 'PUT', body: Object.fromEntries(Object.entries(body).filter(([, v]) => v != null && v !== '')) });
      }
      for (const i of movable(from.data.items, to.trip)) {
        const place = there.get(i.saved_id);
        if (!place || fresh.items.some(x => x.saved_id === place && x.day === i.day)) continue;
        await act('schedule', { day: i.day, saved_id: place, once: true, memo: i.memo ?? '', ...(i.starts ? { starts: i.starts.slice(0, 5) } : {}), ...(i.minutes ? { minutes: i.minutes } : {}), ...(i.travel ? { travel: i.travel } : {}) });
      }
      return places;
    } finally { for (const key of ['adventure', 'stays']) void client.invalidateQueries({ queryKey: [key, to.trip.id] }); }
  };
}
