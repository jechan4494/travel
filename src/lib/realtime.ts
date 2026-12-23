import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

type Status = 'SUBSCRIBED' | 'TIMED_OUT' | 'CLOSED' | 'CHANNEL_ERROR';

/**
 * Keeps a Realtime channel alive across iOS backgrounding, roaming drops and token refreshes.
 * Returns a generation number to put in the subscribing effect's dependencies, and a status callback
 * for channel.subscribe(). A failed or closed channel is rebuilt after 2, 4, 8 … 30 s; coming back to
 * the foreground rebuilds it at once if it is not joined.
 */
export function useResubscribe() {
  const [generation, setGeneration] = useState(0);
  const joined = useRef(false);
  const attempts = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rebuild = useCallback((delay: number) => {
    if (timer.current) return;
    timer.current = setTimeout(() => { timer.current = null; setGeneration(g => g + 1); }, delay);
  }, []);
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active' && !joined.current) rebuild(0);
    });
    return () => { sub.remove(); if (timer.current) clearTimeout(timer.current); };
  }, [rebuild]);
  const onStatus = useCallback((status: Status) => {
    if (status === 'SUBSCRIBED') { joined.current = true; attempts.current = 0; return; }
    joined.current = false;
    if (status === 'CLOSED' && AppState.currentState !== 'active') return; // Rebuilt when the app returns.
    attempts.current += 1;
    rebuild(Math.min(30_000, 2000 * 2 ** (attempts.current - 1)));
  }, [rebuild]);
  return { generation, onStatus };
}
