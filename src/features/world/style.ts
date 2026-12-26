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
  'lodging', 'stay',
  'shop'];

/**
 * Which background places are on the map and can be tapped. Tiles rank a dense city's places from 1 to 600 and more, so
 * the limits rise with zoom; icons never overlap, which keeps the count per screen modest. While someone chooses a
 * place (`picking`) more of them show, and choosing a 묵을곳 shows lodging only.
 */
export type Picking = 'stay' | 'quest' | null;
const bigShops = ['electronics', 'department_store', 'mall', 'variety_store', 'toys', 'books', 'cosmetics'];
export function poiFilter(picking: Picking) {
  if (picking === 'stay') return ['==', ['get', 'class'], 'lodging'];
  const rank = picking ? ['step', ['zoom'], 40, 16, 200, 17, 9999] : ['step', ['zoom'], 12, 16, 90, 17, 9999];
  return ['all', ['in', ['get', 'class'], ['literal', tilePoiClasses]], ['<=', ['to-number', ['get', 'rank'], 9999], rank],
    // Small shops (mostly convenience stores) wait for street level; the ones people travel for show earlier.
    ['any', ['!=', poiCategory, 'shop'], ['>=', ['zoom'], 18], ['all', ['>=', ['zoom'], 16], ['in', ['get', 'subclass'], ['literal', bigShops]]],
      ['all', ['>=', ['zoom'], 17], ['!=', ['get', 'subclass'], 'convenience']]]];
}
export const poiSize = (picking: Picking) => ['interpolate', ['linear'], ['zoom'], 14, picking ? 0.7 : 0.6, 18, picking ? 1 : 0.9];

/** Cream journal map: quiet ground, soft greens and pale roads so pins, routes and the characters stay the loudest things. */
const day = {
  bg: '#F6F0E2', residential: '#F3EBDB', busy: '#F7E8DC', wood: '#C9E5BD', grass: '#D7EDCB', park: '#CBE6BE',
  water: '#B5DFD9', shore: '#97CFC5', waterway: '#A9D9D1', path: '#E2CFAE', casing: '#E6D9C5',
  highway: '#FFE0A8', primary: '#FFF0D2', street: '#FFFFFF', rail: '#D4D0C8', flat: '#EFE4D3', flatEdge: '#E1D3BE',
  blocks: ['#F1E4CF', '#F4E9D9', '#E5EEE3', '#EFE6DA', '#E9EBDD'], blockOpacity: 0.9,
  waterText: '#3D8579', waterHalo: '#E6F4F1', roadText: '#7D7264', halo: '#FFFFFF', poiText: '#4E5A54',
  placeText: '#4E5A54', placeHalo: '#FFFAF2', treeOpacity: 0.8,
};
/** Evening: a deep forest dusk (no purple) with warm road light, so the cream cards and characters still pop. */
const night: typeof day = {
  bg: '#3A4C46', residential: '#3F524B', busy: '#44554E', wood: '#3A6252', grass: '#3F6656', park: '#3D6454',
  water: '#335B69', shore: '#4A7686', waterway: '#3E6878', path: '#6A7D71', casing: '#33443E',
  highway: '#E9C27C', primary: '#D2BC92', street: '#5C7068', rail: '#6B7A74', flat: '#475A53', flatEdge: '#40524B',
  blocks: ['#4C5F57', '#52615A', '#4A5D58', '#505C53', '#4E605A'], blockOpacity: 0.62,
  waterText: '#CBE6EC', waterHalo: '#335B69', roadText: '#E3EAE5', halo: '#3A4C46', poiText: '#F4F1EA',
  placeText: '#FFE3B0', placeHalo: '#3A4C46', treeOpacity: 0.4,
};
export type WorldTime = 'day' | 'night';
/** Evening runs 19:00 to 06:00 local time. */
export const worldTime = (hour = new Date().getHours()): WorldTime => {
  // Web previews can pin the look with ?time=day or ?time=night (design review and screenshots).
  const pinned = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('time') : null;
  if (pinned === 'day' || pinned === 'night') return pinned;
  return hour >= 19 || hour < 6 ? 'night' : 'day';
};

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
          // Squash real heights so towers read as low toy blocks that never hide the characters.
          'fill-extrusion-height': ['min', 24, ['*', 0.36, ['to-number', ['get', 'render_height'], 6]]],
          'fill-extrusion-base': ['min', 23, ['*', 0.36, ['to-number', ['get', 'render_min_height'], 0]]],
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
      // Filters see the tile's whole zoom level, so thresholds are integers (see poiFilter).
      // Names sit in a layer below the icons: MapLibre places upper layers first, so a long name never pushes out the icon of
      // the place next door (the Glico sign used to vanish behind the bridge's label).
      { id: 'poi-label', type: 'symbol', source: 'osm', 'source-layer': 'poi', minzoom: 17, filter: poiFilter(null),
        layout: { 'text-field': name, 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'text-offset': [0, 1.2], 'text-anchor': 'top',
          'text-max-width': 7, 'symbol-sort-key': ['get', 'rank'] },
        paint: { 'text-color': c.poiText, 'text-halo-color': c.halo, 'text-halo-width': 1.6, 'text-opacity': 0.9 } },
      { id: 'poi', type: 'symbol', source: 'osm', 'source-layer': 'poi', minzoom: 15,
        filter: poiFilter(null),
        layout: { 'icon-image': ['concat', 'poi-', poiCategory], 'icon-size': poiSize(null), 'icon-allow-overlap': false, 'icon-padding': 3,
          'symbol-sort-key': ['get', 'rank'] },
        paint: { 'icon-opacity': 0.9 } },
      { id: 'place-label', type: 'symbol', source: 'osm', 'source-layer': 'place',
        // City and district names orient at a distance; block names ("…2丁目") only add noise up close.
        filter: ['any', ['all', ['in', ['get', 'class'], ['literal', ['city', 'town', 'village']]], ['<', ['zoom'], 15]],
          ['all', ['==', ['get', 'class'], 'suburb'], ['<', ['zoom'], 16]],
          ['all', ['in', ['get', 'class'], ['literal', ['quarter', 'neighbourhood']]], ['<', ['zoom'], 15]]],
        layout: { 'text-field': name, 'text-font': ['Noto Sans Bold'], 'text-max-width': 8,
          'text-size': ['match', ['get', 'class'], ['city', 'town'], 16, 12], 'text-letter-spacing': 0.04 },
        paint: { 'text-color': c.placeText, 'text-halo-color': c.placeHalo, 'text-halo-width': 2.2 } },
    ],
  };
}
