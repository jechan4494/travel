import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { randomUUID } from 'expo-crypto';
import { notify } from '@/lib/dialog';
import { ApiError, api, configured } from '@/services/api';
import { enqueue, pending, read, remember } from '@/services/offline';
import { useTripId } from '@/stores/selection';
import type { Command, Operation, Outcome, Snapshot } from '@/types/adventure';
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
      return remember(key, data);
    },
    // Realtime pushes changes when it can; polling is the fallback so a partner joining, arriving or
    // recording shows up without a reload. Faster for a while when alone (invite waiting). Visible tab only.
    refetchInterval: q => !q.state.data ? false : q.state.data.members.length < 2 ? waitingInterval(opened()) : 15000,
    // Coming back to the app refetches once (Sync's AppState refresh joins this request, it does not restart it).
    refetchOnWindowFocus: true,
  });
  const queue = useQuery({ queryKey: ['queue', key], queryFn: () => pending(key),
    initialData: () => pending(key), enabled: !!trip });
  const mutation = useMutation({
    networkMode: 'always',
    mutationFn: async (command: Command) => {
      if (!trip || !id) throw Error('No trip');
      try {
        return await send(trip.id, command);
      } catch (error) {
        // Only completions are queued, and only when the server was unreachable or briefly down.
        if (!queueable(command.operation, command.payload.status, error instanceof ApiError ? error.status : undefined)) throw error;
        enqueue(key, command);
        client.setQueryData(['queue', key], pending(key));
        return { queued: true } as Outcome;
      }
    },
    onSettled: result => {
      if (!result?.queued) return client.invalidateQueries({ queryKey });
    },
  });
  async function act(operation: Operation, payload: Record<string, unknown> = {}) {
    try {
      return await mutation.mutateAsync({ operation, payload, request_id: randomUUID() });
    } catch (error) {
      const conflict = error instanceof ApiError && error.status === 409;
      notify(conflict ? '다른 변경이 먼저 저장됐어요' : '저장하지 못했어요',
        conflict ? '최신 정보를 확인하고 다시 시도하세요.' : '쓴 내용은 그대로 있어요. 연결을 확인하고 다시 눌러 주세요.');
      return null;
    }
  }
  return { id, trip, query, data: query.data, act, busy: mutation.isPending, failedAt: mutation.isError ? mutation.submittedAt : 0, queue: queue.data, key };
}
export type Adventure = ReturnType<typeof useAdventure>;
export type Ready = Omit<Adventure, 'data' | 'trip'> & {
  data: Snapshot; trip: NonNullable<Adventure['trip']>;
};
