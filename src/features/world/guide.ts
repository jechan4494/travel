// What a new trip asks, in order: where we sleep, then the first quest. One question at a time, each skippable, never
// asked again once answered. The step is kept per person and trip on the device, so a restart continues where it stopped.
// Pure: Node's test runner loads it directly.
import { tripDays, type Stay } from './stays';

/**
 * stay: ask for the 묵을곳. first: offer the first quest. pick: choosing the first quest's place on the map.
 * done: nothing left to ask. No step at all (older trips, trips I was invited to) asks nothing by itself.
 */
export type GuideStep = 'stay' | 'first' | 'pick' | 'done';
export const guideKey = (me: string, trip: string) => 'guide-' + me + '-' + trip;
export const reminderKey = (me: string, trip: string) => 'stay-reminder-off-' + me + '-' + trip;

/** The step a new trip starts at: a day trip has no night to plan, so it goes straight to the first quest. */
export const firstStep = (start: string, end: string): GuideStep => end > start ? 'stay' : 'first';

/** The question to show now, if any. Something already done elsewhere (or by a mate) is never asked for. */
export function guideFor(step: GuideStep | undefined, now: { stays: number; quests: number }): 'stay' | 'first' | null {
  if (step === 'stay' && !now.stays) return 'stay';
  if ((step === 'stay' || step === 'first') && !now.quests) return 'first';
  return null;
}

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
