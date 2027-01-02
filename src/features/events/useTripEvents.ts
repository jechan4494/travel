// Between the trip and the screen: compares each new snapshot with the last one seen, looks for a surprise now and then,
// and lets the queue play one event at a time while the person is not busy with something else.
import { useCallback, useEffect, useRef, useState } from 'react';
import { feel } from '@/lib/haptics';
import { read, remember } from '@/services/offline';
import { useEffects } from '@/stores/effects';
import type { Trip } from '@/features/trips/model';
import { member, placeName, type Snapshot } from '@/types/adventure';
import type { Ask } from '../world/ask-api';
import type { Proposal } from '../world/quest-api';
import { answers, askAnswers, changes, look, type Seen } from './changes';
import { specs, type Offer, type TripEvent } from './kinds';
import { advance, finish, nextLook, overtaken, putBack } from './queue';
import { change, emit, keep, noteAnswer, noteOffer, offered, openEvents, own, useEvents } from './store';
import { choose, quiet, type Now } from './surprise';

const seenKey = (book: string) => 'events-seen-' + book;

/** True while `on`, and for a moment after: a finger lifted or a screen just changed is not yet attention. */
function useSettling(on: boolean, ms: number) {
  const [busy, setBusy] = useState(on);
  useEffect(() => {
    const timer = setTimeout(() => setBusy(on), on ? 0 : ms);
    return () => clearTimeout(timer);
  }, [on, ms]);
  return on || busy;
}

export function useTripEvents({ data, trip, me, phase, today, proposals, asks, hold, typing, now, react }: {
  data: Snapshot | undefined; trip: Trip | undefined; me: string; phase: string; today: string; proposals: Proposal[]; asks: Ask[] | null | undefined;
  /** Busy: typing, moving the map, choosing, another card. */ hold: boolean; typing: boolean;
  /** Where we are and what goes on, for surprise quests; null when it is not the time to ask. */ now: () => Now | null;
  /** The characters and the map join in. */ react: (event: TripEvent) => void;
}) {
  const queue = useEvents(s => s.queue);
  const event = queue.showing;
  const busy = useSettling(hold, 700);
  const latest = useRef({ now, react });
  useEffect(() => { latest.current = { now, react }; });

  useEffect(() => { openEvents(me, trip?.id ?? null); }, [me, trip?.id]);

  useEffect(() => {
    if (!data || !trip || !me) return;
    const key = seenKey(me + '-' + trip.id), seen = read<Seen>(key) ?? null, next = look(data, phase);
    // Not on this trip (any more): nothing here is mine to know.
    if (!data.members.some(m => m.user_id === me)) return;
    const text = JSON.stringify(next);
    if (seen && JSON.stringify(seen) === text) return;
    emit(...changes(seen, data, { me, phase, today, now: Date.now(), trip, own }));
    remember(key, next);
  }, [data, trip, me, phase, today]);

  useEffect(() => {
    if (data && trip && me && proposals.length) emit(...answers(proposals, me, id => member(data, id)));
  }, [proposals, data, trip, me]);
  useEffect(() => {
    if (data && trip && me && asks?.length) emit(...askAnswers(asks, me, id => member(data, id), id => placeName(data, id)));
  }, [asks, data, trip, me]);

  // One look a minute, only while travelling with the app in front of us.
  const surprises = useEffects(s => s.surprise);
  const looking = phase === 'ACTIVE' && !!trip && surprises;
  const attentive = useRef(false);
  useEffect(() => { attentive.current = !busy && !event; }, [busy, event]);
  useEffect(() => {
    if (!looking) return;
    const timer = setInterval(() => {
      const at = latest.current.now(), { book } = useEvents.getState();
      if (!at || !book || !attentive.current) return;
      const log = offered(book);
      useEvents.setState({ quiet: quiet(at, log) });
      const offer = choose(at, log, Math.random);
      if (offer) offerQuest(offer, at);
    }, 60_000);
    return () => clearInterval(timer);
  }, [looking]);

  // The line moves on.
  useEffect(() => {
    if (busy) return;
    const wait = nextLook(queue, Date.now());
    if (wait == null) return;
    const timer = setTimeout(() => change(q => advance(q, Date.now(), false)), wait);
    return () => clearTimeout(timer);
  }, [queue, busy]);
  useEffect(() => {
    if (!event) return;
    const timer = setTimeout(() => { keep(); change(q => overtaken(q, Date.now()) ? q.showing?.offer ? putBack(q, Date.now()) : finish(q, Date.now()) : q); }, Math.max(0, 1600 - (Date.now() - queue.since)));
    return () => clearTimeout(timer);
  }, [event, queue]);

  const close = useCallback((key: string) => change(q => q.showing?.key === key ? finish(q, Date.now()) : q), []);
  useEffect(() => {
    if (!event) return;
    feel(specs[event.kind].haptic);
    latest.current.react(event);
    if (specs[event.kind].tier !== 'bubble') return;
    const timer = setTimeout(() => close(event.key), specs[event.kind].show);
    return () => clearTimeout(timer);
  }, [event, close]);
  // Someone started writing: an unread card waits until they are done.
  useEffect(() => {
    if (typing) change(q => q.showing && (q.showing.offer || Date.now() - q.since < 2500) ? putBack(q, Date.now()) : finish(q, Date.now()));
  }, [typing]);

  const shown = event && specs[event.kind].tier !== 'bubble' ? event : null;
  return { event: shown, close };
}

/** Puts a suggestion in the line and remembers it was made. */
export function offerQuest(offer: Offer, at: Pick<Now, 'at' | 'today' | 'me' | 'mates'>) {
  const { book } = useEvents.getState();
  if (!book) return;
  noteOffer(book, { idea: offer.idea, at: at.at, day: at.today, answer: null, hidden: offer.hidden });
  emit({ key: `offer:${offer.idea}:${at.at}`, kind: offer.hidden ? 'hidden' : 'surprise', at: at.at, scope: 'me', who: [at.me, ...at.mates], offer,
    title: offer.hidden ? '숨겨진 퀘스트를 발견했어요!' : '돌발 퀘스트가 나타났어요!', body: offer.name, lines: [offer.description] });
}
export const answerOffer = (event: TripEvent, answer: 'yes' | 'no' | 'none') => {
  const { book } = useEvents.getState();
  if (book && event.offer) noteAnswer(book, event.offer.idea, answer);
};
/** It went away without an answer: ask again much later. */
export const forgetOffer = (event: TripEvent) => {
  const { book } = useEvents.getState();
  if (book && event.offer && offered(book).findLast(e => e.idea === event.offer!.idea)?.answer === null) noteAnswer(book, event.offer.idea, 'none');
};
