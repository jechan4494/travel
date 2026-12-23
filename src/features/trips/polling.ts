import { useRef } from 'react';

/** How long after opening a trip to check often for a partner joining (invite just sent); then slow down. */
export const FAST_FOR = 10 * 60_000;

/**
 * Poll interval while waiting for someone to join: every 4 s for the first ten minutes after the trip was
 * opened, then every 30 s, so a solo trip left open does not keep the server busy (and awake) forever.
 * Realtime still pushes a join at once; polling is only the fallback.
 */
export const waitingInterval = (since: number, now = Date.now()) => (now - since < FAST_FOR ? 4000 : 30000);

/** When this trip was first polled on this screen (resets when the trip changes). Call only from callbacks. */
export function useOpenedAt(trip: string | undefined) {
  const opened = useRef<{ trip: string | undefined; at: number } | null>(null);
  return () => {
    if (!opened.current || opened.current.trip !== trip) opened.current = { trip, at: Date.now() };
    return opened.current.at;
  };
}
