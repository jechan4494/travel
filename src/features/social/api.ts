// Accounts, friends, invitations and notifications (FastAPI /v1, backed by 202612240001). Every call uses the
// signed-in user's own token; the database decides what they may see.
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useUser } from '@/features/auth/user';
import type { Known, Look } from '@/features/character/look';
import { cloud } from '@/lib/cloud';
import { ApiError, api, configured } from '@/services/api';
import type { Relation } from '@/types/adventure';

export type Gender = 'male' | 'female' | 'none';
export type Style = 'couple' | 'friends' | 'family' | 'solo' | 'other';
export type NotificationKind = 'friend_request' | 'friend_accepted' | 'trip_invite' | 'trip_joined' | 'join_request'
  | 'place_added' | 'schedule_changed' | 'quest_created' | 'quest_completed' | 'trip_started' | 'trip_ended'
  | 'quest_proposed' | 'quest_answered' | 'place_asked' | 'place_answered' | 'place_comment';
export type Profile = {
  user_id: string; nickname: string | null; gender: Gender; travel_style: Style | null; photo_path: string | null;
  onboarded: boolean; look: Look | null; code: string | null; unread: number;
  settings: { muted: NotificationKind[]; push: boolean };
};
/** What anyone may see of another person. */
export type Card = { user_id: string; nickname: string; look: Look | null; code: string | null; photo?: string | null };
export type Friend = { card: Card; relation: Relation; since: string; trips_together: number;
  active_trip: { id: string; name: string } | null };
export type FriendRequest = { id: string; relation: Relation; created_at: string; card: Card };
export type Requests = { received: FriendRequest[]; sent: FriendRequest[]; blocked: Card[] };
export type Preview = { trip_id: string; name: string; country: string; city: string; start_date: string; end_date: string;
  relation: string | null; cover_path: string | null; status: string; owner: Card; members: Card[] };
export type Invitation = { id: string; created_at: string; inviter: Card; trip: Preview; status?: string };
export type Notice = { id: string; kind: NotificationKind; trip_id: string | null; ref_id: string | null;
  payload: { name?: string; status?: string; together?: boolean; part?: boolean; category?: string; accepted?: boolean; note?: string };
  read_at: string | null; created_at: string; actor: Card | null; trip_name: string | null };

export const relations: { id: Relation; label: string }[] = [
  { id: 'lover', label: '연인' }, { id: 'friend', label: '친구' }, { id: 'family', label: '가족' }, { id: 'other', label: '기타' },
];
export const styles: { id: Style; label: string; hint: string }[] = [
  { id: 'couple', label: '연인', hint: '둘만의 데이트 여행' }, { id: 'friends', label: '친구', hint: '친구들과 왁자지껄' },
  { id: 'family', label: '가족', hint: '온 가족이 함께' }, { id: 'solo', label: '혼자', hint: '나만의 자유 여행' },
  { id: 'other', label: '기타', hint: '동료, 모임 등' },
];
export const relationLabel = (r: Relation | null | undefined) => relations.find(x => x.id === r)?.label ?? '친구';

export const FRIEND_CODE = /^[A-Z]{2,6}-[2-9A-Z]{4}$/;
export const TRIP_CODE = /^[A-Z]{2,6}-[2-9A-Z]{6}$/;
/** A friend or trip code typed loosely ("chan 7k29", a pasted link). */
export function normalizeCode(text: string) {
  const raw = text.trim().toUpperCase();
  const fromLink = raw.match(/(?:CODE|FRIEND)=([A-Z0-9-]+)/)?.[1];
  const value = (fromLink ?? raw).replace(/\s+/g, '-').replace(/[^A-Z0-9-]/g, '');
  const parts = value.match(/^([A-Z]{2,6})-?([2-9A-Z]{4,6})$/);
  return parts ? parts[1] + '-' + parts[2] : value;
}

const live = (user: string) => !!user && configured;

export function useProfile() {
  const user = useUser();
  return useQuery({
    queryKey: ['profile', user], enabled: live(user), staleTime: 60_000,
    queryFn: ({ signal }) => api<Profile>('/me', { signal }),
    retry: (count, error) => !(error instanceof ApiError && error.status < 500 && error.status > 0) && count < 2,
  });
}

/** Which character parts this database can save; null until known. Newer parts stay hidden until their migration has run. */
export function useCharacterItems(): Known {
  const user = useUser();
  return useQuery({
    queryKey: ['character-items'], enabled: live(user) && !!cloud, staleTime: 60 * 60_000,
    queryFn: async () => {
      const { data, error } = await cloud!.from('character_items').select('slot,id');
      if (error) throw error;
      const known: Record<string, string[]> = {};
      for (const row of data as { slot: string; id: string }[]) (known[row.slot] ??= []).push(row.id);
      return known;
    },
  }).data ?? null;
}

/**
 * Whether this account still has to finish onboarding. A server without the multiplayer migration answers
 * an error; then nothing is forced (the old app keeps working).
 */
export function needsOnboarding(profile: ReturnType<typeof useProfile>) {
  return !!profile.data && !profile.data.onboarded;
}

export async function saveProfile(client: QueryClient, user: string, changes: Partial<{ nickname: string; gender: Gender;
  travel_style: Style; photo_path: string | null; look: Look; onboarded: boolean }>) {
  const profile = await api<Profile>('/me', { method: 'PUT', body: changes });
  client.setQueryData(['profile', user], profile);
  // My character and name appear on every trip.
  void client.invalidateQueries({ queryKey: ['adventure'] });
  return profile;
}

export function useFriends() {
  const user = useUser();
  return useQuery({ queryKey: ['friends', user], enabled: live(user), queryFn: ({ signal }) => api<Friend[]>('/friends', { signal }) });
}
export function useFriendRequests() {
  const user = useUser();
  return useQuery({ queryKey: ['friend-requests', user], enabled: live(user),
    queryFn: ({ signal }) => api<Requests>('/friends/requests', { signal }) });
}
export function useInvitations() {
  const user = useUser();
  return useQuery({ queryKey: ['invitations', user], enabled: live(user), refetchInterval: 30_000,
    queryFn: ({ signal }) => api<Invitation[]>('/invitations', { signal }) });
}
export function useNotifications() {
  const user = useUser();
  return useQuery({ queryKey: ['notifications', user], enabled: live(user),
    queryFn: ({ signal }) => api<Notice[]>('/notifications', { signal }) });
}

/** Refreshes everything social after a change (or a realtime notification). */
export function refreshSocial(client: QueryClient, user: string) {
  return Promise.all(['profile', 'friends', 'friend-requests', 'invitations', 'notifications'].map(k =>
    client.invalidateQueries({ queryKey: [k, user] })));
}

export function useSocial() {
  const user = useUser();
  const client = useQueryClient();
  const after = <T,>(promise: Promise<T>) => promise.finally(() => void refreshSocial(client, user));
  return {
    find: (code: string) => api<{ found: boolean; card?: Card; friend?: boolean; pending?: 'sent' | 'received' | null }>(
      '/friends/find', { method: 'POST', body: { code: normalizeCode(code) } }),
    ask: (userId: string, relation: Relation) => after(api<{ status: 'pending' | 'accepted' }>('/friends/requests',
      { method: 'POST', body: { user_id: userId, relation } })),
    answer: (request: string, accept: boolean, relation?: Relation) => after(api('/friends/requests/' + request,
      { method: 'POST', body: { accept, ...(relation ? { relation } : {}) } })),
    cancel: (request: string) => after(api('/friends/requests/' + request, { method: 'DELETE' })),
    label: (friend: string, relation: Relation) => after(api('/friends/' + friend, { method: 'PUT', body: { relation } })),
    unfriend: (friend: string) => after(api('/friends/' + friend, { method: 'DELETE' })),
    block: (person: string) => after(api('/blocks/' + person, { method: 'POST' })),
    unblock: (person: string) => after(api('/blocks/' + person, { method: 'DELETE' })),
    rotate: () => after(api<{ code: string }>('/me/code', { method: 'POST' })),
    invite: (trip: string, users: string[]) => after(api<{ invited: number }>('/trips/' + trip + '/invitations',
      { method: 'POST', body: { users } })),
    answerInvitation: async (invitation: string, accept: boolean) => {
      const result = await after(api<{ accepted: boolean; trip_id: string }>('/invitations/' + invitation,
        { method: 'POST', body: { accept } }));
      await client.invalidateQueries({ queryKey: ['trips', user] });
      return result;
    },
    read: (ids?: string[]) => after(api('/notifications/read', { method: 'POST', body: ids ? { ids } : {} })),
    remove: (id: string) => after(api('/notifications/' + id, { method: 'DELETE' })),
    prefs: (muted: NotificationKind[], push: boolean) => after(api('/notifications/settings', { method: 'PUT', body: { muted, push } })),
  };
}

// ---------------------------------------------------------------- trip codes, status, location consent
export type CodeStatus = { prefix: string; expires_at: string; uses: number; max_uses: number; approval: boolean } | null;
export const tripCodes = {
  make: (trip: string, hours: number, maxUses: number, approval: boolean) =>
    api<{ code: string; expires_at: string; max_uses: number; approval: boolean }>('/trips/' + trip + '/code',
      { method: 'POST', body: { hours, max_uses: maxUses, approval } }),
  status: (trip: string) => api<CodeStatus>('/trips/' + trip + '/code'),
  disable: (trip: string) => api('/trips/' + trip + '/code', { method: 'DELETE' }),
  preview: (code: string) => api<{ found: boolean; approval?: boolean; member?: boolean; trip?: Preview }>('/codes/preview',
    { method: 'POST', body: { code: normalizeCode(code) } }),
  join: (code: string) => api<{ joined: boolean; pending?: boolean; trip_id?: string; name?: string; reason?: string }>(
    '/codes/join', { method: 'POST', body: { code: normalizeCode(code) } }),
};
export const setTripStatus = (trip: string, status: 'PLANNING' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED') =>
  api<{ status: string; phase: string }>('/trips/' + trip + '/status', { method: 'PUT', body: { status } });
export const leaveTrip = (trip: string) => api('/trips/' + trip + '/membership', { method: 'DELETE' });
/** My recorded route on a trip ([lng, lat] oldest first); empty unless I turned route recording on. */
export const myRoute = (trip: string) => api<[number, number][]>('/trips/' + trip + '/route');
export const locationPrefs = (trip: string, changes: { consent?: boolean; hide_minutes?: number; background?: boolean;
  record_route?: boolean }) => api<{ consent: boolean; hidden_until: string | null; sharing: boolean; phase: string }>(
  '/trips/' + trip + '/location-settings', { method: 'PUT', body: changes });

/** Why a social request failed, in words. */
export function socialProblem(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 429) return '잠시 너무 많이 시도했어요. 몇 분 뒤 다시 해 주세요.';
    if (error.status === 409) return '이미 처리된 요청이에요. 화면을 새로고침해 주세요.';
    if (error.status === 404) return '찾을 수 없어요. 코드를 다시 확인해 주세요.';
    if (error.status === 403) return '권한이 없어요.';
    if (error.status === 422) return '입력한 내용을 다시 확인해 주세요.';
    return error.message;
  }
  return '연결을 확인하고 다시 시도해 주세요.';
}

/** Notification text, the same wording as the push messages (server/push.py). */
export function noticeText(n: Notice, known?: string) {
  const who = n.actor?.nickname ?? known ?? '여행 메이트';
  const name = n.payload.name ?? n.trip_name ?? '여행';
  switch (n.kind) {
    case 'friend_request': return `${who}님이 친구 요청을 보냈어요.`;
    case 'friend_accepted': return `${who}님이 친구 요청을 수락했어요.`;
    case 'trip_invite': return `${who}님이 ${name}에 초대했어요!`;
    case 'trip_joined': return `${who}님이 「${n.trip_name ?? '여행'}」에 참여했어요.`;
    case 'join_request': return `${who}님이 「${n.trip_name ?? '여행'}」 참여를 요청했어요.`;
    case 'place_added': return `여행 메이트가 새로운 장소를 발견했어요: ${n.payload.name ?? ''}`;
    case 'schedule_changed': return `${who}님이 「${n.trip_name ?? '여행'}」 일정을 바꿨어요.`;
    case 'quest_created': return `새 퀘스트: ${n.payload.name ?? ''}`;
    case 'quest_completed': return n.payload.part ? `${who}님이 「${n.payload.name ?? ''}」 퀘스트에서 자기 몫을 완료했어요.`
      : `여행 메이트가 「${n.payload.name ?? ''}」 퀘스트를 완료했어요!`;
    case 'quest_proposed': return `${who}님이 새로운 퀘스트를 제안했어요! ${n.payload.name ?? ''}`;
    case 'quest_answered': return n.payload.accepted ? `${who}님이 「${n.payload.name ?? ''}」 제안을 수락했어요. 같이 해요!`
      : `${who}님이 「${n.payload.name ?? ''}」 제안을 다음으로 미뤘어요.`;
    case 'place_asked': return `${who}님: 여기 어때? 「${n.payload.name ?? ''}」${n.payload.note ? ` ${n.payload.note}` : ''}`;
    case 'place_answered': return n.payload.accepted ? `${who}님: 「${n.payload.name ?? ''}」 좋아! 들를 곳에 추가했어요.` : `${who}님: 「${n.payload.name ?? ''}」 이번에는 글쎄요.`;
    case 'place_comment': return `${who}님 (「${n.payload.name ?? ''}」): ${n.payload.note ?? ''}`;
    case 'trip_started': return `「${n.trip_name ?? '여행'}」 여행이 시작됐어요!`;
    case 'trip_ended': return `「${n.trip_name ?? '여행'}」 여행이 끝났어요. 위치 공유도 멈췄어요.`;
  }
}
export const kindLabels: Record<NotificationKind, string> = {
  friend_request: '친구 요청', friend_accepted: '친구 수락', trip_invite: '여행 초대', trip_joined: '여행 참여',
  join_request: '참여 요청', place_added: '새 장소', schedule_changed: '일정 변경', quest_created: '새 퀘스트',
  quest_completed: '퀘스트 완료', trip_started: '여행 시작', trip_ended: '여행 종료',
  quest_proposed: '퀘스트 제안', quest_answered: '제안 답장',
  place_asked: '여기 어때?', place_answered: '여기 어때? 답장', place_comment: '장소 이야기',
};
