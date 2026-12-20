// Category rules for OpenStreetMap data. No value imports so Node tests can load it.
import type { Category, RecordKind } from '../../types/adventure';

/** icon names refer to src/components/Icon.tsx; emoji stays only for older text-only screens. */
export const categories: Record<Category, { label: string; emoji: string; icon: string; color: string; record: RecordKind }> = {
  food: { label: '음식점', emoji: '🍜', icon: 'food', color: '#FF8A73', record: 'food' },
  cafe: { label: '카페', emoji: '☕', icon: 'cup', color: '#E39B5B', record: 'food' },
  sight: { label: '관광지', emoji: '🏯', icon: 'flag', color: '#45AE9A', record: 'sight' },
  shop: { label: '쇼핑', emoji: '🛍️', icon: 'bag', color: '#A783D6', record: 'shop' },
  other: { label: '기타', emoji: '📍', icon: 'pin', color: '#7F88A0', record: 'other' },
};

const tileClasses: Record<string, Category> = {
  restaurant: 'food', fast_food: 'food', food_court: 'food', bar: 'food', beer: 'food', pub: 'food',
  cafe: 'cafe', ice_cream: 'cafe', bakery: 'cafe',
  attraction: 'sight', museum: 'sight', castle: 'sight', monument: 'sight', art_gallery: 'sight',
  zoo: 'sight', theatre: 'sight', place_of_worship: 'sight', viewpoint: 'sight', aquarium: 'sight',
  theme_park: 'sight', park: 'sight',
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
  if (key === 'tourism' || key === 'historic') return value === 'hotel' || value === 'hostel' ? 'other' : 'sight';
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

/** Stable reference for a tile POI. Tiles do not always carry OSM ids, so fall back to the spot itself. */
export function tileRef(id: unknown, name: string, lat: number, lng: number) {
  if (typeof id === 'number' && Number.isSafeInteger(id) && id > 0) return 'tile:' + id;
  const safe = name.replace(/[^A-Za-z0-9]/g, '').slice(0, 20);
  return `pt:${lat.toFixed(5)},${lng.toFixed(5)}${safe ? ':' + safe : ''}`;
}
