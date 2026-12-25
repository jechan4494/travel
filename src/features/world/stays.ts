// The trip's 묵을곳 (places to stay): which one is ours on a given night, the day-by-day plan they suggest, and the
// quests they can start. Pure: Node's test runner loads it directly.
import type { QuestType, Saved } from '../../types/adventure';

export type Stay = {
  id: string; saved_id: string; check_in: string | null; check_out: string | null;
  check_in_time: string | null; check_out_time: string | null; booking: string | null; memo: string | null;
  revision: number; updated_by?: string | null; updated_at?: string;
};

/** Every date of the trip, YYYY-MM-DD, first to last (at most 31). */
export function tripDays(start: string, end: string) {
  const out: string[] = [];
  const d = new Date(start + 'T00:00:00Z');
  for (let i = 0; i < 31 && d.toISOString().slice(0, 10) <= end; i++) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

/** Nights away: a day trip has none, so it never asks for a 묵을곳. */
export const nightsOf = (start: string, end: string) => Math.max(0, tripDays(start, end).length - 1);

/** The stay we sleep at on the night of `day`; on the last morning, the one we check out of. */
export function stayFor(stays: Stay[], day: string): Stay | undefined {
  const night = stays.find(s => s.check_in && s.check_out && s.check_in <= day && day < s.check_out);
  if (night) return night;
  const leaving = stays.find(s => s.check_out === day);
  if (leaving) return leaving;
  // A stay without dates covers the whole trip (most trips have one).
  return stays.length === 1 && !stays[0]!.check_in ? stays[0] : undefined;
}

/** Stay rows whose saved place still exists, paired with it. */
export function staysWithPlaces(stays: Stay[], places: Saved[]) {
  return stays.map(s => ({ stay: s, place: places.find(p => p.id === s.saved_id) }))
    .filter((x): x is { stay: Stay; place: Saved } => !!x.place);
}

export type Step = { kind: 'airport-in' | 'check-in' | 'leave' | 'explore' | 'return' | 'check-out' | 'airport-out'; label: string };
/**
 * A suggested shape for each day: arrive, check in, explore, come back; leave in the morning; check out on the last
 * day. Changing stays mid-trip checks out of one and into the next. Only a suggestion: nothing is saved by it.
 */
export function dayPlan(days: string[], stays: Stay[], name: (stay: Stay | undefined) => string,
  airport: { arrive: boolean; depart: boolean }) {
  return days.map((day, i) => {
    const first = i === 0, last = i === days.length - 1;
    const tonight = last ? undefined : stayFor(stays, day);
    const lastNight = first ? undefined : stayFor(stays, days[i - 1]!);
    const steps: Step[] = [];
    if (first && airport.arrive) steps.push({ kind: 'airport-in', label: '공항 도착' });
    if (!first && lastNight) {
      if (tonight && tonight.id !== lastNight.id) steps.push({ kind: 'check-out', label: `${name(lastNight)} 체크아웃` });
      else if (!last) steps.push({ kind: 'leave', label: `${name(lastNight)} 출발` });
    }
    if (tonight && (first || tonight.id !== lastNight?.id)) steps.push({ kind: 'check-in', label: `${name(tonight)} 체크인` });
    if (!last || days.length === 1) steps.push({ kind: 'explore', label: '여행' });
    if (tonight) steps.push({ kind: 'return', label: `${name(tonight)} 복귀` });
    if (last && lastNight && days.length > 1) {
      steps.push({ kind: 'check-out', label: `${name(lastNight)} 체크아웃` });
      if (airport.depart) steps.push({ kind: 'airport-out', label: '공항 이동' });
      else steps.push({ kind: 'explore', label: '여행' });
    } else if (last && airport.depart && days.length > 1) steps.push({ kind: 'airport-out', label: '공항 이동' });
    return { day, index: i + 1, steps };
  });
}

/** Quests a 묵을곳 can start, each only if the person ticks it. `atStay` quests sit at the stay's place. */
export type Idea = { key: string; name: string; kind: QuestType; day: string | null; atStay: boolean; proof: 'auto' | 'record' };
export function stayIdeas(days: string[], stay: Pick<Stay, 'check_in' | 'check_out'> | null): Idea[] {
  const first = stay?.check_in ?? days[0] ?? null;
  const out = stay?.check_out ?? days.at(-1) ?? null;
  const next = first ? days[days.indexOf(first) + 1] ?? null : null;
  return [
    { key: 'arrive', name: '묵을곳에 도착하기', kind: 'visit', day: first, atStay: true, proof: 'auto' },
    { key: 'checkin', name: '체크인하기', kind: 'free', day: first, atStay: true, proof: 'record' },
    { key: 'unpack', name: '짐 풀기', kind: 'free', day: first, atStay: true, proof: 'record' },
    { key: 'store', name: '근처 편의점 탐방하기', kind: 'shop', day: first, atStay: false, proof: 'record' },
    { key: 'return', name: '오늘의 여행 마치고 돌아오기', kind: 'free', day: first, atStay: true, proof: 'record' },
    { key: 'depart', name: '다음 날 여행 출발하기', kind: 'free', day: next, atStay: true, proof: 'record' },
    { key: 'checkout', name: '체크아웃하기', kind: 'free', day: out, atStay: true, proof: 'record' },
  ];
}

/** Evening, by the trip's clock: the hour from which coming back to the stay offers to wrap up the day. */
export const EVENING = 17;
/** The hour now in a time zone (0–23), or null if the zone is unknown to this device. */
export function hourIn(zone: string, now = new Date()) {
  try {
    const h = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hour12: false, timeZone: zone }).format(now);
    return Number(h) % 24;
  } catch { return null; }
}
