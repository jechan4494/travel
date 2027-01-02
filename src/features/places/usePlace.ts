import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';
import { api } from '@/services/api';
import { remember } from '@/services/offline';
import type { Category } from '@/types/adventure';
import { photoKey } from '@/features/world/place-info';
import { describe, kindIn } from './describe';
import { languages, namesIn, spokenIn, type Lang, type Names } from './lang';
import { entity, introduce, lookup, lookupNames, type Intro } from './osm';
import { shelf, useBaseLang, usePlaceLang } from './store';

/** Raise when the meaning of what is stored changes. */
const SCHEMA = 1;
const key = (ref: string, lang: Lang) => `place:${ref}:${lang}:${SCHEMA}`;
const intros = shelf<Intro>('place-intros', 200, 30);
const names = shelf<Names>('place-names', 1000, 30);
type Spot = { name: string | null; lat: number | null; lng: number | null; osm_ref: string | null; category: Category };

/** Off until the server says it can: then one question a session is enough to know it cannot. */
let summaries = true;
async function ask(ref: string, lang: Lang, signal?: AbortSignal) {
  const id = /^osm:([NWR]):(\d+)$/.exec(ref);
  if (!summaries || !id) return null;
  const answer = await api<{ status: string; text?: string }>('/places/intro', { method: 'POST', body: { ref: id[1]! + id[2]!, lang }, signal });
  if (answer.status === 'off') summaries = false;
  return answer.status === 'ok' && answer.text ? answer.text : null;
}

/**
 * One place in the reader's language, in steps: what the map knows (names, kind, hours, address), then the introduction.
 * Each step is fetched once however many screens show the place, and given up when the sheet closes.
 */
export function usePlace(place: Spot) {
  const lang = usePlaceLang(place.osm_ref), ref = place.osm_ref ?? '', client = useQueryClient();
  const enabled = !!place.osm_ref && !!place.name && place.lat != null && place.lng != null;
  // Hours can change, so facts are never kept on the device.
  const facts = useQuery({ queryKey: ['place', ref, place.name, lang], enabled, staleTime: 30 * 60_000, gcTime: 3_600_000, retry: 1, placeholderData: keepPreviousData,
    queryFn: ({ signal }) => lookup({ name: place.name!, lat: place.lat!, lng: place.lng!, osm_ref: place.osm_ref }, lang, signal) });
  const tags = useMemo(() => facts.data?.tags ?? {}, [facts.data]), qid = /^Q\d+$/.test(tags.wikidata ?? '') ? tags.wikidata! : '';
  const wiki = useQuery({ queryKey: ['place-entity', qid], enabled: !!qid, staleTime: Infinity, gcTime: 3_600_000, retry: 1, queryFn: ({ signal }) => entity(qid, signal) });
  const country = facts.data?.country ?? null, spoken = spokenIn(country);
  const shown = useMemo(() => namesIn(lang, tags, wiki.data?.labels, country, place.name ?? ''), [lang, tags, wiki.data, country, place.name]);
  const intro = useQuery({ queryKey: ['place-intro', key(ref, lang)], enabled: enabled && facts.isSuccess && (!qid || !wiki.isPending), staleTime: Infinity, gcTime: 3_600_000,
    retry: false, initialData: () => intros.get(key(ref, lang)),
    queryFn: async ({ signal }) => {
      const made = await introduce({ tags, links: wiki.data?.links ?? {}, lang, spoken, category: place.category, ask: s => ask(ref, lang, s) }, signal);
      // Kept only when it is finished text; what the map says is worded again each time, and a failed translation is tried again.
      if (made.how !== 'facts' && made.how !== 'original') intros.put({ [key(ref, lang)]: made });
      return made;
    } });
  const image = intro.data?.image;
  // Quest rows show the destination's photo without fetching anything themselves.
  useEffect(() => { if (image && ref) remember(photoKey(ref), image); }, [image, ref]);
  // Lists use the name settled here (Wikidata may know one the map does not).
  const official = facts.isSuccess && !facts.isPlaceholderData && shown.how === 'official' ? shown : null;
  useEffect(() => {
    if (!official || !ref || names.get(key(ref, lang))?.shown === official.shown) return;
    names.put({ [key(ref, lang)]: official });
    void client.invalidateQueries({ queryKey: ['place-names', lang] });
  }, [official, ref, lang, client]);
  const city = facts.isPlaceholderData ? null : facts.data?.city ?? null;
  return { ref, lang, enabled, names: shown, tags, country, known: !!facts.data, kind: kindIn(tags, lang), kindKo: kindIn(tags, 'ko'),
    address: facts.isPlaceholderData ? null : facts.data?.address ?? '', tagline: languages[lang].wikidata.map(l => wiki.data?.descriptions[l]).find(Boolean) ?? null,
    intro: intro.data, plain: facts.data ? describe(tags, place.category, city, lang) : '',
    loading: enabled && facts.isPending, writing: !!facts.data && (facts.isPlaceholderData || intro.isFetching || (!!qid && wiki.isPending)),
    failed: enabled && facts.isError && !facts.data, retry: () => void (facts.isError ? facts.refetch() : intro.refetch()) };
}
export type PlaceView = ReturnType<typeof usePlace>;

/** Names of saved or found places in this phone's language: one request for all that are not known yet. */
export function usePlaceNames(refs: (string | null)[]) {
  const lang = useBaseLang(), list = [...new Set(refs.filter((r): r is string => /^osm:[NWR]:\d+$/.test(r ?? '')))].sort();
  const cached = (): Record<string, Names> => Object.fromEntries(list.flatMap(r => { const n = names.get(key(r, lang)); return n ? [[r, n] as const] : []; }));
  const query = useQuery<Record<string, Names>>({ queryKey: ['place-names', lang, list.join()], enabled: list.length > 0, staleTime: Infinity, gcTime: 3_600_000, retry: 1, placeholderData: () => cached(),
    queryFn: async ({ signal }) => {
      const missing = list.filter(r => !names.get(key(r, lang)));
      if (missing.length) {
        const found = await lookupNames(missing, lang, signal);
        names.put(Object.fromEntries(Object.entries(found).map(([r, f]) => [key(r, lang), namesIn(lang, f.tags, {}, f.country)])));
      }
      return cached();
    } });
  return query.data;
}
/** The name to show in a list: official or readable in this language, else the one it was saved with. */
export const nameFrom = (found: Record<string, Names> | undefined, ref: string | null, saved: string | null) => {
  const n = ref ? found?.[ref] : undefined;
  return n && n.how !== 'original' ? n.shown : saved;
};
