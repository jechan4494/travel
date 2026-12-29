// The queue of the trip being looked at, for one person, kept on this phone: what was shown stays shown after a restart,
// and what still waited goes on waiting.
import { create } from 'zustand';
import { read, remember } from '@/services/offline';
import type { TripEvent } from './kinds';
import { admit, emptyQueue, skip, toKeep, type Queue } from './queue';
import type { Entry } from './surprise';

type Store = { /** Person and trip, or ''. */ book: string; trip: string | null; queue: Queue;
  /** Why no surprise is offered now (developer panel). */ quiet: string | null };
export const useEvents = create<Store>(() => ({ book: '', trip: null, queue: emptyQueue(), quiet: null }));

const at = (book: string) => 'events-' + book;
let written = '';
export function openEvents(me: string, trip: string | null) {
  const book = me && trip ? me + '-' + trip : '';
  if (useEvents.getState().book === book) return;
  const kept = book ? read<Partial<Queue>>(at(book)) : undefined;
  written = '';
  useEvents.setState({ book, trip: book ? trip : null, quiet: null, queue: { ...emptyQueue(), waiting: kept?.waiting ?? [], played: kept?.played ?? {}, last: kept?.last ?? {} } });
}

export function change(update: (queue: Queue) => Queue) {
  const { book, queue } = useEvents.getState();
  if (!book) return;
  const next = update(queue);
  if (next === queue) return;
  useEvents.setState({ queue: next });
  keep();
}

/** Writes the line down, if it changed. */
export function keep() {
  const { book, queue } = useEvents.getState();
  if (!book) return;
  const kept = toKeep(queue, Date.now()), text = JSON.stringify(kept);
  if (text !== written) { written = text; remember(at(book), kept); }
}

/** Something happened: it takes its place in the line. */
export const emit = (...events: TripEvent[]) => change(q => events.reduce((all, e) => admit(all, e, Date.now()), q));
export const seenElsewhere = (key: string) => change(q => skip(q, key, Date.now()));

/** What was just done on this phone, which answered it at the button already. Known only for a moment: the news of it arrives at once. */
const mine = new Map<string, number>();
export const did = (what: string) => { mine.set(what, Date.now()); };
export const undid = (what: string) => { mine.delete(what); };
export const own = (what: string) => Date.now() - (mine.get(what) ?? 0) < 120_000;

const offers = (book: string) => 'surprises-' + book;
export const offered = (book: string) => read<Entry[]>(offers(book)) ?? [];
export const noteOffer = (book: string, entry: Entry) => { remember(offers(book), [...offered(book), entry].slice(-60)); };
export const noteAnswer = (book: string, idea: string, answer: 'yes' | 'no' | 'none') => {
  const log = offered(book), i = log.findLastIndex(e => e.idea === idea);
  if (i >= 0) remember(offers(book), log.map((e, n) => n === i ? { ...e, answer } : e));
};
/** Developer panel: as if nothing had been shown yet. */
export const forget = () => { const { book } = useEvents.getState(); if (!book) return; remember(offers(book), []); change(() => emptyQueue()); };
