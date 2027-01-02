// Category rules for OpenStreetMap data. No value imports so Node tests can load it.
import type { Category, RecordKind } from '../../types/adventure';

/** icon names refer to src/components/Icon.tsx; emoji stays only for older text-only screens. */
export const categories: Record<Category, { label: string; emoji: string; icon: string; color: string; record: RecordKind }> = {
  food: { label: '음식점', emoji: '🍜', icon: 'food', color: '#EF8354', record: 'food' },
  cafe: { label: '카페', emoji: '☕', icon: 'cup', color: '#C98B52', record: 'food' },
  sight: { label: '관광지', emoji: '🏯', icon: 'flag', color: '#3F9C84', record: 'sight' },
  shop: { label: '쇼핑', emoji: '🛍️', icon: 'bag', color: '#D97B98', record: 'shop' },
  stay: { label: '묵을곳', emoji: '🏨', icon: 'bed', color: '#5E8FCB', record: 'other' },
  transport: { label: '교통', emoji: '🚉', icon: 'bus', color: '#5AA3A0', record: 'other' },
  other: { label: '기타', emoji: '📍', icon: 'pin', color: '#8A958F', record: 'other' },
};

const tileClasses: Record<string, Category> = {
  restaurant: 'food', fast_food: 'food', food_court: 'food', bar: 'food', beer: 'food', pub: 'food',
  cafe: 'cafe', ice_cream: 'cafe', bakery: 'cafe',
  attraction: 'sight', museum: 'sight', castle: 'sight', monument: 'sight', art_gallery: 'sight',
  zoo: 'sight', theatre: 'sight', place_of_worship: 'sight', viewpoint: 'sight', aquarium: 'sight',
  theme_park: 'sight', park: 'sight',
  lodging: 'stay',
  shop: 'shop', clothing_store: 'shop', grocery: 'shop', books: 'shop', gift: 'shop', jewelry: 'shop',
  music: 'shop', furniture: 'shop', mobile_phone: 'shop', shoe: 'shop', alcohol_shop: 'shop',
  department_store: 'shop', electronics: 'shop', mall: 'shop', toys: 'shop', cosmetics: 'shop',
};

/** OpenMapTiles poi layer classes that appear on the world map. */
export const tilePoiClasses = Object.keys(tileClasses);

export function fromTile(cls: unknown, subclass?: unknown): Category {
  return tileClasses[String(subclass)] ?? tileClasses[String(cls)] ?? 'other';
}

/** Photon (OSM) search results carry osm_key/osm_value tags. */
export function fromOsm(key: string, value: string): Category {
  if (key === 'amenity') {
    if (['restaurant', 'fast_food', 'food_court', 'bar', 'pub', 'biergarten'].includes(value)) return 'food';
    if (['cafe', 'ice_cream'].includes(value)) return 'cafe';
    if (['theatre', 'arts_centre', 'place_of_worship'].includes(value)) return 'sight';
  }
  if (key === 'tourism' && ['hotel', 'hostel', 'guest_house', 'motel', 'apartment'].includes(value)) return 'stay';
  if (key === 'railway' || key === 'public_transport' || (key === 'amenity' && ['bus_station', 'ferry_terminal'].includes(value))
    || (key === 'aeroway' && value === 'aerodrome')) return 'transport';
  if (key === 'tourism' || key === 'historic') return 'sight';
  if (key === 'leisure' && ['park', 'garden'].includes(value)) return 'sight';
  if (key === 'shop') return value === 'bakery' ? 'cafe' : 'shop';
  return 'other';
}

export type Picked = { name: string; category: Category; lat: number; lng: number; osm_ref: string | null };

type PhotonFeature = {
  geometry?: { coordinates?: unknown };
  properties?: { name?: unknown; osm_type?: unknown; osm_id?: unknown; osm_key?: unknown; osm_value?: unknown;
    city?: unknown; district?: unknown; street?: unknown };
};

export function fromPhoton(feature: PhotonFeature): (Picked & { address: string }) | null {
  const coords = feature.geometry?.coordinates;
  const p = feature.properties ?? {};
  if (!Array.isArray(coords) || typeof coords[0] !== 'number' || typeof coords[1] !== 'number') return null;
  if (typeof p.name !== 'string' || !p.name.trim()) return null;
  const type = typeof p.osm_type === 'string' && /^[NWR]$/.test(p.osm_type) ? p.osm_type : null;
  const id = typeof p.osm_id === 'number' && Number.isSafeInteger(p.osm_id) ? p.osm_id : null;
  return {
    name: p.name.trim().slice(0, 80),
    category: fromOsm(String(p.osm_key ?? ''), String(p.osm_value ?? '')),
    lng: coords[0], lat: coords[1],
    osm_ref: type && id ? `osm:${type}:${id}` : null,
    address: [p.street, p.district, p.city].filter(v => typeof v === 'string').join(' · '),
  };
}

type NominatimRow = { lat?: unknown; lon?: unknown; name?: unknown; display_name?: unknown; osm_type?: unknown;
  osm_id?: unknown; category?: unknown; type?: unknown; namedetails?: Record<string, unknown> | null;
  address?: Record<string, unknown> | null };

/** A Nominatim search hit (asked with accept-language=ko, so the name is Korean where OSM has one). */
export function fromNominatim(row: NominatimRow): (Picked & { address: string }) | null {
  const lat = Number(row.lat), lng = Number(row.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const names = row.namedetails ?? {};
  const name = [names['name:ko'], row.name, names.name, typeof row.display_name === 'string' ? row.display_name.split(',')[0] : null]
    .find((v): v is string => typeof v === 'string' && !!v.trim());
  if (!name) return null;
  // OSM keeps alternatives as "오사카성;오사카 성": show the first.
  const shown = name.split(';')[0]!.trim() || name.trim();
  const type = ({ node: 'N', way: 'W', relation: 'R' } as Record<string, string>)[String(row.osm_type)];
  const id = typeof row.osm_id === 'number' && Number.isSafeInteger(row.osm_id) ? row.osm_id : null;
  const a = row.address ?? {};
  const local = typeof names.name === 'string' && names.name.trim() !== shown ? names.name.trim() : '';
  return {
    name: shown.slice(0, 80),
    category: fromOsm(String(row.category ?? ''), String(row.type ?? '')),
    lat, lng,
    osm_ref: type && id ? `osm:${type}:${id}` : null,
    address: [local, a.road, a.suburb ?? a.city_district, a.city ?? a.town ?? a.village, a.country]
      .filter(v => typeof v === 'string' && v.trim()).join(' · '),
  };
}

/** Language of the trip's country, for translating a Korean search (Photon finds local and English names). */
const countryLanguage: [RegExp, string][] = [
  [/일본|japan/i, 'ja'], [/대만|타이완|taiwan|홍콩|hong ?kong|마카오|macau/i, 'zh-TW'], [/중국|china/i, 'zh-CN'],
  [/태국|thai/i, 'th'], [/베트남|viet/i, 'vi'], [/프랑스|france/i, 'fr'], [/스페인|spain/i, 'es'], [/독일|german/i, 'de'],
  [/이탈리아|ital/i, 'it'], [/인도네시아|발리|indonesia/i, 'id'],
];
export function languageOf(country: string | undefined) {
  return countryLanguage.find(([re]) => re.test(country ?? ''))?.[1] ?? 'en';
}
export const hasHangul = (text: string) => /[\u3131-\u318E\uAC00-\uD7A3]/.test(text);

/**
 * Merge results from several searches: first source wins on the same OSM object, and a result
 * within 60 m of one already kept with no OSM id of its own is the same place.
 */
export function mergeResults<T extends Picked>(lists: T[][], limit = 15): T[] {
  const kept: T[] = [];
  const close = (a: Picked, b: Picked) => Math.abs(a.lat - b.lat) < 0.00055 && Math.abs(a.lng - b.lng) < 0.00065;
  for (const list of lists) for (const row of list) {
    if (row.osm_ref ? kept.some(k => k.osm_ref === row.osm_ref) : kept.some(k => close(k, row))) continue;
    kept.push(row);
  }
  return kept.slice(0, limit);
}

/** Tile feature ids are the OSM id with its type as the last digit (1 node, 2 way, 3 relation). */
const fromTileId = (id: number) => {
  const type = ['', 'N', 'W', 'R'][id % 10], osm = Math.floor(id / 10);
  return type && osm > 0 ? `osm:${type}:${osm}` : null;
};
/**
 * Stable reference for a tile POI: the OSM object itself, so a place tapped on the map and the same place found by
 * searching are one place. Tiles do not always carry ids, so fall back to the spot itself.
 */
export function tileRef(id: unknown, name: string, lat: number, lng: number) {
  if (typeof id === 'number' && Number.isSafeInteger(id) && id > 0) return fromTileId(id) ?? 'tile:' + id;
  const safe = name.replace(/[^A-Za-z0-9]/g, '').slice(0, 20);
  return `pt:${lat.toFixed(5)},${lng.toFixed(5)}${safe ? ':' + safe : ''}`;
}

/** Older saves kept the raw tile id ("tile:35075456141"); read as the OSM object it stands for. */
export const plainRef = (ref: string) => /^tile:\d+$/.test(ref) ? fromTileId(Number(ref.slice(5))) ?? ref : ref;
/** The trip's own copy of a picked place, if it was saved before (by tapping or by searching). */
export function savedMatch<T extends { osm_ref: string | null }>(places: T[], picked: Pick<Picked, 'osm_ref'>): T | undefined {
  if (!picked.osm_ref) return undefined;
  const ref = plainRef(picked.osm_ref);
  return places.find(p => p.osm_ref != null && plainRef(p.osm_ref) === ref);
}

type Near = Picked & { address: string; street: boolean; line?: boolean; };
/** One Photon reverse hit, named or not: a street or a house number still tells where the point is. */
export function fromReverse(feature: PhotonFeature & { properties?: Record<string, unknown> }): Near | null {
  const p = (feature.properties ?? {}) as Record<string, unknown>;
  const coords = feature.geometry?.coordinates;
  if (!Array.isArray(coords) || typeof coords[0] !== 'number' || typeof coords[1] !== 'number') return null;
  const words = (list: unknown[]) => list.filter((v): v is string => typeof v === 'string' && !!v.trim()).join(' · ');
  const street = typeof p.street === 'string' ? [p.street, p.housenumber].filter(Boolean).join(' ') : p.osm_key === 'highway' ? p.name : '';
  return {
    name: typeof p.name === 'string' ? p.name.trim().slice(0, 80) : '', street: p.osm_key === 'highway' || p.osm_key === 'place' || p.osm_key === 'boundary',
    category: fromOsm(String(p.osm_key ?? ''), String(p.osm_value ?? '')), lat: coords[1], lng: coords[0], osm_ref: null,
    // A metro line, river or neighbourhood outline passes by; it is not what stands here.
    line: ['route', 'waterway', 'landuse'].includes(String(p.osm_key)) || (p.osm_key === 'railway' && !/station|halt|tram_stop|entrance/.test(String(p.osm_value))),
    address: words([street, p.district, p.city]),
  };
}
/** What a tapped point most likely is: the nearest named place within `reach` metres (a 묵을곳 first when choosing one). */
export function nameOfPoint(near: Near[], lat: number, lng: number, stay: boolean, reach = 40) {
  const away = (n: Near) => Math.hypot((n.lat - lat) * 111320, (n.lng - lng) * 111320 * Math.cos(lat * Math.PI / 180));
  const named = near.filter(n => n.name && !n.street && !n.line && away(n) <= reach).sort((a, b) => away(a) - away(b));
  const best = (stay ? named.find(n => n.category === 'stay') : undefined) ?? named[0];
  const address = (best ?? near.find(n => n.address))?.address ?? '';
  return { name: best?.name ?? '', category: best?.category ?? null, address };
}

/** "빅카메라 난바점" → "빅카메라": map data rarely names the branch in Korean. Null when there is no branch to drop. */
export function withoutBranch(query: string) {
  const words = query.trim().split(/\s+/);
  return words.length > 1 && /점$/.test(words.at(-1)!) ? words.slice(0, -1).join(' ') : null;
}
