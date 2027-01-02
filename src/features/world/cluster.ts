import Supercluster from 'supercluster';
import type { MapPlace } from './map-types';

// Pins that would overlap become one numbered bubble (supercluster, ISC), as MapLibre does by itself on the web with
// the same settings. People and characters are never given to it.
const RADIUS = 44, TILE = 512, CLOSE = 14;
export type Region = { latitude: number; longitude: number; latitudeDelta: number; longitudeDelta: number };
export type Bubble = { id: number; count: number; lat: number; lng: number; zoom: number };

/** The map zoom (as MapLibre counts it) that a region of this width on screen shows. */
export const zoomOf = (region: Region, width: number) => Math.log2(width * 360 / (region.longitudeDelta * TILE));

/** The selected place, the next stop and the 묵을곳 always stand on their own. */
export function indexPins(places: MapPlace[], selected: string | null) {
  const alone = places.filter(p => p.id === selected || p.stay || p.stop?.next);
  const index = new Supercluster<{ place: MapPlace }>({ radius: RADIUS, extent: TILE, maxZoom: CLOSE });
  index.load(places.filter(p => !alone.includes(p)).map(place => ({ type: 'Feature', properties: { place },
    geometry: { type: 'Point', coordinates: [place.lng, place.lat] } })));
  return { index, alone };
}

/** What to draw for this part of the map: a margin of half a screen, so nothing pops in while dragging. */
export function visiblePins({ index, alone }: ReturnType<typeof indexPins>, region: Region, width: number) {
  const { latitude, longitude, latitudeDelta, longitudeDelta } = region;
  const box: [number, number, number, number] = [longitude - longitudeDelta, latitude - latitudeDelta, longitude + longitudeDelta, latitude + latitudeDelta];
  const pins = [...alone], bubbles: Bubble[] = [];
  for (const f of index.getClusters(box, Math.max(0, Math.floor(zoomOf(region, width))))) {
    const [lng, lat] = f.geometry.coordinates as [number, number];
    if ('cluster' in f.properties) {
      const id = f.properties.cluster_id;
      bubbles.push({ id, count: f.properties.point_count, lat, lng, zoom: index.getClusterExpansionZoom(id) });
    } else pins.push(f.properties.place);
  }
  return { pins, bubbles };
}
