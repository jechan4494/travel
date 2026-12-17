// Pastel "world map" style for MapLibre over OpenFreeMap (OpenMapTiles schema, OSM data).
// Icons named here are drawn at runtime by the missing-image resolver (see map-icons.ts).
// To tweak colours in Maputnik, run copy(JSON.stringify(__tripquest.style())) in the dev
// browser console and open the JSON there; icons will show as missing outside the app.
import { tilePoiClasses } from './places';

const name = ['coalesce', ['get', 'name:ko'], ['get', 'name']];
export const poiCategory = ['match', ['get', 'class'],
  ['restaurant', 'fast_food', 'food_court', 'bar', 'beer', 'pub'], 'food',
  ['cafe', 'ice_cream', 'bakery'], 'cafe',
  ['attraction', 'museum', 'castle', 'monument', 'art_gallery', 'zoo', 'theatre', 'place_of_worship',
    'viewpoint', 'aquarium', 'theme_park', 'park'], 'sight',
  'shop'];

const day = {
  bg: '#F8F1E2', residential: '#F3E9D8', busy: '#FCE5E3', wood: '#BFE3B0', grass: '#D6EECB', park: '#CBEBBE',
  water: '#BEE3F4', shore: '#9FD3EC', waterway: '#AEDBF0', path: '#E9CFA4', casing: '#E6D6C0',
  highway: '#FFD8A8', primary: '#FFEBC2', street: '#FFFFFF', rail: '#D7C8EA', flat: '#F2D9C9', flatEdge: '#E4C4B0',
  blocks: ['#FBD3C6', '#F9E4AE', '#CFE6F5', '#E3D5F5', '#D7EFD9'], blockOpacity: 0.94,
  waterText: '#5E9CC0', waterHalo: '#EAF6FC', roadText: '#9A8574', halo: '#FFFFFF', poiText: '#6B5A6E',
  placeText: '#7A5C82', placeHalo: '#FFF8EE', treeOpacity: 0.9,
};
/** Evening world: dusky lilac ground, lamp-lit main roads and softly glowing blocks. */
const night: typeof day = {
  bg: '#2E2F4F', residential: '#35375C', busy: '#40385E', wood: '#2E4C4A', grass: '#33524E', park: '#30544B',
  water: '#2F4F7E', shore: '#4A6FA5', waterway: '#3D5F92', path: '#6C6390', casing: '#25264A',
  highway: '#F2C27B', primary: '#E8CF8E', street: '#6E6E9E', rail: '#7D6FA8', flat: '#4A4670', flatEdge: '#3A3760',
  blocks: ['#7E6A9E', '#8C7A6E', '#5E7FA6', '#7A6AA8', '#5F8A7E'], blockOpacity: 0.9,
  waterText: '#A9C8F0', waterHalo: '#2F4F7E', roadText: '#D8D2F0', halo: '#2E2F4F', poiText: '#EDE6FF',
  placeText: '#FFE6A8', placeHalo: '#2E2F4F', treeOpacity: 0.55,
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
      { id: 'road-label', type: 'symbol', source: 'osm', 'source-layer': 'transportation_name', minzoom: 15,
        layout: { 'symbol-placement': 'line', 'text-field': name, 'text-font': ['Noto Sans Regular'], 'text-size': 11 },
        paint: { 'text-color': c.roadText, 'text-halo-color': c.halo, 'text-halo-width': 1.6 } },
      // Only the more prominent places at street level; everything from zoom 17 up.
      { id: 'poi', type: 'symbol', source: 'osm', 'source-layer': 'poi', minzoom: 15,
        filter: ['all', ['in', ['get', 'class'], ['literal', tilePoiClasses]],
          ['<=', ['to-number', ['get', 'rank'], 99], ['step', ['zoom'], 6, 16, 14, 17, 99]]],
        layout: {
          'icon-image': ['concat', 'poi-', poiCategory], 'icon-size': ['interpolate', ['linear'], ['zoom'], 15, 0.75, 18, 1],
          'icon-allow-overlap': false, 'icon-padding': 6,
          'text-field': ['step', ['zoom'], '', 16.5, name], 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'text-offset': [0, 1.3],
          'text-anchor': 'top', 'text-optional': true, 'symbol-sort-key': ['get', 'rank'],
        },
        paint: { 'text-color': c.poiText, 'text-halo-color': c.halo, 'text-halo-width': 1.6 } },
      { id: 'place-label', type: 'symbol', source: 'osm', 'source-layer': 'place',
        filter: ['in', ['get', 'class'], ['literal', ['city', 'town', 'suburb', 'quarter', 'neighbourhood', 'village']]],
        layout: { 'text-field': name, 'text-font': ['Noto Sans Bold'],
          'text-size': ['match', ['get', 'class'], ['city', 'town'], 18, 13], 'text-letter-spacing': 0.05 },
        paint: { 'text-color': c.placeText, 'text-halo-color': c.placeHalo, 'text-halo-width': 2.2 } },
    ],
  };
}
