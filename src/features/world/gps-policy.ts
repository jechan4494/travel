// When to send my position to the trip, and which fixes to trust. Pure functions, no imports, so Node tests
// load it. Goals: smooth movement for others (every ~5 s while walking), little traffic and battery while
// standing still (every ~30 s), no jumps from bad fixes.

export type Sample = { lat: number; lng: number; accuracy: number | null; at: number };

const R = 6371000;
export function distance(a: Sample, b: Sample) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Worse than this is ignored for sharing (indoor cell-tower fixes). */
export const MAX_ACCURACY = 80;
/** Faster than a high-speed train between two fixes is a jump, not travel. */
export const MAX_SPEED = 90;

/** Whether a fix is believable after the last trusted one. */
export function plausible(previous: Sample | null, next: Sample) {
  if (next.accuracy != null && next.accuracy > MAX_ACCURACY) return false;
  if (!previous) return true;
  const seconds = Math.max(1, (next.at - previous.at) / 1000);
  // Allow the accuracy circles to explain part of the movement.
  const moved = Math.max(0, distance(previous, next) - (next.accuracy ?? 0) - (previous.accuracy ?? 0));
  return moved / seconds <= MAX_SPEED;
}

/** How long to wait for a second reading before believing a jump. */
export const DOUBT = 4000;
/** After a jump (`from` → `jump`), a reading that fits where we were better than where it jumped to: the jump was an error. */
export const wasError = (from: Sample, jump: Sample, next: Sample) => plausible(from, next) && distance(from, next) < distance(jump, next);

/** Moving: send every 5 s once I moved 8 m. Still: a heartbeat every 30 s keeps me "live". */
export function shouldSend(lastSent: Sample | null, next: Sample) {
  if (!lastSent) return true;
  const since = next.at - lastSent.at;
  const moved = distance(lastSent, next);
  if (moved >= MIN_MOVE && since >= MOVE_GAP) return true;
  return since >= HEARTBEAT;
}

/** A move worth sending, and the shortest gap between two sends while moving. */
export const MIN_MOVE = 8;
export const MOVE_GAP = 5000;
/** While sharing, my position goes out at least this often, moving or not. */
export const HEARTBEAT = 30000;

/** How long until someone's position counts as stale (faded on the map). */
export const STALE_AFTER = 120000;

/** A position older than this is read again, so "still here" is something the phone said, not a guess. */
export const CHECK_AFTER = 60000;
