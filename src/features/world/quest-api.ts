// Quest proposals, stays (묵을곳) and the day summary (202612260001), through FastAPI /v1 with the signed-in token.
import { useQuery, type QueryClient } from '@tanstack/react-query';
import { ApiError, api, configured } from '@/services/api';
import type { QuestType } from '@/types/adventure';
import type { Stay } from './stays';
import { useUser } from '@/features/auth/user';
import { read, remember } from '@/services/offline';
import { pollEvery } from '@/stores/sync';

export type Draft = { name: string; category: QuestType; proof?: 'auto' | 'gps' | 'photo' | 'record'; saved_id?: string | null;
  day?: string | null; description?: string };
export type Proposal = { id: string; from_user: string; to_user: string; draft: Draft; status: 'pending' | 'accepted' | 'declined' | 'cancelled';
  quest_id: string | null; created_at: string; answered_at: string | null };
export type DaySummary = { day: string; places: { id: string; name: string }[]; quests: string[]; xp: number; photos: string[];
  photo_count: number; spent_krw: number };

/** A server without 202612260001 answers 404 (no route) or 5xx about a missing function: the features stay hidden. */
const missing = (error: unknown) => error instanceof ApiError && (error.status === 404 || error.status === 405);
const retry = (count: number, error: unknown) => !(error instanceof ApiError && error.status > 0 && error.status < 500) && count < 2;

export function useProposals(trip: string | undefined) {
  return useQuery({
    queryKey: ['proposals', trip], enabled: !!trip && configured, retry,
    // Realtime (the notification inbox) refreshes this at once; polling is the fallback.
    refetchInterval: 20000,
    queryFn: async ({ signal }) => {
      try { return await api<Proposal[]>('/trips/' + trip + '/proposals', { signal }); }
      catch (error) { if (missing(error)) return [] as Proposal[]; throw error; }
    },
  });
}

export const propose = (trip: string, to: string, draft: Draft) =>
  api<{ id: string; replayed?: boolean }>('/trips/' + trip + '/proposals', { method: 'POST', body: { to, draft } });
export const answerProposal = (id: string, accept: boolean) =>
  api<{ status: string; quest_id: string | null }>('/proposals/' + id, { method: 'POST', body: { accept } });
export const cancelProposal = (id: string) => api('/proposals/' + id, { method: 'DELETE' });

export function useStays(trip: string | undefined) {
  const user = useUser(), key = 'stays-' + user + '-' + trip;
  return useQuery({
    queryKey: ['stays', trip], enabled: !!trip && configured, retry, staleTime: 15000,
    // Address and check-in time of where we sleep are needed most where there is no signal.
    initialData: () => trip ? read<Stay[]>(key) : undefined, initialDataUpdatedAt: 0,
    // Realtime refreshes this at once; polling is the fallback, as for the rest of the trip.
    refetchInterval: () => pollEvery(30000, 8000),
    queryFn: async ({ signal }) => {
      try { return remember(key, await api<Stay[]>('/trips/' + trip + '/stays', { signal })); }
      catch (error) { if (missing(error)) return [] as Stay[]; throw error; }
    },
  });
}

export type StayChanges = { saved_id: string; check_in?: string | null; check_out?: string | null; check_in_time?: string | null;
  check_out_time?: string | null; booking?: string | null; memo?: string | null; revision?: number };
export async function saveStay(client: QueryClient, trip: string, changes: StayChanges) {
  const body = Object.fromEntries(Object.entries(changes).filter(([, v]) => v !== null && v !== undefined && v !== ''));
  const result = await api<{ id: string; revision: number }>('/trips/' + trip + '/stays', { method: 'PUT', body });
  await Promise.all([client.invalidateQueries({ queryKey: ['stays', trip] }), client.invalidateQueries({ queryKey: ['adventure', trip] })]);
  return result;
}
export async function deleteStay(client: QueryClient, trip: string, id: string) {
  await api('/trips/' + trip + '/stays/' + id, { method: 'DELETE' });
  await client.invalidateQueries({ queryKey: ['stays', trip] });
}

export function useDaySummary(trip: string | undefined, day: string, enabled: boolean) {
  return useQuery({
    queryKey: ['day', trip, day], enabled: enabled && !!trip && configured, retry, staleTime: 10000,
    queryFn: ({ signal }) => api<DaySummary>('/trips/' + trip + '/days/' + day, { signal }),
  });
}

/** Words for a failed proposal or stay change. */
export function questProblem(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 409) return '이미 처리됐거나 여행이 끝났어요. 새로고침 후 다시 확인해 주세요.';
    if (error.status === 422) return '입력한 내용을 확인해 주세요. 날짜는 여행 기간 안이어야 해요.';
    if (error.status === 403) return '이 여행의 메이트만 할 수 있어요.';
    if (error.status === 404 || error.status === 405) return '서버 업데이트(202612260001) 후에 쓸 수 있어요.';
    if (error.status === 0) return '연결을 확인하고 다시 시도해 주세요.';
  }
  return '잠시 후 다시 시도해 주세요.';
}
