// "여기 어때?" (202701050001): one member asks the others whether to stop at a saved place. The first yes makes it a stop.
import { useQuery } from '@tanstack/react-query';
import { ApiError, api, configured } from '@/services/api';

export type Ask = { id: string; saved_id: string; from_user: string; note: string; day: string | null; status: 'open' | 'added' | 'declined';
  created_at: string; closed_at: string | null; answers: { user_id: string; yes: boolean; created_at: string }[] };

/** null: this server cannot ask yet (no route, or no such function in the database). */
export function useAsks(trip: string | undefined) {
  return useQuery({
    queryKey: ['asks', trip], enabled: !!trip && configured,
    retry: (count, error) => !(error instanceof ApiError && error.status > 0 && error.status < 500) && count < 2,
    // Realtime refreshes this at once; polling is the fallback.
    refetchInterval: 20000,
    queryFn: async ({ signal }) => {
      try { return await api<Ask[]>('/trips/' + trip + '/asks', { signal }); }
      catch (error) { if (error instanceof ApiError && (error.status === 404 || error.status === 405)) return null; throw error; }
    },
  });
}

export const askPlace = (trip: string, saved_id: string, note: string, day: string | null) =>
  api<{ id: string; from_user: string; replayed?: boolean }>('/trips/' + trip + '/asks', { method: 'POST', body: { saved_id, note, ...(day ? { day } : {}) } });
export const answerAsk = (id: string, accept: boolean) =>
  api<{ status: Ask['status'] | 'cancelled'; replayed?: boolean }>('/asks/' + id, { method: 'POST', body: { accept } });
export const cancelAsk = (id: string) => api('/asks/' + id, { method: 'DELETE' });
