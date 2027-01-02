// What to offer around here: real places from OpenStreetMap, chosen by the hour. Pure, so Node's test runner loads it directly.
import { metres, type LngLat } from './motion';
import type { Category } from '@/types/adventure';

export type Hour = 'morning' | 'lunch' | 'afternoon' | 'evening';
/** Kinds worth looking for at that hour, best first. */
const kinds: Record<Hour, Category[]> = {
  morning: ['cafe', 'sight', 'food'], lunch: ['food', 'cafe', 'sight'], afternoon: ['sight', 'cafe', 'shop'], evening: ['food', 'sight', 'shop'],
};
const tags: Partial<Record<Category, string[]>> = {
  food: ['amenity:restaurant', 'amenity:food_court'], cafe: ['amenity:cafe', 'amenity:ice_cream', 'shop:bakery'],
  sight: ['tourism:attraction', 'tourism:museum', 'tourism:gallery', 'tourism:viewpoint', 'leisure:park', 'historic:castle', 'amenity:place_of_worship'],
  shop: ['shop:mall', 'shop:department_store', 'shop:gift', 'shop:books'],
};
export const words: Record<Hour, string> = { morning: '오전', lunch: '점심', afternoon: '오후', evening: '저녁' };
export const hourOf = (clock: string): Hour => { const h = Number(clock.slice(0, 2)); return h < 11 ? 'morning' : h < 14 ? 'lunch' : h < 18 ? 'afternoon' : 'evening'; };
export const kindsFor = (hour: Hour) => kinds[hour];
export const tagsFor = (kind: Category) => tags[kind] ?? [];

/** About 300 m: the list changes when I have really moved, not with every step. The exact position is never sent. */
export const gridOf = ([lng, lat]: LngLat): LngLat => [Math.round(lng / 0.003) * 0.003, Math.round(lat / 0.003) * 0.003].map(v => +v.toFixed(3)) as LngLat;

type Spot = { name: string; category: Category; lat: number; lng: number; osm_ref: string | null };
/** One of each kind in turn, nearest first. Places I have been to come after the new ones; what is on today's plan is left out. */
export function choose<T extends Spot>(found: T[], from: LngLat, hour: Hour, been: Set<string>, planned: Set<string>, count = 8, skip = 0): T[] {
  const away = (p: T) => metres(from, [p.lng, p.lat]) + (p.osm_ref && been.has(p.osm_ref) ? 100_000 : 0);
  const seen = new Set<string>();
  const rest = found.filter(p => {
    const key = p.osm_ref ?? p.name;
    if (!p.name || seen.has(key) || seen.has(p.name) || (p.osm_ref && planned.has(p.osm_ref))) return false;
    seen.add(key); seen.add(p.name);
    return true;
  }).sort((a, b) => away(a) - away(b));
  const rows = kinds[hour].map(k => rest.filter(p => p.category === k)), out: T[] = [];
  for (let i = 0; rows.some(r => i < r.length); i++) for (const r of rows) if (r[i]) out.push(r[i]!);
  // Asked for others: the next ones, and round again at the end.
  const start = out.length ? skip * count % Math.max(count, Math.ceil(out.length / count) * count) : 0;
  return out.slice(start, start + count);
}
