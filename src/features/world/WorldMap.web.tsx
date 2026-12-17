import 'maplibre-gl/dist/maplibre-gl.css';
import { Map as MapLibre, Marker, setWorkerUrl, type GeoJSONSource, type MapGeoJSONFeature, type PointLike,
  type StyleSpecification } from 'maplibre-gl';
import { useEffect, useRef } from 'react';
import type { Category } from '@/types/adventure';
import { FRAMES, FRAME_W, dataUri, stripSvg } from './characters';
import { installIcons } from './map-icons';
import type { WorldMapProps } from './map-types';
import { facing, metres, sideBySide, type LngLat, type Pose } from './motion';
import { fromTile, tileRef, type Picked } from './places';
import type { Actor, Frame } from './stage';
import { worldStyle, worldTime } from './style';

// The bundled library cannot find its worker next to itself; scripts/copy-maplibre-worker.mjs serves it from the web root.
if (typeof location !== 'undefined') setWorkerUrl(new URL('/maplibre-gl-worker.js', location.origin).href);

const CSS = `
.tq-char{position:relative;width:${FRAME_W}px;height:78px;pointer-events:none;will-change:transform}
.tq-sprite{position:absolute;left:0;top:4px;width:${FRAME_W}px;height:60px;background-repeat:no-repeat;
 background-size:auto 60px;filter:drop-shadow(0 2px 0 rgba(91,74,94,.18))}
.tq-flip{position:absolute;inset:0;transform:scale(1.3);transform-origin:50% 88%}.tq-flip.left{transform:scale(-1.3,1.3)}
.tq-shadow{position:absolute;left:12px;top:56px;width:24px;height:7px;border-radius:50%;background:rgba(91,74,94,.22)}
.tq-name{position:absolute;left:50%;top:68px;transform:translateX(-50%);white-space:nowrap;
 font:700 10px/1.3 -apple-system,system-ui,sans-serif;color:#5B4A5E;background:#fff;border-radius:8px;
 padding:1px 6px;box-shadow:0 1px 0 rgba(91,74,94,.3)}
.tq-me .tq-name{background:#FFE08A}
.tq-heart{position:absolute;left:30px;top:0;font-size:14px;opacity:0}
.tq-joy .tq-heart{animation:tq-float 1.2s ease-out infinite}
.tq-joy .tq-heart.b{left:6px;animation-delay:.45s}
@keyframes tq-float{0%{opacity:0;transform:translateY(6px) scale(.6)}25%{opacity:1}
 100%{opacity:0;transform:translateY(-22px) scale(1.1)}}
${(Object.keys(FRAMES) as Pose[]).map(p => `@keyframes tq-${p}{to{background-position:-${FRAMES[p].count * FRAME_W}px 0}}
.tq-p-${p}{animation:tq-${p} ${FRAMES[p].ms}ms steps(${FRAMES[p].count}) ${p === 'arrive' ? '1 forwards' : 'infinite'}}`).join('\n')}
`;

type Puppet = { marker: Marker; root: HTMLDivElement; flip: HTMLDivElement; sprite: HTMLDivElement;
  name: HTMLDivElement; pose?: Pose; look?: string };

/** Accuracy circle as a polygon so it scales with zoom. */
function accuracyCircle(lat: number, lng: number, radius: number): GeoJSON.Feature {
  const r = Math.max(5, Math.min(radius, 3000));
  const ring: number[][] = [];
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    ring.push([lng + (r * Math.cos(a)) / (111320 * Math.cos(lat * Math.PI / 180)), lat + (r * Math.sin(a)) / 111320]);
  }
  return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring] } };
}

const featureCollection = (features: GeoJSON.Feature[]): GeoJSON.FeatureCollection => ({ type: 'FeatureCollection', features });
const line = (coords: LngLat[] | null): GeoJSON.FeatureCollection => featureCollection(coords && coords.length > 1
  ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords } }] : []);

function injectCss() {
  if (document.getElementById('tq-sprites')) return;
  const style = document.createElement('style');
  style.id = 'tq-sprites';
  style.textContent = CSS;
  document.head.appendChild(style);
}

function puppet(map: MapLibre, actor: Actor): Puppet {
  const root = document.createElement('div');
  root.className = 'tq-char' + (actor.me ? ' tq-me' : '');
  root.innerHTML = '<div class="tq-flip"><div class="tq-shadow"></div><div class="tq-sprite"></div>' +
    '<div class="tq-heart">💖</div><div class="tq-heart b">💗</div></div><div class="tq-name"></div>';
  const marker = new Marker({ element: root, anchor: 'bottom', pitchAlignment: 'viewport' })
    .setLngLat(actor.point).addTo(map);
  return { marker, root, flip: root.firstChild as HTMLDivElement,
    sprite: root.querySelector('.tq-sprite') as HTMLDivElement, name: root.querySelector('.tq-name') as HTMLDivElement };
}

function dress(p: Puppet, actor: Actor) {
  const look = JSON.stringify(actor.avatar) + actor.pose;
  if (p.look !== look) {
    p.sprite.style.backgroundImage = `url("${dataUri(stripSvg(actor.avatar, actor.pose))}")`;
    p.sprite.className = 'tq-sprite tq-p-' + actor.pose;
    p.root.classList.toggle('tq-joy', actor.pose === 'joy');
    p.look = look;
  }
  if (p.name.textContent !== actor.name) p.name.textContent = actor.name;
  p.flip.className = 'tq-flip ' + facing(actor.heading);
}

export default function WorldMap(props: WorldMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibre | null>(null);
  const ready = useRef(false);
  const latest = useRef(props);
  useEffect(() => { latest.current = props; });

  // Create the map once; everything else updates it imperatively.
  useEffect(() => {
    if (!container.current) return;
    injectCss();
    const map = new MapLibre({
      container: container.current, style: worldStyle(worldTime()) as StyleSpecification,
      center: latest.current.home, zoom: 15.6, pitch: 42, bearing: -12, maxPitch: 60,
      // Attribution is shown in the sheet header (World.tsx) so the sheet never covers it.
      attributionControl: false,
    });
    mapRef.current = map;
    installIcons(map);
    const puppets = new Map<string, Puppet>();
    let route: LngLat[] | null = null;
    let frames = 0;

    map.on('load', () => {
      map.addSource('saved', { type: 'geojson', data: featureCollection([]) });
      map.addSource('results', { type: 'geojson', data: featureCollection([]) });
      map.addSource('route', { type: 'geojson', data: line(null) });
      map.addSource('route-done', { type: 'geojson', data: line(null) });
      map.addSource('me', { type: 'geojson', data: featureCollection([]) });
      map.addLayer({ id: 'me-accuracy', type: 'fill', source: 'me', filter: ['==', ['geometry-type'], 'Polygon'],
        paint: { 'fill-color': '#6FA8D0', 'fill-opacity': 0.16 } });
      map.addLayer({ id: 'me-accuracy-edge', type: 'line', source: 'me', filter: ['==', ['geometry-type'], 'Polygon'],
        paint: { 'line-color': '#6FA8D0', 'line-width': 1.5, 'line-opacity': 0.6 } });
      map.addLayer({ id: 'me-dot', type: 'circle', source: 'me', filter: ['==', ['geometry-type'], 'Point'],
        paint: { 'circle-radius': 7, 'circle-color': '#3D8BD9', 'circle-stroke-color': '#FFFFFF', 'circle-stroke-width': 3,
          'circle-pitch-alignment': 'map' } });
      map.addLayer({ id: 'route-casing', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#FFFFFF', 'line-width': 9, 'line-opacity': 0.9 } });
      map.addLayer({ id: 'route-line', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#FFB3C6', 'line-width': 5, 'line-dasharray': [1.2, 1.4] } });
      map.addLayer({ id: 'route-walked', type: 'line', source: 'route-done', layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#FF6B8B', 'line-width': 5 } });
      map.addLayer({ id: 'saved-halo', type: 'circle', source: 'saved', filter: ['==', ['get', 'selected'], true],
        paint: { 'circle-radius': 28, 'circle-color': 'rgba(255,209,102,0.35)', 'circle-stroke-color': '#FFD166',
          'circle-stroke-width': 3, 'circle-translate': [0, -18] } });
      map.addLayer({ id: 'results-pins', type: 'symbol', source: 'results',
        layout: { 'icon-image': 'search-pin', 'icon-allow-overlap': true, 'text-field': ['get', 'name'],
          'text-font': ['Noto Sans Bold'], 'text-size': 11, 'text-offset': [0, 1.4], 'text-anchor': 'top', 'text-optional': true },
        paint: { 'text-color': '#6A55C2', 'text-halo-color': '#FFFFFF', 'text-halo-width': 1.8 } });
      map.addLayer({ id: 'saved-pins', type: 'symbol', source: 'saved',
        layout: { 'icon-image': ['concat', 'pin-', ['get', 'category'], ['case', ['get', 'visited'], '-done', '']],
          'icon-anchor': 'bottom', 'icon-allow-overlap': true, 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Bold'],
          'text-size': 12, 'text-anchor': 'top', 'text-offset': [0, 0.3], 'text-optional': true,
          'symbol-sort-key': ['case', ['get', 'selected'], 1, 0] },
        paint: { 'text-color': '#5B4A5E', 'text-halo-color': '#FFFFFF', 'text-halo-width': 2 } });
      // Open quests show "!", places whose quests are all done show a green check.
      map.addLayer({ id: 'saved-quests', type: 'symbol', source: 'saved',
        filter: ['any', ['>', ['get', 'quests'], 0], ['>', ['get', 'done'], 0]],
        layout: { 'icon-image': ['case', ['>', ['get', 'quests'], 0], 'quest-mark', 'quest-done'],
          'icon-anchor': 'bottom', 'icon-offset': [17, -40], 'icon-allow-overlap': true } });
      ready.current = true;
      sync();
    });

    const pick = (layers: string[], point: PointLike): MapGeoJSONFeature | undefined =>
      map.queryRenderedFeatures(point, { layers: layers.filter(id => map.getLayer(id)) })[0];
    map.on('click', e => {
      const p = latest.current;
      const saved = pick(['saved-pins', 'saved-quests'], e.point);
      if (saved) return p.onPickSaved(String(saved.properties.id));
      const result = pick(['results-pins'], e.point);
      if (result) return p.onPickPlace(JSON.parse(String(result.properties.raw)) as Picked);
      const poi = pick(['poi'], e.point);
      if (poi && poi.geometry.type === 'Point') {
        const [lng, lat] = poi.geometry.coordinates as LngLat;
        const props = poi.properties;
        const label = String(props['name:ko'] ?? props.name ?? '').trim();
        if (label) return p.onPickPlace({ name: label.slice(0, 80), category: fromTile(props.class, props.subclass) as Category,
          lat, lng, osm_ref: tileRef(poi.id, label, lat, lng) });
      }
      p.onPickPoint(e.lngLat.lat, e.lngLat.lng);
    });
    for (const layer of ['saved-pins', 'results-pins', 'poi', 'saved-quests']) {
      map.on('mouseenter', layer, () => { map.getCanvas().style.cursor = 'pointer'; });
      map.on('mouseleave', layer, () => { map.getCanvas().style.cursor = ''; });
    }
    map.on('dragstart', () => latest.current.onFollowChange(false));
    map.on('moveend', () => { const c = map.getCenter(); latest.current.onMove([c.lng, c.lat]); });

    const draw = (frame: Frame) => {
      const seen = new Set<string>();
      frame.actors.forEach(actor => {
        seen.add(actor.id);
        const p = puppets.get(actor.id) ?? puppet(map, actor);
        puppets.set(actor.id, p);
        dress(p, actor);
        // Characters standing close together share the spot side by side.
        const near = frame.actors.filter(o => metres(o.point, actor.point) < 25).map(o => o.id).sort();
        const [dx, dy] = sideBySide(actor.heading, near.indexOf(actor.id), near.length);
        p.marker.setLngLat(actor.point).setOffset([dx, 14 + dy]);
      });
      for (const [id, p] of puppets) if (!seen.has(id)) { p.marker.remove(); puppets.delete(id); }
      if (!ready.current) return;
      if (frame.route !== route) {
        route = frame.route;
        (map.getSource('route') as GeoJSONSource).setData(line(route));
        if (!route) (map.getSource('route-done') as GeoJSONSource).setData(line(null));
      }
      if (frame.done && frames++ % 3 === 0) (map.getSource('route-done') as GeoJSONSource).setData(line(frame.done));
      if (latest.current.follow && frame.leader && (latest.current.stage.busy || frame.actors.some(a => a.mode === 'gps'))) {
        const c = map.getCenter();
        const [lng, lat] = frame.leader;
        map.jumpTo({ center: [c.lng + (lng - c.lng) * 0.12, c.lat + (lat - c.lat) * 0.12] });
      }
    };
    const unsubscribe = latest.current.stage.subscribe(draw);
    const stopCamera = latest.current.stage.onCamera(({ center, zoom }) =>
      map.flyTo({ center, zoom: zoom ?? Math.max(map.getZoom(), 16), duration: 900, essential: true }));
    return () => {
      unsubscribe();
      stopCamera();
      ready.current = false;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  function sync() {
    const map = mapRef.current;
    if (!map || !ready.current) return;
    const p = latest.current;
    (map.getSource('saved') as GeoJSONSource).setData(featureCollection(p.places.map(place => ({
      type: 'Feature', geometry: { type: 'Point', coordinates: [place.lng, place.lat] },
      properties: { ...place, selected: place.id === p.selected },
    }))));
    (map.getSource('results') as GeoJSONSource).setData(featureCollection(p.results.map(r => ({
      type: 'Feature', geometry: { type: 'Point', coordinates: [r.lng, r.lat] },
      properties: { name: r.name, raw: JSON.stringify(r) },
    }))));
    const fix = p.gps;
    (map.getSource('me') as GeoJSONSource).setData(featureCollection(fix ? [
      accuracyCircle(fix.latitude, fix.longitude, fix.accuracy ?? 30),
      { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [fix.longitude, fix.latitude] } },
    ] : []));
  }
  useEffect(sync, [props.places, props.results, props.selected, props.gps]);

  useEffect(() => {
    const map = mapRef.current;
    const leader = props.stage.frame().leader;
    if (map && props.follow && leader && metres(leader, [map.getCenter().lng, map.getCenter().lat]) > 5) {
      map.easeTo({ center: leader, duration: 600 });
    }
  }, [props.follow, props.stage]);

  return <div ref={container} style={{ position: 'absolute', inset: 0, background: '#F8F1E2' }} />;
}
