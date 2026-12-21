// Pastel "world map" style for MapLibre over OpenFreeMap (OpenMapTiles schema, OSM data).
// Icons named here are drawn at runtime by the missing-image resolver (see map-icons.ts).
// To tweak colours in Maputnik, run copy(JSON.stringify(__tripquest.style())) in the dev
// browser console and open the JSON there; icons will show as missing outside the app.
import { tilePoiClasses } from './places';

// Korean first, then the romanised name: kanji or other local scripts only when nothing else exists.
const name = ['coalesce', ['get', 'name:ko'], ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']];
export const poiCategory = ['match', ['get', 'class'],
  ['restaurant', 'fast_food', 'food_court', 'bar', 'beer', 'pub'], 'food',
  ['cafe', 'ice_cream', 'bakery'], 'cafe',
  ['attraction', 'museum', 'castle', 'monument', 'art_gallery', 'zoo', 'theatre', 'place_of_worship',
    'viewpoint', 'aquarium', 'theme_park', 'park'], 'sight',
  'shop'];

/** Warm paper map: quiet ground and blocks so pins, routes and the couple stay the loudest things. */
const day = {
  bg: '#FBF4EA', residential: '#F6EDE1', busy: '#FBE9E2', wood: '#CDE7C1', grass: '#DDEFD3', park: '#D2EBC6',
  water: '#BFE5DE', shore: '#9AD3C8', waterway: '#AEDDD5', path: '#E6D1AE', casing: '#E8DACA',
  highway: '#FFD99E', primary: '#FFEBC9', street: '#FFFFFF', rail: '#D6CFDF', flat: '#F0E3D4', flatEdge: '#E1D0BD',
  blocks: ['#F3E3D3', '#F6E8CC', '#E4EDEE', '#EFE3DC', '#E3EEDD'], blockOpacity: 0.92,
  waterText: '#3E8E81', waterHalo: '#E8F6F3', roadText: '#7A6B5F', halo: '#FFFFFF', poiText: '#4A4C57',
  placeText: '#4A4C57', placeHalo: '#FFF9F1', treeOpacity: 0.85,
};
/** Evening: a soft twilight rather than a dark mode, so labels and pins stay readable. */
const night: typeof day = {
  bg: '#474B66', residential: '#4E5270', busy: '#56506F', wood: '#46685F', grass: '#4B6B63', park: '#476C60',
  water: '#3F6589', shore: '#5A82A8', waterway: '#4C7399', path: '#7D7598', casing: '#3D405A',
  highway: '#F4C67F', primary: '#EAD49A', street: '#7F84A8', rail: '#8B80AE', flat: '#555A78', flatEdge: '#474B68',
  blocks: ['#6E6A8E', '#7C7468', '#5F7B98', '#706A98', '#5F8279'], blockOpacity: 0.88,
  waterText: '#CFE2F7', waterHalo: '#3F6589', roadText: '#E3E0F2', halo: '#474B66', poiText: '#F5F1FF',
  placeText: '#FFE7AE', placeHalo: '#474B66', treeOpacity: 0.5,
};
export type WorldTime = 'day' | 'night';
/** Evening runs 19:00 to 06:00 local time. */
export const worldTime = (hour = new Date().getHours()): WorldTime => hour >= 19 || hour < 6 ? 'night' : 'day';

export function worldStyle(time: WorldTime = 'day') {
  const c = time === 'night' ? night : day;
  return {
    version: 8,
    name: 'TripQuest pastel world (' + time + ')',
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: { osm: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' } },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': c.bg } },
      { id: 'land-residential', type: 'fill', source: 'osm', 'source-layer': 'landuse',
        filter: ['in', ['get', 'class'], ['literal', ['residential', 'suburb', 'neighbourhood']]],
        paint: { 'fill-color': c.residential } },
      { id: 'land-busy', type: 'fill', source: 'osm', 'source-layer': 'landuse',
        filter: ['in', ['get', 'class'], ['literal', ['commercial', 'retail']]],
        paint: { 'fill-color': c.busy } },
      { id: 'land-green', type: 'fill', source: 'osm', 'source-layer': 'landcover',
        filter: ['in', ['get', 'class'], ['literal', ['grass', 'wood', 'farmland', 'wetland']]],
        paint: { 'fill-color': ['match', ['get', 'class'], 'wood', c.wood, c.grass] } },
      { id: 'park', type: 'fill', source: 'osm', 'source-layer': 'park',
        paint: { 'fill-color': c.park } },
      { id: 'forest-trees', type: 'fill', source: 'osm', 'source-layer': 'landcover', minzoom: 13,
        filter: ['==', ['get', 'class'], 'wood'], paint: { 'fill-pattern': 'tree-tile', 'fill-opacity': c.treeOpacity } },
      { id: 'park-trees', type: 'fill', source: 'osm', 'source-layer': 'park', minzoom: 13,
        paint: { 'fill-pattern': 'tree-tile', 'fill-opacity': c.treeOpacity } },
      { id: 'water', type: 'fill', source: 'osm', 'source-layer': 'water',
        paint: { 'fill-color': c.water } },
      { id: 'water-shore', type: 'line', source: 'osm', 'source-layer': 'water', minzoom: 12,
        paint: { 'line-color': c.shore, 'line-width': 2, 'line-blur': 1 } },
      { id: 'waterway', type: 'line', source: 'osm', 'source-layer': 'waterway',
        paint: { 'line-color': c.waterway, 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 1, 17, 5] } },
      { id: 'path', type: 'line', source: 'osm', 'source-layer': 'transportation', minzoom: 14,
        filter: ['in', ['get', 'class'], ['literal', ['path', 'track']]],
        paint: { 'line-color': c.path, 'line-width': 2.2, 'line-dasharray': [1.5, 1.2] } },
      { id: 'road-casing', type: 'line', source: 'osm', 'source-layer': 'transportation',
        filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service']]],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': c.casing, 'line-width': ['interpolate', ['exponential', 1.6], ['zoom'],
          10, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], 2.5, 0.6],
          18, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], 30, ['secondary', 'tertiary'], 24, 16]] } },
      { id: 'road', type: 'line', source: 'osm', 'source-layer': 'transportation',
        filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service']]],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': ['match', ['get', 'class'], ['motorway', 'trunk'], c.highway, 'primary', c.primary, c.street],
          'line-width': ['interpolate', ['exponential', 1.6], ['zoom'],
            10, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], 1.6, 0.3],
            18, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], 26, ['secondary', 'tertiary'], 20, 12]] } },
      { id: 'rail', type: 'line', source: 'osm', 'source-layer': 'transportation', minzoom: 12,
        filter: ['==', ['get', 'class'], 'rail'],
        paint: { 'line-color': c.rail, 'line-width': 2.5, 'line-dasharray': [2, 2] } },
      { id: 'building-flat', type: 'fill', source: 'osm', 'source-layer': 'building', minzoom: 13, maxzoom: 15,
        paint: { 'fill-color': c.flat, 'fill-outline-color': c.flatEdge } },
      { id: 'building-toy', type: 'fill-extrusion', source: 'osm', 'source-layer': 'building', minzoom: 15,
        filter: ['!=', ['get', 'hide_3d'], true],
        paint: {
          'fill-extrusion-color': ['match', ['%', ['round', ['to-number', ['get', 'render_height'], 6]], 5],
            0, c.blocks[0]!, 1, c.blocks[1]!, 2, c.blocks[2]!, 3, c.blocks[3]!, c.blocks[4]!],
          // Squash real heights so towers read as toy blocks.
          'fill-extrusion-height': ['min', 40, ['*', 0.55, ['to-number', ['get', 'render_height'], 6]]],
          'fill-extrusion-base': ['min', 39, ['*', 0.55, ['to-number', ['get', 'render_min_height'], 0]]],
          'fill-extrusion-opacity': c.blockOpacity,
        } },
      { id: 'water-label', type: 'symbol', source: 'osm', 'source-layer': 'water_name',
        layout: { 'text-field': name, 'text-font': ['Noto Sans Italic'], 'text-size': 12 },
        paint: { 'text-color': c.waterText, 'text-halo-color': c.waterHalo, 'text-halo-width': 1.5 } },
      // Only main streets are named; alley names crowd the screen without helping anyone walk.
      { id: 'road-label', type: 'symbol', source: 'osm', 'source-layer': 'transportation_name', minzoom: 16,
        filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary']]],
        layout: { 'symbol-placement': 'line', 'text-field': name, 'text-font': ['Noto Sans Regular'], 'text-size': 11 },
        paint: { 'text-color': c.roadText, 'text-halo-color': c.halo, 'text-halo-width': 1.6 } },
      // Background places stay small and faint so the couple's own pins are what stands out.
      // Few and prominent at street level; shops (mostly convenience stores) only when zoomed right in.
      // Filters see the tile's whole zoom level, so thresholds are integers.
      { id: 'poi', type: 'symbol', source: 'osm', 'source-layer': 'poi', minzoom: 15.5,
        filter: ['all', ['in', ['get', 'class'], ['literal', tilePoiClasses]],
          ['<=', ['to-number', ['get', 'rank'], 99], ['step', ['zoom'], 3, 16, 6, 17, 16, 18, 99]],
          ['any', ['!=', poiCategory, 'shop'], ['>=', ['zoom'], 18]]],
        layout: {
          'icon-image': ['concat', 'poi-', poiCategory], 'icon-size': ['interpolate', ['linear'], ['zoom'], 15.5, 0.6, 18, 0.85],
          'icon-allow-overlap': false, 'icon-padding': 14,
          'text-field': ['step', ['zoom'], '', 17, name], 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'text-offset': [0, 1.2],
          'text-anchor': 'top', 'text-optional': true, 'text-max-width': 7, 'symbol-sort-key': ['get', 'rank'],
        },
        paint: { 'icon-opacity': 0.75, 'text-color': c.poiText, 'text-halo-color': c.halo, 'text-halo-width': 1.6,
          'text-opacity': 0.85 } },
      { id: 'place-label', type: 'symbol', source: 'osm', 'source-layer': 'place',
        // City and district names orient at a distance; block names ("…2丁目") only add noise up close.
        filter: ['any', ['in', ['get', 'class'], ['literal', ['city', 'town', 'village']]],
          ['all', ['==', ['get', 'class'], 'suburb'], ['<', ['zoom'], 16]],
          ['all', ['in', ['get', 'class'], ['literal', ['quarter', 'neighbourhood']]], ['<', ['zoom'], 15]]],
        layout: { 'text-field': name, 'text-font': ['Noto Sans Bold'], 'text-max-width': 8,
          'text-size': ['match', ['get', 'class'], ['city', 'town'], 18, 13], 'text-letter-spacing': 0.05 },
        paint: { 'text-color': c.placeText, 'text-halo-color': c.placeHalo, 'text-halo-width': 2.2 } },
    ],
  };
}
