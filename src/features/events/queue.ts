// The one line every event waits in: the most important first, nothing twice, nothing stale, and never two at a time.
// Pure functions over plain data, so it can be saved on the phone and tested without a screen.
import { specs, type EventKind, type TripEvent } from './kinds';

export type Queue = {
  waiting: TripEvent[]; showing: TripEvent | null;
  /** When the one on screen appeared, and when the last one left. */ since: number; ended: number;
  /** What this person has been shown on this trip, and when. */ played: Record<string, number>;
  /** When each kind was last shown. */ last: Partial<Record<EventKind, number>>;
};
export const emptyQueue = (): Queue => ({ waiting: [], showing: null, since: 0, ended: 0, played: {}, last: {} });

/** A breath between two events; at most this many wait; this many are remembered as shown. */
export const GAP = 1200, MAX_WAITING = 20, MAX_PLAYED = 400;
/** From this many pieces of news on, one card tells them all. */
export const RECAP = 3;

const alive = (e: TripEvent, now: number) => now - e.at < specs[e.kind].ttl;
const rank = (a: TripEvent, b: TripEvent) => specs[b.kind].priority - specs[a.kind].priority || a.at - b.at;
/** When it may be shown. News waits for the other news that is still settling, so what was missed together is told together. */
const readyAt = (e: TripEvent, waiting: TripEvent[]) => specs[e.kind].news ? Math.max(...waiting.filter(w => specs[w.kind].news).map(w => w.readyAt ?? 0)) : e.readyAt ?? 0;
function markPlayed(played: Queue['played'], keys: string[], now: number) {
  const next = { ...played };
  for (const key of keys) next[key] = now;
  const all = Object.entries(next);
  return all.length <= MAX_PLAYED ? next : Object.fromEntries(all.sort((a, b) => b[1] - a[1]).slice(0, MAX_PLAYED));
}
export const known = (q: Queue, key: string) => key in q.played || q.showing?.key === key || q.waiting.some(e => e.key === key);

const repeats = (q: Queue, e: TripEvent, now: number) => e.again != null && e.key in q.played && now - q.played[e.key]! >= e.again
  && q.showing?.key !== e.key && !q.waiting.some(w => w.key === e.key);

/** Takes an event in, unless it was shown or waits already, or its kind was shown a moment ago. */
export function admit(q: Queue, event: TripEvent, now: number): Queue {
  const gap = specs[event.kind].gap;
  if (known(q, event.key) && !repeats(q, event, now) || !alive(event, now)) return q;
  if (gap && now - (q.last[event.kind] ?? -Infinity) < gap) return q;
  // An event that tells another one better takes its place.
  const covers = (event.covers ?? []).filter(key => key !== q.showing?.key);
  const waiting = [...q.waiting.filter(e => alive(e, now) && !covers.includes(e.key)), event].sort(rank);
  return { ...q, waiting: waiting.slice(0, MAX_WAITING), played: covers.length ? markPlayed(q.played, covers, now) : q.played };
}

/** Shown already some other way (my own celebration): never play it here. */
export const skip = (q: Queue, key: string, now: number): Queue =>
  ({ ...q, waiting: q.waiting.filter(e => e.key !== key), played: markPlayed(q.played, [key], now) });

/** Taken back before it was shown (a GPS jump that was not real). */
export const drop = (q: Queue, keys: string[]): Queue => q.waiting.some(e => keys.includes(e.key)) ? { ...q, waiting: q.waiting.filter(e => !keys.includes(e.key)) } : q;

/** Several pieces of news that waited together, as one card. */
export function condense(waiting: TripEvent[], now: number): TripEvent[] {
  const news = waiting.filter(e => specs[e.kind].news && readyAt(e, waiting) <= now);
  if (news.length < RECAP) return waiting;
  const inOrder = [...news].sort((a, b) => a.at - b.at);
  const lines = inOrder.slice(-4).map(e => e.body ? `${e.title} · ${e.body}` : e.title);
  const recap: TripEvent = { key: 'recap:' + inOrder.map(e => e.key).join('|').slice(0, 300), kind: 'recap', at: inOrder.at(-1)!.at, scope: 'mate',
    title: `그동안 메이트 소식이 ${news.length}개 있어요`, lines: news.length > 4 ? [...lines, `외 ${news.length - 4}개`] : lines,
    who: [...new Set(news.flatMap(e => e.who ?? []))], target: { type: 'panel', panel: 'quests' }, action: '퀘스트 보기', covers: news.map(e => e.key) };
  return [...waiting.filter(e => !news.includes(e)), recap].sort(rank);
}

/** Puts the next event on screen if there is room and the person is not busy (`hold`). */
export function advance(q: Queue, now: number, hold: boolean): Queue {
  if (q.showing || hold || now - q.ended < GAP) return q;
  const fresh = q.waiting.filter(e => alive(e, now));
  const waiting = condense(fresh, now);
  const next = waiting.find(e => readyAt(e, waiting) <= now);
  if (!next) return fresh.length === q.waiting.length ? q : { ...q, waiting: fresh };
  return { ...q, showing: next, since: now, waiting: waiting.filter(e => e !== next), last: { ...q.last, [next.kind]: now },
    played: markPlayed(q.played, [next.key, ...next.covers ?? []], now) };
}

export const finish = (q: Queue, now: number): Queue => q.showing ? { ...q, showing: null, ended: now } : q;

/** The person got busy before they could read it: it goes back in the line. */
export function putBack(q: Queue, now: number): Queue {
  if (!q.showing) return q;
  const event = q.showing, played = { ...q.played };
  delete played[event.key];
  return { ...q, showing: null, ended: now, played, waiting: [...q.waiting, event].sort(rank) };
}

/** On screen at least this long (ms), it counts as seen. */
export const SEEN_AFTER = 1500;
/** What to keep on the phone: one that has only just appeared goes back in line, in case the app is closed that very moment. */
export const toKeep = (q: Queue, now: number) => { const { waiting, played, last } = q.showing && now - q.since < SEEN_AFTER ? putBack(q, now) : q; return { waiting, played, last }; };

/** Something much more important waits: the one on screen has had its moment. */
export const overtaken = (q: Queue, now: number) => !!q.showing && now - q.since > SEEN_AFTER
  && q.waiting.some(e => (e.readyAt ?? 0) <= now && specs[e.kind].priority >= specs[q.showing!.kind].priority + 2);

/** When to look again, in ms, or null when nothing waits. */
export function nextLook(q: Queue, now: number): number | null {
  if (q.showing || !q.waiting.length) return null;
  const ready = Math.min(...q.waiting.map(e => readyAt(e, q.waiting)));
  return Math.max(50, q.ended + GAP - now, ready - now);
}
