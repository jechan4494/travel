import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useUser } from '@/features/auth/user';
import { notify } from '@/lib/dialog';
import { ApiError, api, configured } from '@/services/api';
import { useSelection } from '@/stores/selection';
import type { Trip } from './model';
import { useOpenedAt, waitingInterval } from './polling';

/** A trip I asked to join and the owner has not answered yet. */
export type MyRequest = { trip_id: string; name: string; created_at: string };
/** Someone asking to join my trip (owner only). */
export type JoinRequest = { user_id: string; email: string | null; name: string | null; created_at: string };
/** What opening an invite returns: a pending request (or, from a server before 202612220001, the trip id). */
type Redeemed = { trip_id: string; name: string; pending: true } | string;

/** The invite code inside a pasted link, or the code itself. */
export function codeFrom(text: string) {
  const match = text.trim().toLowerCase().match(/(?:code=)?([a-f0-9]{20})(?![a-f0-9])/);
  return match?.[1] ?? null;
}

/**
 * Ask to join the trip behind an invite code. The owner approves it; until then the trip stays closed.
 * Returns the trip id when joined at once (older server), 'pending' when waiting for approval.
 */
export async function requestJoin(code: string, user: string, client: ReturnType<typeof useQueryClient>,
  select: (user: string, trip: string) => void) {
  const result = await api<Redeemed>('/join', { method: 'POST', body: { code } });
  if (typeof result === 'string') {
    select(user, result);
    await client.invalidateQueries({ queryKey: ['trips', user] });
    notify('여행에 참여했어요', '이제 같은 지도와 퀘스트를 함께 써요.');
    return result;
  }
  await client.invalidateQueries({ queryKey: ['join-requests', user] });
  notify('참여 요청을 보냈어요', `「${result.name}」 여행을 만든 사람이 승인하면 바로 열려요. 이 화면을 열어 두면 승인되는 순간 알려 드려요.`);
  return 'pending' as const;
}

/** Why an invite could not be used, in words. */
export function inviteProblem(error: unknown) {
  if (error instanceof ApiError && error.status === 409) return ['이미 이 여행에 참여 중이에요',
    '이 계정은 이미 이 여행의 멤버예요. 초대한 본인이 열어 본 거라면 괜찮아요. 링크는 그대로 살아 있으니 함께 갈 사람에게 보내 주세요.'];
  if (error instanceof ApiError && error.status === 429) return ['참여 요청이 너무 많아요',
    '이 여행에 대기 중인 요청이 많아요. 초대한 사람에게 요청을 정리하고 새 링크를 보내 달라고 해 주세요.'];
  return ['초대 링크를 쓸 수 없어요',
    '링크가 만료됐거나(24시간), 이미 사용됐거나, 초대한 사람이 새 링크를 만들어 이전 링크가 사라졌을 수 있어요. 새 초대 링크를 받아 주세요.'];
}

/** My pending requests; checked often while there are any, so approval shows up at once. */
export function useMyRequests() {
  const user = useUser();
  return useQuery({
    queryKey: ['join-requests', user], enabled: !!user && configured,
    queryFn: ({ signal }) => api<MyRequest[]>('/join', { signal }),
    refetchInterval: q => (q.state.data?.length ? 5000 : false),
  });
}

/** Mounted for signed-in users: when a pending request is answered, open the trip or say it was declined. */
export function JoinWatcher() {
  const user = useUser();
  const client = useQueryClient();
  const select = useSelection(s => s.select);
  const requests = useMyRequests();
  const before = useRef<MyRequest[] | null>(null);
  useEffect(() => {
    const now = requests.data;
    if (!now || !user) return;
    const gone = (before.current ?? []).filter(r => !now.some(n => n.trip_id === r.trip_id));
    before.current = now;
    if (!gone.length) return;
    void (async () => {
      await client.invalidateQueries({ queryKey: ['trips', user] });
      const trips = client.getQueryData<Trip[]>(['trips', user]) ?? [];
      for (const r of gone) {
        if (trips.some(t => t.id === r.trip_id)) {
          select(user, r.trip_id);
          notify('참여가 승인됐어요!', `「${r.name}」 여행에 들어왔어요. 이제 같은 지도와 퀘스트를 함께 써요.`);
        } else notify('참여 요청이 거절됐어요', `「${r.name}」 여행에 들어가지 못했어요. 초대한 사람에게 확인해 주세요.`);
      }
    })();
  }, [requests.data, user, client, select]);
  return null;
}

/** Owner only: who is waiting to join this trip. Checked often while I have no partner yet. */
export function useJoinRequests(trip: string | undefined, owner: boolean, alone: boolean) {
  const opened = useOpenedAt(trip);
  return useQuery({
    queryKey: ['requests', trip], enabled: !!trip && owner && configured,
    queryFn: ({ signal }) => api<JoinRequest[]>('/trips/' + trip + '/requests', { signal }),
    refetchInterval: () => (alone ? waitingInterval(opened()) : 30000),
  });
}

/** Approve or decline; refreshes the requests, the trip and the members. */
export async function answerJoin(client: ReturnType<typeof useQueryClient>, user: string, trip: string, requester: string,
  accept: boolean) {
  await api('/trips/' + trip + '/requests/' + requester, { method: 'POST', body: { accept } });
  await Promise.all([
    client.invalidateQueries({ queryKey: ['requests', trip] }),
    client.invalidateQueries({ queryKey: ['adventure', trip] }),
    client.invalidateQueries({ queryKey: ['trips', user] }),
  ]);
}
