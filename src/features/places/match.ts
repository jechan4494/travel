// Finding the map's own object for a place, and the encyclopedia article it links to. Pure: tested without a network.
import type { Tags } from './describe';

type Element = { id: number; tags?: Tags; lat?: number; lon?: number };
/** The OSM element that is this place: same name nearby, else the only named thing very close. */
export function pickElement<T extends Element>(elements: T[], name: string, lat: number, lng: number): T | null {
  const norm = (s: string) => s.toLowerCase().replace(/[\s·・\-_.'’()（）]/g, ''), wanted = norm(name);
  const named = elements.filter(e => e.tags && Object.entries(e.tags).some(([k, v]) => k.startsWith('name') && norm(v) === wanted));
  const pool = named.length ? named : wanted ? [] : elements;
  const d = (e: T) => Math.hypot((e.lat ?? lat) - lat, ((e.lon ?? lng) - lng) * Math.cos(lat * Math.PI / 180));
  return [...pool].sort((x, y) => d(x) - d(y))[0] ?? null;
}
/** "ja:グリコサイン", or a Wikidata id, which knows every language's article. */
export function wikiTarget(tags: Tags): { lang: string; title: string } | { wikidata: string } | null {
  if (tags.wikidata && /^Q\d+$/.test(tags.wikidata)) return { wikidata: tags.wikidata };
  const m = tags.wikipedia?.match(/^([a-z]{2,3}):(.+)$/);
  return m ? { lang: m[1]!, title: m[2]! } : tags['wikipedia:ko'] ? { lang: 'ko', title: tags['wikipedia:ko'] } : null;
}
