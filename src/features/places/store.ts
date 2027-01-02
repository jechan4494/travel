import { create } from 'zustand';
import { read, remember } from '@/services/offline';
import { isLang, type Lang } from './lang';

type Store = { base: Lang; places: Record<string, Lang>; /** The place whose language list is open. */ open: string | null };
const saved = read<string>('place-lang');
/** The app itself speaks Korean, so place information starts in Korean too. Another language can be chosen in settings, or for one place. */
export const useLangStore = create<Store>(() => ({ base: isLang(saved) ? saved : 'ko', places: {}, open: null }));
export const setBaseLang = (base: Lang) => { remember('place-lang', base); useLangStore.setState({ base, places: {} }); };
export const setPlaceLang = (ref: string, lang: Lang) => useLangStore.setState(s => ({ places: { ...s.places, [ref]: lang }, open: null }));
export const useBaseLang = () => useLangStore(s => s.base);
export const usePlaceLang = (ref: string | null | undefined) => useLangStore(s => (ref ? s.places[ref] : undefined) ?? s.base);

/** A small device cache: entries expire, and the oldest leave first. */
export function shelf<T>(name: string, max: number, days: number) {
  type Row = { at: number; v: T };
  let rows: Record<string, Row> | undefined;
  const all = () => rows ??= read<Record<string, Row>>(name) ?? {};
  const fresh = (row: Row | undefined) => row && Date.now() - row.at < days * 86_400_000 ? row.v : undefined;
  return {
    get: (key: string) => fresh(all()[key]),
    put(entries: Record<string, T>) {
      const at = Date.now(), next = { ...all() };
      for (const [key, v] of Object.entries(entries)) next[key] = { at, v };
      rows = Object.fromEntries(Object.entries(next).sort((a, b) => b[1].at - a[1].at).slice(0, max));
      remember(name, rows);
    },
  };
}
