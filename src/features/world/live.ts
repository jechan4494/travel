import * as Location from 'expo-location';
import { useEffect, useRef, useState } from 'react';
import { cloud } from '@/lib/cloud';
import type { LngLat } from './motion';
import type { Stage } from './stage';

export type GpsState = 'off' | 'asking' | 'on' | 'denied' | 'error';

/** Real-time GPS for my own character. Separate from staged destination travel. */
export function useGps(enabled: boolean, onFix: (point: LngLat, accuracy: number | null) => void) {
  const [state, setState] = useState<GpsState>('off');
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const fix = useRef(onFix);
  useEffect(() => { fix.current = onFix; });
  useEffect(() => {
    if (!enabled) return;
    let stopped = false;
    let sub: Location.LocationSubscription | null = null;
    (async () => {
      try {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (stopped) return;
        if (!permission.granted) { setState('denied'); return; }
        sub = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.Balanced, distanceInterval: 4, timeInterval: 3000 },
          ({ coords }) => {
            setState('on');
            setAccuracy(coords.accuracy ?? null);
            fix.current([coords.longitude, coords.latitude], coords.accuracy ?? null);
          });
        if (stopped) sub.remove();
      } catch {
        // Browsers block geolocation on plain-HTTP LAN addresses; manual check-in still works.
        if (!stopped) setState('error');
      }
    })();
    return () => { stopped = true; sub?.remove(); setState('off'); };
  }, [enabled]);
  return { state: enabled ? (state === 'off' ? 'asking' as const : state) : 'off' as const, accuracy };
}

type Payload = { lng: number; lat: number; acc: number | null; at: number };
const valid = (p: unknown): p is Payload => {
  const v = p as Payload;
  return !!v && typeof v.lng === 'number' && typeof v.lat === 'number' && Math.abs(v.lat) <= 90 && Math.abs(v.lng) <= 180;
};

/**
 * Members share live positions over a private Realtime broadcast topic. Positions
 * are never written to the database; each person sends only while they opt in,
 * and the topic is restricted to trip members by the realtime.messages policies.
 */
export function useLiveShare(trip: string | undefined, me: string, sharing: boolean, stage: Stage) {
  const channelRef = useRef<ReturnType<NonNullable<typeof cloud>['channel']> | null>(null);
  const lastSent = useRef(0);
  const [partners, setPartners] = useState<string[]>([]);
  useEffect(() => {
    if (!cloud || !trip || !me) return;
    const db = cloud;
    let closed = false;
    const seen = new Map<string, number>();
    const channel = db.channel('trip:' + trip, { config: { private: true, broadcast: { self: false } } });
    channel.on('broadcast', { event: 'pos' }, ({ payload }) => {
      const user = (payload as { user?: unknown }).user;
      if (typeof user !== 'string' || user === me || !valid((payload as { pos?: unknown }).pos)) return;
      const pos = (payload as { pos: Payload }).pos;
      seen.set(user, Date.now());
      setPartners([...seen.keys()]);
      stage.gps(user, [pos.lng, pos.lat]);
    }).on('broadcast', { event: 'stop' }, ({ payload }) => {
      const user = (payload as { user?: unknown }).user;
      if (typeof user !== 'string' || user === me) return;
      seen.delete(user);
      setPartners([...seen.keys()]);
      stage.release(user);
    });
    void db.realtime.setAuth().then(() => { if (!closed) channel.subscribe(); });
    channelRef.current = channel;
    // A partner who stops sending (app closed, signal lost) stops being "live" after two minutes.
    const sweep = setInterval(() => {
      for (const [user, at] of seen) if (Date.now() - at > 120000) { seen.delete(user); stage.release(user); }
      setPartners([...seen.keys()]);
    }, 30000);
    return () => {
      closed = true;
      clearInterval(sweep);
      channelRef.current = null;
      void db.removeChannel(channel);
    };
  }, [trip, me, stage]);

  useEffect(() => {
    if (!sharing && channelRef.current) void channelRef.current.send({ type: 'broadcast', event: 'stop', payload: { user: me } });
  }, [sharing, me]);

  function publish(point: LngLat, accuracy: number | null) {
    const channel = channelRef.current;
    if (!sharing || !channel || Date.now() - lastSent.current < 4000) return;
    lastSent.current = Date.now();
    void channel.send({ type: 'broadcast', event: 'pos',
      payload: { user: me, pos: { lng: point[0], lat: point[1], acc: accuracy, at: Date.now() } } });
  }
  return { publish, partners };
}
