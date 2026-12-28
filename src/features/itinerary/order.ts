import { metres, type LngLat } from '../world/motion';
import type { Item } from '@/types/adventure';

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

/** Place → its number on that day. A place visited twice shows the stop still ahead. */
export function stopNumbers(items: Pick<Item, 'day' | 'saved_id' | 'done'>[], day: string | null) {
  const numbers = new Map<string, number>(), ahead = new Set<string>();
  items.filter(i => i.day === day).forEach((item, n) => {
    if (ahead.has(item.saved_id) || (numbers.has(item.saved_id) && item.done)) return;
    numbers.set(item.saved_id, n + 1);
    if (!item.done) ahead.add(item.saved_id);
  });
  return numbers;
}

/** Stops that begin before the one in front of them: the order and the times say different things. */
export const early = (items: Pick<Item, 'id' | 'starts'>[]) =>
  new Set(items.filter((item, i) => i > 0 && item.starts < items[i - 1]!.starts).map(i => i.id));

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
