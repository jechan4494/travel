// Background sharing rules. Pure, no imports beyond gps-policy, so Node tests load it.
import { MAX_SPEED, distance, type Sample } from './gps-policy';

/** Which trip the background task shares for, as whom, how, and until when (ms). */
export type BackgroundConfig = { trip: string; user: string; saver: boolean; until: number; hiddenUntil?: number };
export type BackgroundState = {
  supported: boolean; running: boolean; permission: 'granted' | 'undetermined' | 'denied'; config: BackgroundConfig | null;
};

/** Battery saver takes Wi-Fi/cell fixes (about 100 m); normal mode wants GPS quality. */
export const backgroundAccuracy = (saver: boolean) => (saver ? 250 : 80);

export function backgroundPlausible(previous: Sample | null, next: Sample, saver: boolean) {
  if (next.accuracy != null && next.accuracy > backgroundAccuracy(saver)) return false;
  if (!previous) return true;
  const seconds = Math.max(1, (next.at - previous.at) / 1000);
  const moved = Math.max(0, distance(previous, next) - (next.accuracy ?? 0) - (previous.accuracy ?? 0));
  return moved / seconds <= MAX_SPEED;
}

/**
 * Normal: after 15 m and 10 s. Saver: after 60 m and 60 s. Either way a fix older than 5 minutes since the last send
 * goes out (iOS still wakes the app now and then), so others see a recent "last seen" time.
 */
export function backgroundShouldSend(lastSent: Sample | null, next: Sample, saver: boolean) {
  if (!lastSent) return true;
  const since = next.at - lastSent.at;
  if (since < 0) return false;
  const moved = distance(lastSent, next);
  if (saver ? moved >= 60 && since >= 60_000 : moved >= 15 && since >= 10_000) return true;
  return since >= 5 * 60_000;
}

/** Background sharing ends with the trip: the day after its last day, at the end of that day (device time). */
export function backgroundUntil(endDate: string) {
  const [y, m, d] = endDate.split('-').map(Number);
  return new Date(y!, m! - 1, d! + 1, 23, 59, 59).getTime();
}
