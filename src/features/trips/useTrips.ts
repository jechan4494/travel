import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useUser } from '@/features/auth/user';
import { api, configured } from '@/services/api';
import { read, remember } from '@/services/offline';
import { pollEvery } from '@/stores/sync';
import { useSelection } from '@/stores/selection';
import { validate, type Draft, type Trip } from './model';

export function useTrips() {
  const id = useUser();
  const client = useQueryClient();
  const select = useSelection(s => s.select);
  const queryKey = ['trips', id];
  const query = useQuery({
    queryKey,
    // A trip I was let into, a new name or other dates: pushed when possible, asked for otherwise.
    refetchInterval: () => pollEvery(60_000, 15_000),
    enabled: Boolean(id && configured),
    initialData: () => id ? read<Trip[]>('trips-' + id) : undefined,
    initialDataUpdatedAt: 0,
    queryFn: async ({ signal }) => {
      const trips = await api<Trip[]>('/trips', { signal });
      const ids = new Set(trips.map(t => t.id));
      for (const prior of read<Trip[]>('trips-' + id) ?? []) {
        if (ids.has(prior.id)) continue;
        remember(id + '-' + prior.id, undefined);
        remember('queue-' + id + '-' + prior.id, undefined);
        remember('stays-' + id + '-' + prior.id, undefined);
        client.removeQueries({ queryKey: ['adventure', prior.id] });
        client.removeQueries({ queryKey: ['saved', prior.id] });
      }
      return remember('trips-' + id, trips);
    },
  });
  const save = useMutation({
    mutationFn: async ({ draft, current }: { draft: Draft | null; current?: Trip }): Promise<Trip | null> => {
      if (draft && validate(draft, undefined, current?.start_date)) throw Error('invalid');
      if (!id) throw Error('authentication required');
      if (current) {
        await api(`/trips/${current.id}?revision=${current.revision}`, {
          method: draft ? 'PUT' : 'DELETE', body: draft ?? undefined,
        });
        return null;
      }
      if (!draft) return null;
      const created = await api<Trip>('/trips', { method: 'POST', body: draft });
      select(id, created.id);
      return created;
    },
    onSettled: () => client.invalidateQueries({ queryKey }),
  });
  return { id, query, save };
}
