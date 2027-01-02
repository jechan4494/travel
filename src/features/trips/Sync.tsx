import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import * as Network from 'expo-network';
import { cloud } from '@/lib/cloud';
import { useResubscribe } from '@/lib/realtime';
import { ApiError } from '@/services/api';
import { notify } from '@/lib/dialog';
import { discard, pending } from '@/services/offline';
import { channelStatus, useSync } from '@/stores/sync';
import type { Snapshot } from '@/types/adventure';
import { applyChange, drain, refusal } from './changes';
import { send, useActive } from './useAdventure';

export function Sync() {
  const { trip, id, list } = useActive();
  // Read through a ref: the trips list changes whenever a partner joins or a trip is renamed, and rebuilding the
  // channel then (same topic) would hand back the one still leaving and silently lose its subscriptions.
  const trips = useRef(list.data);
  useEffect(() => { trips.current = list.data; }, [list.data]);
  const client = useQueryClient();
  const target = trip?.id;
  const { generation, onStatus } = useResubscribe();
  useEffect(() => {
    if (!cloud || !id) return;
    const db = cloud;
    let stopped = false;
    let running = false;
    // Everything the people on this trip share. A request already under way may have been answered before the change it
    // is asked about, so it is started again rather than joined.
    const refresh = () => {
      void client.invalidateQueries({ queryKey: ['trips', id] });
      if (target) {
        void client.invalidateQueries({ queryKey: ['adventure', target] });
        for (const shared of ['saved', 'stays', 'proposals', 'asks', 'locations', 'day']) void client.invalidateQueries({ queryKey: [shared, target] });
      }
    };
    async function flush() {
      if (stopped || !target || running || AppState.currentState !== 'active') return;
      running = true;
      try {
        for (const row of trips.current ?? []) {
          const key = id + '-' + row.id;
          await drain(pending(key), command => send(row.id, command), error => error instanceof ApiError ? error.status : undefined, (command, refused) => {
            discard(key, command.request_id);
            // Shown as saved until the fresh trip arrives, so it does not flicker back in between.
            if (refused === null) client.setQueryData<Snapshot>(['adventure', row.id], data => data && applyChange(data, command, id!));
            else { const said = refusal(command, refused); notify(said.title, said.body); }
            client.setQueryData(['queue', key], pending(key));
            void client.invalidateQueries({ queryKey: ['adventure', row.id] });
          }, () => stopped);
        }
      } finally { running = false; }
    }
    const channel = db.channel('trips-' + id + '-' + target)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'trips' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'trip_members' }, refresh);
    if (target) channel.on('postgres_changes', {
      event: 'INSERT', schema: 'public', table: 'trip_activity', filter: 'trip_id=eq.' + target,
    }, event => {
      useSync.setState({ pushed: { trip: target, at: Date.now() } });
      void client.invalidateQueries({ queryKey: ['adventure', target] });
      if (event.new.action === 'place') void client.invalidateQueries({ queryKey: ['saved', target] });
      void client.invalidateQueries({ queryKey: ['day', target] });
      if (event.new.action === 'place_ask') void client.invalidateQueries({ queryKey: ['asks', target] });
      if (event.new.action === 'stay') void client.invalidateQueries({ queryKey: ['stays', target] });
    });
    // Changes start arriving only once the server says so; what was saved between loading the trip and that moment
    // (or while the connection was down) is fetched then.
    channel.on('system', {}, () => { if (!stopped) refresh(); });
    // Signed in first: a channel joined without my login gets no rows, because the tables are for members only.
    void db.realtime.setAuth().catch(() => undefined).then(() => {
      if (!stopped) channel.subscribe(status => {
        if (stopped) return;
        channelStatus('trip', status);
        onStatus(status);
        if (status === 'SUBSCRIBED') refresh();
      });
    });
    const net = Network.addNetworkStateListener(state => {
      if (state.isConnected && state.isInternetReachable !== false) { refresh(); void flush(); }
    });
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') { refresh(); void flush(); }
    });
    const timer = setInterval(() => void flush(), 60000);
    let soon: ReturnType<typeof setTimeout> | undefined;
    const line = useSync.subscribe((now, before) => {
      if (now.waiting !== before.waiting) { clearTimeout(soon); soon = setTimeout(() => void flush(), 3000); }
    });
    void flush();
    return () => {
      stopped = true;
      clearInterval(timer);
      clearTimeout(soon);
      line();
      sub.remove();
      net.remove();
      void db.removeChannel(channel);
    };
  }, [client, target, id, generation, onStatus]);
  return null;
}
