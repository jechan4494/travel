import { useCallback, useEffect, useRef, useState } from 'react';
import { cloud } from '@/lib/cloud';
import { useResubscribe } from '@/lib/realtime';
import { AppState } from 'react-native';
import { currentLocation, watchLocation, type Fix, type GeoProblem, type Watcher } from '@/services/geo';
import { CHECK_AFTER, distance, HEARTBEAT, MIN_MOVE, MOVE_GAP, plausible, shouldSend, STALE_AFTER, type Sample } from './gps-policy';
import type { LngLat } from './motion';
import type { Stage } from './stage';

export type GpsState = 'off' | 'asking' | 'on' | GeoProblem;

/**
 * Real-time GPS for my own character, separate from staged destination travel.
 * start() must run inside the button tap so iOS Safari shows its permission prompt.
 */
export function useGps(onFix: (fix: Fix, first: boolean) => void) {
  const [state, setState] = useState<GpsState>('off');
  const [fix, setFix] = useState<Fix | null>(null);
  const watcher = useRef<Watcher | null>(null);
  const handler = useRef(onFix);
  const fixedAt = useRef(0);
  const gotRef = useRef<((fix: Fix) => void) | null>(null);
  useEffect(() => { handler.current = onFix; });
  const stop = useCallback(() => {
    watcher.current?.stop();
    watcher.current = null;
    setState('off');
    setFix(null);
  }, []);
  /** quiet: carry on by itself (after a restart), without moving the map or saying hello. */
  const start = useCallback((quiet = false) => {
    watcher.current?.stop();
    setState('asking');
    let first = !quiet;
    fixedAt.current = Date.now();
    const got = (next: Fix) => {
      fixedAt.current = Date.now();
      setFix(next);
      setState('on');
      handler.current(next, first);
      first = false;
    };
    gotRef.current = got;
    watcher.current = watchLocation(got, problem => {
      // Timeouts are transient: keep watching and say the signal is weak.
      if (problem === 'weak') { setState(s => (s === 'on' ? s : 'weak')); return; }
      watcher.current?.stop();
      watcher.current = null;
      setState(problem);
    });
  }, []);
  useEffect(() => () => watcher.current?.stop(), []);
  // A phone that lies still reports nothing, and a browser back from the background sometimes never again. So a position
  // that is getting old is read afresh: if that works I really am still here; if not, I honestly go stale for the others.
  useEffect(() => {
    const check = () => {
      if (!watcher.current || AppState.currentState !== 'active' || Date.now() - fixedAt.current < CHECK_AFTER) return;
      const mine = watcher.current;
      fixedAt.current = Date.now();
      currentLocation().then(next => { if (watcher.current === mine) gotRef.current?.(next); }).catch(() => undefined);
    };
    const timer = setInterval(check, 10000);
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active' && watcher.current) { fixedAt.current = 0; check(); }
    });
    return () => { clearInterval(timer); sub.remove(); };
  }, []);
  return { state, fix, start, stop, on: state !== 'off' };
}

/** Short Korean status line for the map, with the fix for common iPhone settings problems. */
export function gpsMessage(state: GpsState, fix: Fix | null) {
  switch (state) {
    case 'asking': return '현재 위치를 찾는 중…';
    case 'on': return fix?.accuracy != null && fix.accuracy > 100
      ? `위치 오차가 커요 (±${Math.round(fix.accuracy)}m). 밖으로 나가면 더 정확해져요.`
      : `실시간 위치 ±${Math.round(fix?.accuracy ?? 0)}m`;
    case 'weak': return 'GPS 신호를 기다리는 중… (실내라면 창가나 밖으로 나가 보세요)';
    case 'denied': return '위치 권한이 꺼져 있어요. 설정 › 개인정보 보호 및 보안 › 위치 서비스 › Safari 웹 사이트를 "앱을 사용하는 동안"으로, 주소창 "가가" › 웹 사이트 설정 › 위치를 "허용"으로 바꿔 주세요.';
    case 'insecure': return '위치는 HTTPS 주소에서만 쓸 수 있어요. 방문은 수동으로 기록할 수 있어요.';
    case 'unavailable': return '위치를 확인할 수 없어요. 위치 서비스가 켜져 있는지 확인해 주세요.';
    case 'unsupported': return '이 브라우저는 위치 기능을 지원하지 않아요.';
    default: return '';
  }
}

type Payload = { lng: number; lat: number; acc: number | null; at: number };
const valid = (p: unknown): p is Payload => {
  const v = p as Payload;
  return !!v && Number.isFinite(v.lng) && Number.isFinite(v.lat) && Math.abs(v.lat) <= 90 && Math.abs(v.lng) <= 180;
};

/**
 * Members share live positions over a private Realtime broadcast topic. Positions
 * are never written to the database; each person sends only while they opt in,
 * and the topic is restricted to trip members by the realtime.messages policies.
 */
export function useLiveShare(trip: string | undefined, me: string, sharing: boolean, stage: Stage,
  /** The partner asked to see each other's location (they are apart). */
  onAsk?: (user: string) => void,
  /** Current members; broadcasts from anyone else are ignored. */
  members?: string[]) {
  const allowed = useRef<Set<string> | null>(null);
  useEffect(() => { allowed.current = members ? new Set(members) : null; }, [members]);
  const askRef = useRef(onAsk);
  useEffect(() => { askRef.current = onAsk; });
  const channelRef = useRef<ReturnType<NonNullable<typeof cloud>['channel']> | null>(null);
  const lastSent = useRef<Sample | null>(null);
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (pending.current) clearTimeout(pending.current); }, []);
  const trusted = useRef<Sample | null>(null);
  const [partners, setPartners] = useState<string[]>([]);
  /** When I last heard from each partner. Outlives a rebuilt channel; starts empty on another trip. */
  const heard = useRef<{ trip?: string; at: Map<string, number>; stopped: Map<string, number> }>({ at: new Map(), stopped: new Map() });
  const { generation, onStatus } = useResubscribe();
  const sharingRef = useRef(sharing);
  useEffect(() => { sharingRef.current = sharing; }, [sharing]);
  /**
   * Sends my last good position again. Browsers report nothing while the phone lies still, so without this a
   * mate who opens the map later (or reconnects) saw nothing until I walked 8 m, and I went stale after 2 min.
   */
  const resend = useCallback(() => {
    const channel = channelRef.current, sample = trusted.current;
    if (!sharingRef.current || !channel || channel.state !== 'joined' || !sample) return;
    // No reading for a while (signal lost, permission taken away): do not vouch for an old position.
    if (Date.now() - sample.at > STALE_AFTER) return;
    lastSent.current = { ...sample, at: Date.now() };
    void channel.send({ type: 'broadcast', event: 'pos',
      payload: { user: me, pos: { lng: sample.lng, lat: sample.lat, acc: sample.accuracy, at: Date.now() } } }).catch(() => {});
  }, [me]);
  useEffect(() => {
    if (!cloud || !trip || !me) return;
    const db = cloud;
    let closed = false;
    if (heard.current.trip !== trip) heard.current = { trip, at: new Map(), stopped: new Map() };
    const seen = heard.current.at;
    setPartners([...seen.keys()]);
    const channel = db.channel('trip:' + trip, { config: { private: true, broadcast: { self: false } } });
    channel.on('broadcast', { event: 'pos' }, ({ payload }) => {
      const user = (payload as { user?: unknown }).user;
      if (typeof user !== 'string' || user === me || !valid((payload as { pos?: unknown }).pos)) return;
      const pos = (payload as { pos: Payload }).pos;
      // Only people on this trip's member list move on my map (the topic is members-only too).
      if (allowed.current && !allowed.current.has(user)) return;
      seen.set(user, Date.now());
      heard.current.stopped.delete(user);
      setPartners([...seen.keys()]);
      stage.gps(user, [pos.lng, pos.lat]);
    }).on('broadcast', { event: 'ask' }, ({ payload }) => {
      const user = (payload as { user?: unknown }).user;
      if (typeof user === 'string' && user !== me) askRef.current?.(user);
    }).on('broadcast', { event: 'hello' }, ({ payload }) => {
      // Someone just joined the topic: tell them where I am now instead of at my next move.
      const user = (payload as { user?: unknown }).user;
      if (typeof user === 'string' && user !== me && (!allowed.current || allowed.current.has(user))) resend();
    }).on('broadcast', { event: 'stop' }, ({ payload }) => {
      const user = (payload as { user?: unknown }).user;
      if (typeof user !== 'string' || user === me) return;
      seen.delete(user);
      heard.current.stopped.set(user, Date.now());
      setPartners([...seen.keys()]);
      // No longer live: they stay, faded, where they were last seen.
      stage.release(user);
      stage.lost(user);
    });
    void db.realtime.setAuth().then(() => {
      if (!closed) channel.subscribe(status => {
        if (closed) return;
        onStatus(status);
        if (status !== 'SUBSCRIBED') return;
        resend();
        void channel.send({ type: 'broadcast', event: 'hello', payload: { user: me } }).catch(() => {});
      });
    });
    channelRef.current = channel;
    // A partner who stops sending (app closed, signal lost) stops being "live" after two minutes.
    const sweep = setInterval(() => {
      for (const [user, at] of seen) if (Date.now() - at > STALE_AFTER) { seen.delete(user); stage.lost(user); }
      setPartners([...seen.keys()]);
    }, 30000);
    // My heartbeat while sharing, also when the phone is still and the browser sends no new fixes.
    const beat = setInterval(() => {
      if (lastSent.current && Date.now() - lastSent.current.at < HEARTBEAT) return;
      resend();
    }, 10000);
    return () => {
      closed = true;
      clearInterval(sweep);
      clearInterval(beat);
      channelRef.current = null;
      // Leaving this trip's map (switching trips, signing out) while sharing: tell the others at once, so my
      // character does not stand there "live" and frozen until it goes stale.
      // Sent before the leave on the same socket, so it goes out first; removal is not delayed (a quick
      // resubscribe on the same topic must not get this channel back).
      if (sharingRef.current && channel.state === 'joined')
        void channel.send({ type: 'broadcast', event: 'stop', payload: { user: me } }).catch(() => {});
      void db.removeChannel(channel);
    };
  }, [trip, me, stage, generation, onStatus, resend]);

  useEffect(() => {
    if (!sharing && channelRef.current) void channelRef.current.send({ type: 'broadcast', event: 'stop', payload: { user: me } });
    if (!sharing) lastSent.current = null;
    // Turning sharing on shows me at once where I already am, not at the next fix.
    else resend();
  }, [sharing, me, resend]);
  /** GPS went off: stop the heartbeat, so a mate does not keep seeing an old position as live. */
  const pause = useCallback(() => {
    if (lastSent.current && channelRef.current?.state === 'joined')
      void channelRef.current.send({ type: 'broadcast', event: 'stop', payload: { user: me } }).catch(() => {});
    trusted.current = null;
    lastSent.current = null;
  }, [me]);

  /** Sends my position when it is believable and worth sending (moving: ~5 s / 8 m; still: every 30 s). */
  function publish(point: LngLat, accuracy: number | null) {
    const channel = channelRef.current;
    const sample: Sample = { lng: point[0], lat: point[1], accuracy, at: Date.now() };
    if (!plausible(trusted.current, sample)) return;
    trusted.current = sample;
    if (!sharing || !channel) return;
    if (!shouldSend(lastSent.current, sample)) {
      // A real move that came too soon after the last send: send the newest position once the 5 s gap is up,
      // since a phone that then stands still gives no further fix to carry it.
      if (lastSent.current && distance(lastSent.current, sample) >= MIN_MOVE && !pending.current)
        pending.current = setTimeout(() => { pending.current = null; resend(); },
          Math.max(0, MOVE_GAP - (Date.now() - lastSent.current.at)));
      return;
    }
    if (pending.current) { clearTimeout(pending.current); pending.current = null; }
    lastSent.current = sample;
    void channel.send({ type: 'broadcast', event: 'pos',
      payload: { user: me, pos: { lng: point[0], lat: point[1], acc: accuracy, at: sample.at } } })
      // Not delivered: the next fix or heartbeat tries again instead of waiting as if it had been.
      .then(result => { if (result !== 'ok') lastSent.current = null; }, () => { lastSent.current = null; });
  }
  /** Ask the partner to share their location too (sent whether or not I am sharing). */
  function ask() {
    void channelRef.current?.send({ type: 'broadcast', event: 'ask', payload: { user: me } });
  }
  /** When this partner's live position last arrived, or null. */
  const heardAt = useCallback((user: string) => heard.current.at.get(user) ?? null, []);
  /** They said they stopped sending: a position stored before that is where they were, however recent. */
  const stoppedSince = useCallback((user: string, at: string) => (heard.current.stopped.get(user) ?? 0) + 1000 > Date.parse(at), []);
  return { publish, partners, ask, pause, heardAt, stoppedSince };
}
