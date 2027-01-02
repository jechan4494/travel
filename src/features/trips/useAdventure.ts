import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { randomUUID } from 'expo-crypto';
import { useMemo } from 'react';
import { nameFrom, usePlaceNames } from '@/features/places/usePlace';
import { notify } from '@/lib/dialog';
import { ApiError, api, configured } from '@/services/api';
import { enqueue, pending, read, remember } from '@/services/offline';
import { useTripId } from '@/stores/selection';
import type { Command, Operation, Outcome, Snapshot } from '@/types/adventure';
import { pollEvery, useSync } from '@/stores/sync';
import { applyChange, isOptimistic, withWaiting } from './changes';
import { defaultTrip } from './model';
import { useOpenedAt, waitingInterval } from './polling';
import { queueable } from './retry';
import { useTrips } from './useTrips';

export function useActive() {
  const { query, id } = useTrips();
  const selected = useTripId(id);
  const trip = query.data?.find(t => t.id === selected) ?? defaultTrip(query.data ?? []);
  return { trip, id, list: query };
}

export const send = (trip: string, command: Command) =>
  api<Outcome>('/trips/' + trip + '/actions', { method: 'POST', body: command });

export function useAdventure(explicit?: string) {
  const { id, trip: active, list } = useActive();
  const trip = explicit ? list.data?.find(t => t.id === explicit) : active;
  const client = useQueryClient();
  const opened = useOpenedAt(trip?.id);
  const key = id + '-' + trip?.id;
  const queryKey = ['adventure', trip?.id];
  const query = useQuery({
    queryKey, enabled: Boolean(trip && id && configured),
    initialData: () => trip ? read<Snapshot>(key) : undefined, initialDataUpdatedAt: 0,
    queryFn: async ({ signal }) => {
      const data = await api<Snapshot>('/trips/' + trip?.id + '/snapshot', { signal });
      useSync.setState({ synced: Date.now() });
      return remember(key, data);
    },
    // Realtime pushes changes when it can; polling is the fallback so a partner joining, arriving or
    // recording shows up without a reload. Someone asking to join is looked for more often, by a much smaller request
    // (joins.tsx). Visible tab only.
    refetchInterval: q => !q.state.data ? false : q.state.data.members.length < 2 ? Math.max(15000, waitingInterval(opened())) : pollEvery(15000),
    // Coming back to the app refetches once (Sync's AppState refresh joins this request, it does not restart it).
    refetchOnWindowFocus: true,
  });
  const queue = useQuery({ queryKey: ['queue', key], queryFn: () => pending(key),
    initialData: () => pending(key), enabled: !!trip });
  const mutation = useMutation({
    networkMode: 'always',
    onMutate: async (command: Command) => {
      if (!isOptimistic(command.operation)) return;
      // An answer already on its way was given before this change: it must not put the old state back.
      await client.cancelQueries({ queryKey });
      const before = client.getQueryData<Snapshot>(queryKey);
      if (before) client.setQueryData(queryKey, applyChange(before, command, id ?? ''));
      return { before };
    },
    onError: (_error, _command, context) => { if (context?.before) client.setQueryData(queryKey, context.before); },
    mutationFn: async (command: Command) => {
      if (!trip || !id) throw Error('No trip');
      const later = (status: number | undefined) => queueable(command.operation, command.payload.status, status);
      try {
        // What waits goes first: a completion sent past its own waiting record would be refused for lack of proof.
        if (pending(key).length && later(0)) throw new ApiError('waiting', 0);
        return await send(trip.id, command);
      } catch (error) {
        // Only changes safe to repeat are queued, and only when the server was unreachable or briefly down.
        if (!later(error instanceof ApiError ? error.status : undefined)) throw error;
        enqueue(key, command);
        useSync.setState(s => ({ waiting: s.waiting + 1 }));
        client.setQueryData(['queue', key], pending(key));
        return { queued: true, id: command.operation === 'quest_create' ? command.request_id : undefined } as Outcome;
      }
    },
    onSettled: result => {
      if (!result?.queued) return client.invalidateQueries({ queryKey });
    },
  });
  /** The server's trip plus what still waits on this phone. */
  const whole = useMemo(() => query.data && queue.data?.length ? withWaiting(query.data, queue.data, id ?? '') : query.data, [query.data, queue.data, id]);
  // Everyone reads the same saved places in their own language. Names we gave them ourselves (label) stay as they are.
  const names = usePlaceNames(whole?.places.map(p => p.osm_ref) ?? []);
  const data = useMemo(() => whole && names ? { ...whole, places: whole.places.map(p => {
    const name = nameFrom(names, p.osm_ref, p.name); return name === p.name ? p : { ...p, name }; }) } : whole, [whole, names]);
  async function act(operation: Operation, payload: Record<string, unknown> = {}) {
    if (payload.id != null && pending(key).some(c => c.request_id === payload.id)) {
      notify('아직 저장을 기다리는 중이에요', '자동으로 다시 보내고 있어요. 저장된 다음에 바꿀 수 있어요.');
      return null;
    }
    try {
      return await mutation.mutateAsync({ operation, payload, request_id: randomUUID() });
    } catch (error) {
      const conflict = error instanceof ApiError && error.status === 409;
      notify(conflict ? '다른 변경이 먼저 저장됐어요' : '저장하지 못했어요',
        conflict ? '최신 정보를 확인하고 다시 시도하세요.' : '쓴 내용은 그대로 있어요. 연결을 확인하고 다시 눌러 주세요.');
      return null;
    }
  }
  return { id, trip, query, data, act, busy: mutation.isPending, failedAt: mutation.isError ? mutation.submittedAt : 0, queue: queue.data, key };
}
export type Adventure = ReturnType<typeof useAdventure>;
export type Ready = Omit<Adventure, 'data' | 'trip'> & {
  data: Snapshot; trip: NonNullable<Adventure['trip']>;
};
