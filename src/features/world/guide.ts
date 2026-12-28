// Which nights of a trip still need a 묵을곳. Pure: Node's test runner loads it directly.
import { tripDays, type Stay } from './stays';

/** Nights of the trip with no 묵을곳 yet. A single stay without dates covers the whole trip. */
export function openNights(start: string, end: string, stays: Pick<Stay, 'check_in' | 'check_out'>[]) {
  if (stays.some(s => !s.check_in || !s.check_out)) return [];
  return tripDays(start, end).slice(0, -1).filter(day => !stays.some(s => s.check_in! <= day && day < s.check_out!));
}

/** The first run of open nights, as check-in and check-out dates: what the next 묵을곳 is most likely for. */
export function openRange(start: string, end: string, stays: Pick<Stay, 'check_in' | 'check_out'>[]) {
  const days = tripDays(start, end);
  if (days.length < 2) return null;
  const open = openNights(start, end, stays);
  if (!open.length) return { from: days[0]!, to: days.at(-1)! };
  let i = days.indexOf(open[0]!);
  while (open.includes(days[i + 1]!)) i++;
  return { from: open[0]!, to: days[i + 1]! };
}
