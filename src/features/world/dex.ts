// Collections, couple achievements, the replay timeline and the quest tracker choice, all
// derived from the trip snapshot stored in the database.
import type { Experience, Quest, Saved, Snapshot } from '../../types/adventure';
import { metres } from './motion';

type Data = Pick<Snapshot, 'places' | 'visits' | 'experiences' | 'quests' | 'members'>;

export const located = (p: Saved): p is Saved & { lat: number; lng: number } =>
  typeof p.lat === 'number' && typeof p.lng === 'number';

/** One stamp per place, whoever visited first. */
export function stamps(data: Data) {
  const byPlace = new Map<string, { place: Saved; at: string; by: string[]; simulated: boolean }>();
  const events = [
    ...data.visits.map(v => ({ saved: v.saved_id, at: v.created_at, user: v.user_id })),
    ...data.experiences.filter(e => e.saved_id).map(e => ({ saved: e.saved_id!, at: e.visited_at, user: e.user_id })),
  ].sort((a, b) => a.at.localeCompare(b.at));
  for (const event of events) {
    const place = data.places.find(p => p.id === event.saved);
    if (!place) continue;
    // A stamp reached only in the travel simulation is kept apart from real visits.
    const simulated = data.visits.some(v => v.saved_id === place.id && v.simulated)
      && !data.visits.some(v => v.saved_id === place.id && !v.simulated);
    const row = byPlace.get(place.id) ?? { place, at: event.at, by: [], simulated };
    if (!row.by.includes(event.user)) row.by.push(event.user);
    byPlace.set(place.id, row);
  }
  return [...byPlace.values()];
}

const normal = (title: string) => title.trim().toLowerCase().replace(/\s+/g, ' ');

export type DexEntry = { key: string; title: string; count: number; best: number | null; first: string;
  records: Experience[] };

/** Food or sight collection: the same dish or activity eaten twice is one entry with a count. */
export function dex(experiences: Experience[], kind: 'food' | 'sight' | 'shop') {
  const entries = new Map<string, DexEntry>();
  for (const e of [...experiences].sort((a, b) => a.visited_at.localeCompare(b.visited_at))) {
    if (e.kind !== kind || !e.title?.trim()) continue;
    const key = normal(e.title);
    const row = entries.get(key) ?? { key, title: e.title.trim(), count: 0, best: null, first: e.visited_at, records: [] };
    row.count++;
    if (e.rating != null) row.best = Math.max(row.best ?? 0, e.rating);
    row.records.push(e);
    entries.set(key, row);
  }
  return [...entries.values()];
}

export type Achievement = { name: string; detail: string; value: number; goal: number; done: boolean };

/** Shared goals for everyone on the trip, computed from what both players recorded. */
export function teamGoals(data: Data): Achievement[] {
  const members = new Set(data.members.map(m => m.user_id));
  const visitors = new Map<string, Set<string>>();
  for (const v of data.visits) visitors.set(v.saved_id, (visitors.get(v.saved_id) ?? new Set()).add(v.user_id));
  const both = [...visitors.values()].filter(set => members.size > 1 && [...members].every(m => set.has(m))).length;
  const together = data.experiences.filter(e => e.together).length;
  const food = dex(data.experiences, 'food').length;
  const done = data.quests.filter(q => q.status === 'COMPLETED').length;
  const sights = new Set(data.experiences.filter(e => e.kind === 'sight' && e.saved_id).map(e => e.saved_id)).size;
  const goal = (name: string, detail: string, value: number, target: number): Achievement =>
    ({ name, detail, value: Math.min(value, target), goal: target, done: value >= target });
  return [
    goal('첫 추억', '함께 쓴 기록 1개', together, 1),
    goal('나란히 발자국', '둘 다 방문한 장소 3곳', both, 3),
    goal('미식 원정대', '음식 도감 5종', food, 5),
    goal('관광 콤비', '관광지 기록 5곳', sights, 5),
    goal('퀘스트 파트너', '퀘스트 10개 완료', done, 10),
    goal('추억 수집가', '함께 쓴 기록 10개', together, 10),
  ];
}

export type Stop = { at: string; place: Saved & { lat: number; lng: number }; records: Experience[] };

/** Visits and records in time order, merging consecutive events at the same place. */
export function timeline(data: Data): Stop[] {
  const events = [
    ...data.visits.map(v => ({ at: v.created_at, saved: v.saved_id, record: null as Experience | null })),
    ...data.experiences.filter(e => e.saved_id).map(e => ({ at: e.visited_at, saved: e.saved_id!, record: e })),
  ].sort((a, b) => a.at.localeCompare(b.at));
  const stops: Stop[] = [];
  for (const event of events) {
    const place = data.places.find(p => p.id === event.saved);
    if (!place || !located(place)) continue;
    const last = stops[stops.length - 1];
    if (last && last.place.id === place.id) {
      if (event.record) last.records.push(event.record);
      continue;
    }
    stops.push({ at: event.at, place, records: event.record ? [event.record] : [] });
  }
  return stops;
}

/** Where a player's character should stand: their latest located visit or record. */
export function lastSpot(data: Data, user: string) {
  const mine = [
    ...data.visits.filter(v => v.user_id === user).map(v => ({ at: v.created_at, saved: v.saved_id })),
    ...data.experiences.filter(e => e.user_id === user && e.saved_id).map(e => ({ at: e.visited_at, saved: e.saved_id! })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  for (const event of mine) {
    const place = data.places.find(p => p.id === event.saved);
    if (place && located(place)) return place;
  }
  return undefined;
}

/** Number of unfinished quests attached to each place. */
export function openQuests(data: Pick<Snapshot, 'quests'>) {
  const counts = new Map<string, number>();
  for (const q of data.quests) {
    if (!q.saved_id || q.status === 'COMPLETED' || q.status === 'SKIPPED') continue;
    counts.set(q.saved_id, (counts.get(q.saved_id) ?? 0) + 1);
  }
  return counts;
}

/** Number of completed quests attached to each place (for the green check marker). */
export function doneQuests(data: Pick<Snapshot, 'quests'>) {
  const counts = new Map<string, number>();
  for (const q of data.quests) {
    if (q.saved_id && q.status === 'COMPLETED') counts.set(q.saved_id, (counts.get(q.saved_id) ?? 0) + 1);
  }
  return counts;
}

/** Records grouped by local day, newest first, for the memories panel. */
export function byDay(experiences: Experience[]) {
  const days = new Map<string, Experience[]>();
  for (const e of [...experiences].sort((a, b) => b.visited_at.localeCompare(a.visited_at))) {
    const d = new Date(e.visited_at);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    days.set(key, [...(days.get(key) ?? []), e]);
  }
  return [...days.entries()].map(([day, records]) => ({ day, records }));
}

/**
 * The quest that matters right now, pinned to the bottom of the screen like a game tracker:
 * one already in progress, otherwise the nearest open quest with a place, otherwise any.
 */
export function currentQuest(quests: Quest[], places: { id: string; lat: number | null; lng: number | null }[],
  from: [number, number] | null): Quest | undefined {
  const open = quests.filter(q => q.status === 'NOT_STARTED' || q.status === 'IN_PROGRESS');
  const started = open.find(q => q.status === 'IN_PROGRESS');
  if (started) return started;
  const distance = (q: Quest) => {
    const p = places.find(x => x.id === q.saved_id);
    return p && p.lat != null && p.lng != null && from ? metres(from, [p.lng, p.lat]) : Infinity;
  };
  return [...open].sort((a, b) => distance(a) - distance(b) || b.priority - a.priority)[0];
}
