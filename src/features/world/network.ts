import { metres, straight, type LngLat } from './motion';
import { fromPhoton, type Picked } from './places';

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

/** Place search on OpenStreetMap data via Photon, biased toward the current map centre. */
export async function searchPlaces(query: string, near: LngLat | null, signal?: AbortSignal) {
  const params = new URLSearchParams({ q: query.trim().slice(0, 100), limit: '12' });
  if (near) { params.set('lon', near[0].toFixed(5)); params.set('lat', near[1].toFixed(5)); }
  const data = await getJson('https://photon.komoot.io/api/?' + params, 8000, signal) as { features?: unknown[] };
  const seen = new Set<string>();
  const results: (Picked & { address: string })[] = [];
  for (const feature of data.features ?? []) {
    const row = fromPhoton(feature as Parameters<typeof fromPhoton>[0]);
    if (!row) continue;
    const key = row.osm_ref ?? row.name + row.lat;
    if (seen.has(key)) continue;
    seen.add(key);
    results.push(row);
  }
  return results;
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

/** Opens turn-by-turn directions in the phone's map app (Apple Maps on iOS, Google Maps elsewhere). */
export function directionsUrl(lat: number, lng: number, name: string, ios: boolean) {
  const q = encodeURIComponent(name);
  return ios ? `https://maps.apple.com/?daddr=${lat},${lng}&q=${q}&dirflg=w`
    : `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=walking`;
}
