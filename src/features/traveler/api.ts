// My own level, home town and expeditions (FastAPI /v1, backed by 202701020001). The server works out every amount;
// nothing here computes XP. An older server answers 404: then these screens simply are not there.
import { useEffect, useRef, useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useUser } from '@/features/auth/user';
import { ApiError, api, configured } from '@/services/api';
import type { Snapshot } from '@/types/adventure';
import { router } from 'expo-router';
import { newsOf, type Expedition, type News, type Row, type Slot } from './words';
import type { Collection, Found, Slot as LookSlot, Style } from './collection';
import { useReward } from '@/features/world/game';

export type City = { id: number; name: string; country: string; code: string };
export type Traveler = {
  xp: number; level: number; floor: number; next: number;
  rank: string; rank_level: number; next_rank: string | null; next_rank_level: number | null;
  home: (City & { change_after: string }) | null;
  expeditions: number; km: number; quests: number; cities: number; countries: number;
  /** What I wear, what the next level with something new brings, and what I have not looked at yet. */
  style?: Style; next_unlock?: { level: number; name: string } | null; fresh?: Found[];
  /** Earned, and not celebrated on any device yet. */
  news: News | null;
  recent: (Row & { at: string; expedition: string | null })[];
};
export type Forecast = { theme: string | null; home: boolean; known: boolean; km: number | null; distance_xp: number; quest_xp: number; all_bonus: number; first_xp: number; max_xp: number;
  first_city: boolean; first_country: boolean; quests: { slot: Slot; name: string; description: string; xp: number }[] };

const retry = (count: number, error: unknown) => !(error instanceof ApiError && error.status < 500 && error.status > 0) && count < 2;

export function useTraveler() {
  const user = useUser();
  return useQuery({ queryKey: ['traveler', user], enabled: !!user && configured, staleTime: 60_000, retry,
    queryFn: ({ signal }) => api<Traveler>('/me/traveler', { signal }) });
}

const stampOf = (data: Snapshot | undefined) => `${data?.activity[0]?.id ?? ''}:${data?.trip?.phase ?? ''}`;

const saw = (entry: number) => api('/me/traveler/seen', { method: 'PUT', body: { entry } }).catch(() => {});

/** The result screen tells the news itself: it is taken from the map, and kept while the screen is open. */
export function useOwnNews(on: boolean) {
  const now = useTraveler().data;
  const [news, setNews] = useState<News | null>(null);
  if (on && now?.news && now.news.entry !== news?.entry) setNews(now.news);
  const user = useUser();
  const client = useQueryClient();
  const entry = news?.entry;
  useEffect(() => {
    if (!entry) return;
    void saw(entry).then(() => client.invalidateQueries({ queryKey: ['traveler', user] }));
  }, [entry, client, user]);
  return news;
}

/**
 * What I earned since anyone told me, on any device: shown once, then marked as seen. XP is paid where the record is saved,
 * so the traveller is asked again whenever something new is on the trip.
 */
export function useTravelerNews(data: Snapshot | undefined, quiet: boolean, expedition: Expedition | undefined) {
  const user = useUser();
  const client = useQueryClient();
  const now = useTraveler().data;
  const show = useReward(s => s.show);
  const stamp = stampOf(data), last = useRef(stamp);
  const told = useRef(0);
  useEffect(() => {
    if (last.current === stamp) return;
    last.current = stamp;
    void client.invalidateQueries({ queryKey: ['traveler', user] });
  }, [stamp, client, user]);
  useEffect(() => {
    if (quiet || !now?.news || now.news.entry <= told.current) return;
    told.current = now.news.entry;
    const { title, lines, grown, settled } = newsOf(now.news, now.level);
    // Straight on to the diary, while the moment is fresh: the one quest no visit or record of a place can finish.
    const memory = expedition?.open ? expedition.quests.find(q => q.slot === 'memory' && !q.done) : undefined;
    const diary = memory && !settled && !now.news.rows.some(r => r.label === memory.name);
    const unlocked = grown && !!now.news.unlocks?.length && !diary;
    show({ ...(unlocked ? { action: { label: '보상 확인하기', run: () => router.push({ pathname: '/collection', params: { tab: 'looks' } }) }, show: 5000 } : {}), ...(diary ? { action: { label: `일기도 남기기 +${memory.xp} XP`, run: () => router.push({ pathname: '/journal', params: { section: '일기' } }) }, show: 5000 } : {}), title, lines, xp: now.news.xp, unit: 'XP', kind: 'level', icon: 'trophy', levelUp: grown, ...(user ? { who: [user] } : {}), confetti: grown || settled, ...(settled ? { show: 12_000 } : {}) });
    // Not reached: it is told once more next time, never lost.
    void saw(now.news.entry);
  }, [now, quiet, show, expedition, user]);
}

/** A hidden quest I came upon: told once, when nothing else is on the screen. */
export function useHiddenQuest(trip: string | undefined, expedition: Expedition | undefined, quiet: boolean) {
  const show = useReward(s => s.show);
  const { meet } = useTravelerActions();
  const told = useRef('');
  useEffect(() => {
    const hidden = expedition?.hidden;
    if (quiet || !trip || !hidden || hidden.told || !expedition.open || told.current === expedition.id) return;
    told.current = expedition.id;
    show({ title: '숨겨진 모험을 발견했어요!', lines: [hidden.name, hidden.description, `원정을 마칠 때 +${hidden.xp} XP`], kind: 'event', icon: 'sparkle', confetti: true, show: 6000 });
    // Not reached: it is told once more next time.
    void meet(trip, true).catch(() => {});
  }, [quiet, trip, expedition, show, meet]);
}

export function useCollection() {
  const user = useUser();
  return useQuery({ queryKey: ['collection', user], enabled: !!user && configured, retry, staleTime: 0,
    queryFn: ({ signal }) => api<Collection>('/me/collection', { signal }) });
}
/** Wearing things, and having looked at the new ones. */
export function useWardrobe() {
  const user = useUser();
  const client = useQueryClient();
  return {
    wear: async (slot: LookSlot, item: string | null) => {
      const style = await api<Style>('/me/collection/style/' + slot, { method: 'PUT', body: { item } });
      client.setQueryData<Collection>(['collection', user], old => old && { ...old, style });
      client.setQueryData<Traveler>(['traveler', user], old => old && { ...old, style });
    },
    // The marks stay on the open screen; they are gone the next time.
    saw: async () => { await api('/me/collection/seen', { method: 'PUT' }); void client.invalidateQueries({ queryKey: ['traveler', user] }); },
  };
}

/** My side of this trip. Asked again whenever something new was recorded on it. */
export function useExpedition(trip: string | undefined, data?: Snapshot) {
  const user = useUser();
  const stamp = stampOf(data);
  return useQuery({ queryKey: ['expedition', user, trip, stamp], enabled: !!user && !!trip && configured, retry,
    placeholderData: keepPreviousData, staleTime: 30_000,
    queryFn: ({ signal }) => api<Expedition>('/trips/' + trip + '/expedition', { signal }) });
}

export function useForecast(draft: { country: string; city: string; start_date: string; end_date: string; relation?: string | null }, on: boolean) {
  const user = useUser();
  const params = new URLSearchParams({ country: draft.country.trim(), city: draft.city.trim(), start: draft.start_date, end: draft.end_date,
    ...(draft.relation ? { relation: draft.relation } : {}) }).toString();
  return useQuery({ queryKey: ['forecast', user, params], enabled: on && !!user && configured, retry, staleTime: 300_000,
    queryFn: ({ signal }) => api<Forecast>('/expeditions/preview?' + params, { signal }) });
}

export const findCities = (q: string, signal: AbortSignal) => api<City[]>('/cities?q=' + encodeURIComponent(q), { signal });

export function useTravelerActions() {
  const user = useUser();
  const client = useQueryClient();
  const refresh = () => Promise.all(['traveler', 'expedition', 'forecast'].map(k => client.invalidateQueries({ queryKey: [k, user] })));
  const change = (path: string, method: 'POST' | 'PUT', body?: object) => async (trip: string) => {
    const result = await api<Expedition>(`/trips/${trip}/expedition/${path}`, { method, ...(body ? { body } : {}) });
    await refresh();
    return result;
  };
  return {
    /** Shown once: not again on any device. The expedition itself, or the hidden quest. */
    meet: async (trip: string, hidden = false) => { await api(`/trips/${trip}/expedition/met${hidden ? '?hidden=true' : ''}`, { method: 'POST' }); void client.invalidateQueries({ queryKey: ['expedition', user, trip] }); },
    start: change('start', 'POST'),
    plan: change('plan', 'POST'),
    finish: (trip: string, anyway: boolean) => change('finish', 'POST', { anyway })(trip),
    choose: (trip: string, slot: Slot, template: string) => change('quests/' + slot, 'PUT', { template })(trip),
    setHome: async (city: number) => { client.setQueryData(['traveler', user], await api<Traveler>('/me/home', { method: 'PUT', body: { city } })); await refresh(); },
  };
}
