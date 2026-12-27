import { useQuery } from '@tanstack/react-query';
import { api, configured } from '@/services/api';

/** A partner's last shared location (kept on the server only while they share; 202612230001). */
export type Spot = { user_id: string; lat: number; lng: number; accuracy: number | null; at: string };

/** Fresh enough to treat as where they are now: the partner's app sends one at least every minute. */
export const isFresh = (spot: Pick<Spot, 'at'>, now = Date.now()) => now - Date.parse(spot.at) < 3 * 60_000;

/** "방금", "12분 전", "3시간 전", "2일 전". */
export function ago(at: string, now = Date.now()) {
  const minutes = Math.max(0, Math.round((now - Date.parse(at)) / 60_000));
  if (minutes < 1) return '방금';
  if (minutes < 60) return `${minutes}분 전`;
  const hours = Math.round(minutes / 60);
  return hours < 48 ? `${hours}시간 전` : `${Math.round(hours / 24)}일 전`;
}

/** The other members' last locations; checked every 15 s, or once a minute while everyone's live position arrives anyway. */
export function useMemberLocations(trip: string | undefined, enabled: boolean, allLive = false) {
  return useQuery({
    queryKey: ['locations', trip], enabled: !!trip && enabled && configured,
    queryFn: ({ signal }) => api<Spot[]>('/trips/' + trip + '/locations', { signal }),
    refetchInterval: allLive ? 60_000 : 15_000,
  });
}

export const storeLocation = (trip: string, lat: number, lng: number, accuracy: number | null) =>
  api('/trips/' + trip + '/location', { method: 'PUT', body: { lat, lng, ...(accuracy != null ? { accuracy } : {}) } });

export const clearLocation = (trip: string) => api('/trips/' + trip + '/location', { method: 'DELETE' });
