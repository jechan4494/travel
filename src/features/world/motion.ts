// Pure movement math for the characters. No imports so Node tests can load it directly.
export type LngLat = [number, number];
export type Pose = 'idle' | 'walk' | 'run' | 'arrive' | 'joy';

const R = 6371008.8;
const rad = Math.PI / 180;

export function metres(a: LngLat, b: LngLat) {
  const h = Math.sin((b[1] - a[1]) * rad / 2) ** 2 +
    Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin((b[0] - a[0]) * rad / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(Math.min(1, Math.max(0, h))));
}

/** Compass bearing in degrees: 0 north, 90 east. */
export function bearing(a: LngLat, b: LngLat) {
  const y = Math.sin((b[0] - a[0]) * rad) * Math.cos(b[1] * rad);
  const x = Math.cos(a[1] * rad) * Math.sin(b[1] * rad) -
    Math.sin(a[1] * rad) * Math.cos(b[1] * rad) * Math.cos((b[0] - a[0]) * rad);
  return (Math.atan2(y, x) / rad + 360) % 360;
}

export function lerp(a: LngLat, b: LngLat, t: number): LngLat {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/** Straight line split into small steps; used when no walking route is available. */
export function straight(a: LngLat, b: LngLat, steps = 24): LngLat[] {
  const count = Math.max(1, Math.floor(steps));
  return Array.from({ length: count + 1 }, (_, i) => lerp(a, b, i / count));
}

export function measure(path: LngLat[]) {
  const total = [0];
  for (let i = 1; i < path.length; i++) total.push(total[i - 1]! + metres(path[i - 1]!, path[i]!));
  return total;
}

/** Point and heading at a distance along a path. */
export function along(path: LngLat[], cumulative: number[], distance: number) {
  if (path.length === 1) return { point: path[0]!, heading: 90 };
  const end = cumulative[cumulative.length - 1]!;
  const d = Math.min(Math.max(distance, 0), end);
  let i = 1;
  while (i < cumulative.length - 1 && cumulative[i]! < d) i++;
  const a = path[i - 1]!, b = path[i]!;
  const span = cumulative[i]! - cumulative[i - 1]!;
  const t = span > 0 ? (d - cumulative[i - 1]!) / span : 1;
  return { point: lerp(a, b, t), heading: bearing(a, b) };
}

/** Points walked so far, for drawing the finished part of the route. */
export function walked(path: LngLat[], cumulative: number[], distance: number): LngLat[] {
  const out: LngLat[] = [path[0]!];
  for (let i = 1; i < path.length && cumulative[i]! < distance; i++) out.push(path[i]!);
  if (path.length > 1) out.push(along(path, cumulative, distance).point);
  return out;
}

export type Journey = {
  path: LngLat[]; cumulative: number[]; total: number;
  start: number; duration: number; run: boolean;
};

export const ARRIVE_MS = 900;
export const JOY_MS = 1600;

/**
 * Staged travel lasts long enough to read but never drags: short hops take about
 * two and a half seconds and long trips are capped at twelve. Long trips run.
 */
export function plan(path: LngLat[], start: number): Journey {
  const cumulative = measure(path);
  const total = cumulative[cumulative.length - 1] ?? 0;
  const duration = Math.round(Math.min(12000, Math.max(2500, 1800 + total * 2.2)));
  return { path, cumulative, total, start, duration, run: total > 1200 };
}

const ease = (t: number) => t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;

export function sample(journey: Journey, now: number) {
  const elapsed = now - journey.start;
  const t = Math.min(1, Math.max(0, elapsed / journey.duration));
  const { point, heading } = along(journey.path, journey.cumulative, ease(t) * journey.total);
  const after = elapsed - journey.duration;
  const pose: Pose = t < 1 ? (journey.run ? 'run' : 'walk')
    : after < ARRIVE_MS ? 'arrive' : after < ARRIVE_MS + JOY_MS ? 'joy' : 'idle';
  return { point, heading, pose, progress: t, travelled: ease(t) * journey.total,
    done: after >= ARRIVE_MS + JOY_MS };
}

/**
 * Real GPS fixes arrive every few seconds. A character walks toward the newest one like something with weight: it gathers
 * speed, keeps it when the next fix comes and slows down at the end (a critically damped spring, solved exactly, so any
 * frame rate gives the same walk). `tau` is about how long it takes.
 */
export function glide(current: LngLat, target: LngLat, dt: number, tau = 600, velocity: LngLat = [0, 0]): { point: LngLat; velocity: LngLat } {
  if (metres(current, target) > 5000) return { point: target, velocity: [0, 0] };
  const omega = 2 / tau, t = Math.max(0, dt), fade = Math.exp(-omega * t);
  const axis = (i: 0 | 1): [number, number] => {
    const off = current[i] - target[i], push = (velocity[i] + omega * off) * t;
    return [target[i] + (off + push) * fade, (velocity[i] - omega * push) * fade];
  };
  const [x, vx] = axis(0), [y, vy] = axis(1);
  return t ? { point: [x, y], velocity: [vx, vy] } : { point: current, velocity };
}

/** Screen-space offset in pixels so characters walk side by side across the heading. */
export function sideBySide(heading: number, index: number, count: number, spacing = 30): [number, number] {
  if (count <= 1) return [0, 0];
  const slot = (index - (count - 1) / 2) * spacing;
  const h = heading * rad;
  // Perpendicular to the heading in screen coordinates (y grows downward).
  return [Math.round(Math.cos(h) * slot) || 0, Math.round(Math.sin(h) * slot) || 0];
}

export function facing(heading: number): 'left' | 'right' {
  const h = ((heading % 360) + 360) % 360;
  return h > 180 && h < 360 ? 'left' : 'right';
}
