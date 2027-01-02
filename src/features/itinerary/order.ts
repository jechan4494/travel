import { metres, type LngLat } from '../world/motion';
import type { Item, StopState } from '@/types/adventure';

export function move<T>(values: T[], from: number, to: number) {
  const result = [...values];
  if (from < 0 || from >= values.length || !Number.isInteger(from)) return result;
  const [value] = result.splice(from, 1);
  result.splice(Math.min(result.length, Math.max(0, Math.round(to))), 0, value!);
  return result;
}

/** The day whose stops are numbered on the map: the one last looked at in the itinerary, else today, else the first day with a plan. */
export function numberedDay(items: Pick<Item, 'day'>[], today: string, chosen?: string | null) {
  const has = (day: string) => items.some(i => i.day === day);
  if (chosen && has(chosen)) return chosen;
  if (has(today)) return today;
  return items.map(i => i.day).sort()[0] ?? null;
}

type Counted = Pick<Item, 'id' | 'day' | 'saved_id' | 'done' | 'state'>;
export const stateOf = (item: Pick<Item, 'done' | 'state'>): StopState => item.state ?? (item.done ? 'done' : 'open');
export const isOpen = (item: Pick<Item, 'done' | 'state'>) => stateOf(item) === 'open';

/**
 * Stop → how many I still have ahead up to and including it, each day from 1. The one place this is worked out: the
 * map, the itinerary and the destination card all read it, and it is never stored. `items` come in plan order.
 */
export function remaining(items: Counted[]) {
  const numbers = new Map<string, number>(), days = new Map<string, number>();
  for (const item of items) {
    if (!isOpen(item)) continue;
    const n = (days.get(item.day) ?? 0) + 1;
    days.set(item.day, n); numbers.set(item.id, n);
  }
  return numbers;
}

/** Where to go: the stop I chose while it is still ahead of me, else the first one left that day. */
export function destination<T extends Counted>(items: T[], day: string | null, current?: string | null): T | null {
  const left = items.filter(i => i.day === day && isOpen(i));
  return left.find(i => i.id === current) ?? left[0] ?? null;
}

export function dayProgress(items: Counted[], day: string | null) {
  const list = items.filter(i => i.day === day), of = (s: StopState) => list.filter(i => stateOf(i) === s).length;
  return { total: list.length, done: of('done'), skipped: of('skipped'), left: of('open') };
}

/** Times of day a stop can be filtered by. "none" is a stop whose time is not decided. */
export type Band = 'all' | 'morning' | 'lunch' | 'afternoon' | 'evening' | 'none';
export const bands: { id: Band; label: string }[] = [
  { id: 'all', label: '종일' }, { id: 'morning', label: '오전' }, { id: 'lunch', label: '점심' },
  { id: 'afternoon', label: '오후' }, { id: 'evening', label: '저녁' }, { id: 'none', label: '시간 미정' },
];
export function bandOf(starts: string | null): Exclude<Band, 'all'> {
  if (!starts) return 'none';
  const hour = Number(starts.slice(0, 2));
  return hour < 11 ? 'morning' : hour < 14 ? 'lunch' : hour < 18 ? 'afternoon' : 'evening';
}

export type Marker = { item: string; state: StopState; order?: number; next?: boolean; more?: number; day?: string };
/**
 * Place → what its one marker shows. Filters only leave markers out; the numbers are those of the whole day. A place
 * with several stops shows the one I am heading for, else the earliest still ahead, else a cleared one.
 */
export function stopMarkers(items: Counted[] & Pick<Item, 'starts'>[], day: string | null, band: Band = 'all', current?: string | null) {
  const numbers = remaining(items), shown = new Map<string, Marker>();
  const rank = (m: Marker) => m.item === current ? 0 : m.state === 'open' ? 1 : m.state === 'done' ? 2 : 3;
  const heading = day === null ? null : destination(items, day, current)?.id;
  for (const item of items) {
    if ((day !== null && item.day !== day) || (band !== 'all' && bandOf(item.starts) !== band)) continue;
    const now: Marker = { item: item.id, state: stateOf(item), order: numbers.get(item.id), next: item.id === heading, ...(day === null && { day: item.day }) };
    const old = shown.get(item.saved_id);
    shown.set(item.saved_id, { ...(!old || rank(now) < rank(old) ? now : old), more: (old?.more ?? -1) + 1 });
  }
  return shown;
}

/** Minutes past its time, for a stop still ahead of me on today's plan. Nothing is ever finished by the clock. */
export function lateBy(item: Counted & Pick<Item, 'starts'>, today: string, clock: string) {
  if (!item.starts || !isOpen(item) || item.day !== today) return 0;
  return Math.max(0, minutesOf(clock) - minutesOf(item.starts));
}

const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
type Timed = Counted & Pick<Item, 'starts' | 'minutes' | 'fixed'>;
/** The next booked stop of today still ahead, and how many minutes are left until it. */
export function nextBooked<T extends Timed>(items: T[], today: string, clock: string) {
  const booked = items.filter(i => i.day === today && i.fixed && i.starts && isOpen(i) && i.starts.slice(0, 5) > clock).sort((a, b) => a.starts!.localeCompare(b.starts!))[0];
  return booked ? { item: booked, minutes: minutesOf(booked.starts!) - minutesOf(clock) } : null;
}
/**
 * Going on as planned, the stop I am heading for would run into the next booking. Counts only the time it is planned
 * to take, never a travel time nobody has measured. Nothing is changed: this is for the person to decide.
 */
export function clash<T extends Timed>(items: T[], today: string, clock: string, heading: T | null) {
  const next = nextBooked(items, today, clock);
  if (!next || !heading || heading.id === next.item.id || heading.day !== today) return null;
  const from = heading.starts && !heading.fixed ? Math.max(minutesOf(clock), minutesOf(heading.starts)) : minutesOf(clock);
  const over = from + (heading.minutes ?? 0) - minutesOf(next.item.starts!);
  return over > 0 ? { booked: next.item, over } : null;
}

/** Stops still ahead that begin before one in front of them: the order and the times say different things. */
export function early(items: (Pick<Item, 'id' | 'starts'> & Partial<Pick<Item, 'done' | 'state'>>)[]) {
  let latest = '';
  return new Set(items.filter(i => {
    if (!i.starts || !isOpen({ done: !!i.done, state: i.state })) return false;
    const before = i.starts < latest;
    if (!before) latest = i.starts;
    return before;
  }).map(i => i.id));
}
/** The day by the clock. Stops with no time follow the stop they come after now. */
export function byTime<T extends Pick<Item, 'id' | 'starts'>>(items: T[]) {
  const groups: T[][] = [];
  items.forEach(i => { if (i.starts || !groups.length) groups.push([i]); else groups.at(-1)!.push(i); });
  return groups.sort((a, b) => (a[0]!.starts ?? '').localeCompare(b[0]!.starts ?? '')).flat();
}

export type Stop = { id: string; point: LngLat | null; fixed: boolean };
const length = (stops: Stop[]) => stops.reduce((sum, s, i) => i ? sum + metres(stops[i - 1]!.point!, s.point!) : 0, 0);

/**
 * A shorter way round the same stops, by straight distance (there is no road or transit data, so no travel time is
 * claimed). The first stop and booked ones keep their place. Null when a stop has no point or little would be saved.
 */
export function shorterOrder(stops: Stop[]): { ids: string[]; before: number; after: number } | null {
  if (stops.length < 3 || stops.some(s => !s.point)) return null;
  const free = stops.map((s, i) => i > 0 && !s.fixed ? i : -1).filter(i => i > 0);
  const before = length(stops);
  let best = stops, after = before;
  for (let better = true; better;) {
    better = false;
    for (let a = 0; a < free.length; a++) for (let b = a + 1; b < free.length; b++) {
      const part = free.slice(a, b + 1);
      // Two ways to change a stretch: walk it backwards, or take its last stop first.
      for (const from of [[...part].reverse(), [part.at(-1)!, ...part.slice(0, -1)], [...part.slice(1), part[0]!]]) {
        const next = [...best];
        part.forEach((slot, i) => { next[slot] = best[from[i]!]!; });
        const now = length(next);
        if (now < after - 1) { best = next; after = now; better = true; }
      }
    }
  }
  return before - after >= Math.max(300, before * 0.1) ? { ids: best.map(s => s.id), before, after } : null;
}
