// What a place is, said only from what the map states. Used while (or instead of) a written introduction; nothing is guessed.
import type { Category } from '../../types/adventure';
import type { Lang } from './lang';
import { categoryWords, cuisines, facts, kinds, line, placeLine } from './words';

export type Tags = Record<string, string>;
const yes = (v: string | undefined, also: string[] = []) => !!v && ['yes', 'only', 'designated', ...also].includes(v);

/** The map's own word for the kind of place. */
export function kindKey(tags: Tags): string | null {
  for (const key of ['tourism', 'amenity', 'shop', 'historic', 'leisure', 'railway', 'aeroway', 'highway', 'public_transport']) {
    const value = tags[key];
    // A temple or a shrine is mapped as a place of worship with a religion.
    if (value === 'place_of_worship') return tags.religion === 'shinto' ? 'shrine' : tags.religion === 'buddhist' ? 'temple' : value;
    if (value && kinds[value]) return value;
  }
  return null;
}
const split = (raw: string | undefined) => (raw ?? '').split(/[;,]/).map(v => v.trim()).filter(Boolean).slice(0, 3);
export const cuisineIn = (raw: string | undefined, lang: Lang) => split(raw).map(v => cuisines[v]?.[lang] ?? v.replace(/_/g, ' ')).join(' · ') || null;
export const kindIn = (tags: Tags, lang: Lang) => [kindKey(tags) && kinds[kindKey(tags)!]![lang], cuisineIn(tags.cuisine, lang)].filter(Boolean).join(' · ') || null;

/** Facilities and services the map states, as keys of `facts`. */
export function factsOf(tags: Tags): string[] {
  const out: string[] = [];
  if (yes(tags.reservation) || tags.reservation === 'recommended') out.push('reservation');
  if (tags.reservation === 'required') out.push('reservation_required');
  if (yes(tags.takeaway)) out.push('takeaway');
  if (yes(tags.outdoor_seating)) out.push('outdoor');
  if (yes(tags['diet:vegetarian']) || yes(tags['diet:vegan'])) out.push('vegetarian');
  if (yes(tags['diet:halal'])) out.push('halal');
  if (yes(tags.internet_access, ['wlan', 'wifi'])) out.push('wifi');
  if (yes(tags.wheelchair)) out.push('wheelchair');
  if (yes(tags['payment:credit_cards']) || yes(tags['payment:cards'])) out.push('cards');
  if (tags.smoking === 'no') out.push('smoke_free');
  if (tags.fee === 'yes') out.push('fee');
  if (tags.fee === 'no') out.push('free');
  return out;
}
export const factWords = (keys: string[], lang: Lang) => keys.map(k => facts[k]![lang]);

/** One to three sentences from the map's facts, fitted to the kind of place. */
export function describe(tags: Tags, category: Category, city: string | null, lang: Lang): string {
  const key = kindKey(tags), kind = key ? kinds[key]![lang] : categoryWords[category]![lang];
  const out = [placeLine[lang](kind, city)], food = category === 'food' || category === 'cafe', cuisine = cuisineIn(tags.cuisine, lang);
  const year = /^(\d{3,4})/.exec(tags.start_date ?? '')?.[1];
  if (food && cuisine) out.push(line('serves', lang, cuisine));
  else if (tags.brand && (category === 'shop' || category === 'stay' || food)) out.push(line('brand', lang, tags.brand.slice(0, 60)));
  else if (tags.operator && category === 'transport') out.push(line('operator', lang, tags.operator.slice(0, 60)));
  else if (year && category === 'sight') out.push(line('since', lang, year));
  // Said plainly when that is all there is.
  out.push(line(food ? 'menu' : 'more', lang));
  return out.join(lang === 'ja' || lang.startsWith('zh') ? '' : ' ');
}
