import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { wakeServer } from '@/services/api';
import { useConnection } from '@/stores/connection';

/** How often to knock again while the server does not answer. */
export const WAKE_RETRY = 20000;

/**
 * Wakes the API server when the app opens or comes back to the front, keeps knocking while it is down,
 * and refreshes every screen once it answers again, so nobody has to wake it by hand first.
 */
export function ServerWaker() {
  const client = useQueryClient();
  const server = useConnection(s => s.server);

  useEffect(() => {
    void wakeServer();
    const sub = AppState.addEventListener('change', state => { if (state === 'active') void wakeServer(); });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (server !== 'down') return;
    let alive = true;
    const timer = setInterval(() => {
      if (AppState.currentState !== 'active') return;
      void wakeServer().then(up => { if (up && alive) void client.invalidateQueries(); });
    }, WAKE_RETRY);
    return () => { alive = false; clearInterval(timer); };
  }, [server, client]);

  return null;
}
