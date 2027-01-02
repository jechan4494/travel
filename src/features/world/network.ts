import { metres, straight, type LngLat } from './motion';
import { fromNominatim, fromPhoton, fromReverse, hasHangul, languageOf, mergeResults, nameOfPoint, withoutBranch, type Picked } from './places';

async function getJson(url: string, ms: number, signal?: AbortSignal) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort);
  const timer = setTimeout(abort, ms);
  try {
    const response = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
    if (!response.ok) throw Error('HTTP ' + response.status);
    return await response.json() as unknown;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

/**
 * Walking route from the FOSSGIS OSRM foot profile (OpenStreetMap data, fair use).
 * Long or failed requests fall back to a straight staged line so the animation
 * never blocks on the network.
 */
export async function walkingRoute(from: LngLat, to: LngLat): Promise<{ path: LngLat[]; routed: boolean }> {
  const distance = metres(from, to);
  if (distance < 30 || distance > 25000) return { path: straight(from, to, distance < 30 ? 2 : 40), routed: false };
  try {
    const coords = `${from[0].toFixed(6)},${from[1].toFixed(6)};${to[0].toFixed(6)},${to[1].toFixed(6)}`;
    const data = await getJson('https://routing.openstreetmap.de/routed-foot/route/v1/driving/' + coords +
      '?overview=full&geometries=geojson', 6000) as { routes?: { geometry?: { coordinates?: unknown } }[] };
    const line = data.routes?.[0]?.geometry?.coordinates;
    if (Array.isArray(line) && line.length >= 2 && line.every(p => Array.isArray(p) &&
      typeof p[0] === 'number' && typeof p[1] === 'number')) {
      return { path: [from, ...(line as LngLat[]), to], routed: true };
    }
  } catch { /* Routing is a nice-to-have; fall through to the staged line. */ }
  return { path: straight(from, to, 40), routed: false };
}

async function photon(query: string, near: LngLat | null, signal?: AbortSignal) {
  const params = new URLSearchParams({ q: query.trim().slice(0, 100), limit: '12' });
  if (near) { params.set('lon', near[0].toFixed(5)); params.set('lat', near[1].toFixed(5)); }
  const data = await getJson('https://photon.komoot.io/api/?' + params, 8000, signal) as { features?: unknown[] };
  return (data.features ?? []).map(f => fromPhoton(f as Parameters<typeof fromPhoton>[0])).filter(r => !!r);
}

/** Nominatim matches every name:* tag, so a Korean query finds places tagged name:ko anywhere. */
async function nominatim(query: string, near: LngLat | null, signal?: AbortSignal) {
  const params = new URLSearchParams({ q: query.trim().slice(0, 100), format: 'jsonv2', limit: '8',
    'accept-language': 'ko', namedetails: '1', addressdetails: '1' });
  // Prefer the area on screen without excluding the rest of the world.
  if (near) params.set('viewbox', [near[0] - 0.4, near[1] + 0.3, near[0] + 0.4, near[1] - 0.3].map(v => v.toFixed(4)).join(','));
  const rows = await getJson('https://nominatim.openstreetmap.org/search?' + params, 8000, signal);
  return Array.isArray(rows) ? rows.map(r => fromNominatim(r as Parameters<typeof fromNominatim>[0])).filter(r => !!r) : [];
}

/** Korean → the trip country's language (MyMemory, free and keyless). Null when it cannot. */
async function translate(text: string, to: string, signal?: AbortSignal) {
  const params = new URLSearchParams({ q: text.trim().slice(0, 100), langpair: 'ko|' + to });
  const data = await getJson('https://api.mymemory.translated.net/get?' + params, 5000, signal) as
    { responseData?: { translatedText?: unknown } };
  const out = data.responseData?.translatedText;
  return typeof out === 'string' && out.trim() && !hasHangul(out) && out.trim().toLowerCase() !== text.trim().toLowerCase()
    && !/MYMEMORY WARNING|QUERY LENGTH/i.test(out) ? out.trim().slice(0, 100) : null;
}

/**
 * Place search on OpenStreetMap data, biased toward the current map centre. A Korean query also searches
 * Korean place names (Nominatim) and its translation into the trip country's language and English (Photon),
 * so "도톤보리" or "오사카성" finds the place in Japan. Each source is optional: whatever answers is merged.
 */
export async function searchPlaces(query: string, near: LngLat | null, country?: string, signal?: AbortSignal) {
  const rows = await searchOnce(query, near, country, signal);
  const close = (r: Picked) => !near || metres(near, [r.lng, r.lat]) < 60_000;
  // A branch name in Korean ("빅카메라 난바점") finds noise, or other shops near that station. Unless the branch itself was
  // found, look for the shop around here and put it first.
  const plain = (s: string) => s.replace(/\s+/g, '').toLowerCase();
  const shorter = near && !rows.some(r => close(r) && plain(r.name).includes(plain(query))) ? withoutBranch(query) : null;
  const found = shorter ? mergeResults([await searchOnce(shorter, near, country, signal), rows]) : rows;
  return [...found.filter(close), ...found.filter(r => !close(r))];
}

async function searchOnce(query: string, near: LngLat | null, country?: string, signal?: AbortSignal) {
  const korean = hasHangul(query);
  const lang = languageOf(country);
  const local = korean ? translate(query, lang, signal).catch(() => null) : Promise.resolve(null);
  const english = korean && lang !== 'en' ? translate(query, 'en', signal).catch(() => null) : Promise.resolve(null);
  const settle = <T,>(p: Promise<T[]>) => p.catch(() => [] as T[]);
  const [ko, raw, inLocal, inEnglish] = await Promise.all([
    korean ? settle(nominatim(query, near, signal)) : Promise.resolve([]),
    settle(photon(query, near, signal)),
    local.then(q => q ? settle(photon(q, near, signal)) : []),
    english.then(q => q ? settle(photon(q, near, signal)) : []),
  ]);
  // Korean names first, then what the translations found, then the raw query.
  return mergeResults([ko, inLocal, inEnglish, raw]);
}

/** Centre of the trip city, used before any place has been saved. */
export async function cityCentre(city: string, country: string): Promise<LngLat | null> {
  const params = new URLSearchParams({ q: `${city} ${country}`.slice(0, 160), limit: '1' });
  const data = await getJson('https://photon.komoot.io/api/?' + params, 8000) as
    { features?: { geometry?: { coordinates?: unknown } }[] };
  const c = data.features?.[0]?.geometry?.coordinates;
  return Array.isArray(c) && typeof c[0] === 'number' && typeof c[1] === 'number' ? [c[0], c[1]] : null;
}

/** Street address for a point (Photon reverse geocoding, OSM data). Empty when unknown. */
export async function reverseAddress(lat: number, lng: number, signal?: AbortSignal) {
  const params = new URLSearchParams({ lat: lat.toFixed(6), lon: lng.toFixed(6), limit: '1' });
  const data = await getJson('https://photon.komoot.io/reverse?' + params, 6000, signal) as
    { features?: { properties?: Record<string, unknown> }[] };
  const p = data.features?.[0]?.properties ?? {};
  return [p.street && [p.street, p.housenumber].filter(Boolean).join(' '), p.district, p.city]
    .filter(v => typeof v === 'string' && v.trim()).join(' · ');
}

/** What stands at a tapped point: the nearest named place, else just the address. Free OSM data (Photon). */
export async function lookupPoint(lat: number, lng: number, stay: boolean, signal?: AbortSignal) {
  const params = new URLSearchParams({ lat: lat.toFixed(6), lon: lng.toFixed(6), limit: '12', radius: '0.08' });
  const data = await getJson('https://photon.komoot.io/reverse?' + params, 6000, signal) as { features?: unknown[] };
  const near = (data.features ?? []).map(f => fromReverse(f as Parameters<typeof fromReverse>[0])).filter(n => !!n);
  return nameOfPoint(near, lat, lng, stay);
}

/** Opens turn-by-turn directions in the phone's map app (Apple Maps on iOS, Google Maps elsewhere). */
export function directionsUrl(lat: number, lng: number, name: string, ios: boolean) {
  const q = encodeURIComponent(name);
  return ios ? `https://maps.apple.com/?daddr=${lat},${lng}&q=${q}&dirflg=w`
    : `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=walking`;
}

/** Named places of these OSM kinds around a point (Photon, free OSM data). */
export async function around([lng, lat]: LngLat, tags: string[], km: number, signal?: AbortSignal) {
  const params = new URLSearchParams({ lat: lat.toFixed(3), lon: lng.toFixed(3), radius: String(km), limit: '30' });
  for (const tag of tags) params.append('osm_tag', tag);
  const data = await getJson('https://photon.komoot.io/reverse?' + params, 8000, signal) as { features?: unknown[] };
  return (data.features ?? []).map(f => fromPhoton(f as Parameters<typeof fromPhoton>[0])).filter(p => !!p);
}
