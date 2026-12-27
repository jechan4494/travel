// The quest every overnight trip has: decide where we sleep. It is not a row somebody makes; it follows from the trip's
// dates and its 묵을곳, so all members see the same one, it cannot be made twice or deleted, and it is done exactly
// when every night has a place. Pure: Node's test runner loads it directly.
import { openNights } from './guide';
import { nightsOf, type Stay } from './stays';

export type StayQuest = { name: string; nights: number; settled: number; done: boolean; hint: string };

export function stayQuest(trip: { start_date: string; end_date: string }, stays: Pick<Stay, 'check_in' | 'check_out'>[]): StayQuest | null {
  const nights = nightsOf(trip.start_date, trip.end_date);
  if (!nights) return null;
  const open = openNights(trip.start_date, trip.end_date, stays).length;
  return { name: '우리의 묵을곳 정하기', nights, settled: nights - open, done: !open,
    hint: !open ? `${nights}박 모두 정했어요` : stays.length ? `묵을곳이 없는 밤 ${open}박` : '묵을곳을 정해 볼까요?' };
}
