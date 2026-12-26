import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import * as Network from 'expo-network';
import { cloud } from '@/lib/cloud';
import { useResubscribe } from '@/lib/realtime';
import { ApiError } from '@/services/api';
import { discard, pending } from '@/services/offline';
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
    const refresh = () => {
      void client.invalidateQueries({ queryKey: ['trips', id] }, { cancelRefetch: false });
      if (target) {
        void client.invalidateQueries({ queryKey: ['adventure', target] }, { cancelRefetch: false });
        void client.invalidateQueries({ queryKey: ['saved', target] }, { cancelRefetch: false });
      }
    };
    async function flush() {
      if (stopped || !target || running || AppState.currentState !== 'active') return;
      running = true;
      try {
        for (const row of trips.current ?? []) {
          const key = id + '-' + row.id;
          for (const command of pending(key)) {
            if (stopped) return;
            try {
              await send(row.id, command);
              discard(key, command.request_id);
            } catch (error) {
              // A conflict means someone changed the quest first: drop it. Anything else: retry later.
              if (!(error instanceof ApiError) || error.status !== 409) break;
              discard(key, command.request_id);
              continue;
            }
            if (!stopped) {
              client.setQueryData(['queue', key], pending(key));
              void client.invalidateQueries({ queryKey: ['adventure', row.id] });
            }
          }
        }
      } finally { running = false; }
    }
    const channel = db.channel('trips-' + id + '-' + target)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'trips' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'trip_members' }, refresh);
    if (target) channel.on('postgres_changes', {
      event: 'INSERT', schema: 'public', table: 'trip_activity', filter: 'trip_id=eq.' + target,
    }, event => {
      void client.invalidateQueries({ queryKey: ['adventure', target] });
      if (event.new.action === 'place') void client.invalidateQueries({ queryKey: ['saved', target] });
      if (event.new.action === 'stay') void client.invalidateQueries({ queryKey: ['stays', target] });
    });
    channel.subscribe(status => { if (!stopped) onStatus(status); });
    if (generation) refresh();
    const net = Network.addNetworkStateListener(state => {
      if (state.isConnected && state.isInternetReachable !== false) { refresh(); void flush(); }
    });
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') { refresh(); void flush(); }
    });
    const timer = setInterval(() => void flush(), 60000);
    void flush();
    return () => {
      stopped = true;
      clearInterval(timer);
      sub.remove();
      net.remove();
      void db.removeChannel(channel);
    };
  }, [client, target, id, generation, onStatus]);
  return null;
}
