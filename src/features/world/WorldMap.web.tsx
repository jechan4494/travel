import 'maplibre-gl/dist/maplibre-gl.css';
import { Map as MapLibre, setWorkerUrl, type ExpressionSpecification, type GeoJSONSource, type MapGeoJSONFeature, type PointLike,
  type FilterSpecification, type StyleSpecification } from 'maplibre-gl';
import { useEffect, useRef } from 'react';
import type { Category } from '@/types/adventure';
import { installIcons, picturePin, stopIcon } from './map-icons';
import { edgePoint } from './quest-flow';
import { distanceLabel } from './quests';
import { Puppet, glowMarker, injectPuppetCss, puppetScale, sparkMarker, twinkleMarker } from './map-puppets';
import type { WorldMapProps } from './map-types';
import { metres, type LngLat } from './motion';
import { fromTile, tileRef, type Picked } from './places';
import type { Frame } from './stage';
import { poiFilter, poiSize, worldStyle, worldTime } from './style';

// The bundled library cannot find its worker next to itself; scripts/copy-maplibre-worker.mjs serves it from the web root.
if (typeof location !== 'undefined') setWorkerUrl(new URL('/maplibre-gl-worker.js', location.origin).href);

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

/** Saved-place layers draw single places only; clusters have their own bubble. */
const single: ExpressionSpecification = ['!', ['has', 'point_count']];
/** Pins shrink as the map zooms out, so a whole day's plan stays readable from above. */
const pinSize: ExpressionSpecification = ['interpolate', ['linear'], ['zoom'], 12, 0.6, 15, 0.82, 16.5, 1];
const featureCollection = (features: GeoJSON.Feature[]): GeoJSON.FeatureCollection => ({ type: 'FeatureCollection', features });
const line = (coords: LngLat[] | null): GeoJSON.FeatureCollection => featureCollection(coords && coords.length > 1
  ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords } }] : []);

export default function WorldMap(props: WorldMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibre | null>(null);
  const ready = useRef(false);
  const arrowRef = useRef<() => void>(() => {});
  const latest = useRef(props);
  useEffect(() => { latest.current = props; });

  // Create the map once; everything else updates it imperatively.
  useEffect(() => {
    if (!container.current) return;
    injectPuppetCss();
    const map = new MapLibre({
      container: container.current, style: worldStyle(worldTime()) as StyleSpecification,
      center: latest.current.home, zoom: 15.8, pitch: 24, bearing: -6, maxPitch: 55,
      // Attribution is shown in the sheet header (World.tsx) so the sheet never covers it.
      attributionControl: false,
    });
    mapRef.current = map;
    if (__DEV__) (globalThis as { __tripquestMap?: unknown }).__tripquestMap = map;
    installIcons(map);
    const puppets = new Map<string, Puppet>();
    const glows: ReturnType<typeof glowMarker>[] = [];
    let glowKey = '';
    const sparks = new Map<number, ReturnType<typeof sparkMarker>>(), twinkles: ReturnType<typeof twinkleMarker>[] = [];
    let twinkleKey = '';
    const scaleChars = () => container.current?.style.setProperty('--tq-s', puppetScale(map.getZoom()).toFixed(3));
    scaleChars();
    map.on('zoom', scaleChars);
    let route: LngLat[] | null = null;
    let guide: LngLat[] | null = null;
    let trail: LngLat[] | null = null;
    let frames = 0;
    let followedAt = 0;

    map.on('load', () => {
      latest.current.onReady?.();
      // Nearby places merge into one numbered bubble when zoomed out; each opens on its own from street level (zoom 15).
      map.addSource('saved', { type: 'geojson', data: featureCollection([]), cluster: true, clusterRadius: 44, clusterMaxZoom: 14 });
      map.addSource('next', { type: 'geojson', data: featureCollection([]) });
      map.addSource('draft', { type: 'geojson', data: featureCollection([]) });
      map.addSource('results', { type: 'geojson', data: featureCollection([]) });
      map.addSource('route', { type: 'geojson', data: line(null) });
      map.addSource('route-done', { type: 'geojson', data: line(null) });
      map.addSource('me', { type: 'geojson', data: featureCollection([]) });
      map.addSource('plan', { type: 'geojson', data: line(latest.current.plan) });
      map.addSource('guide', { type: 'geojson', data: line(null) });
      map.addSource('trail', { type: 'geojson', data: line(null) });
      // Three different lines that must never be confused: the plan (teal dots between places),
      // the way to the current destination (coral dashes) and where I actually walked (solid blue).
      map.addLayer({ id: 'plan-line', type: 'line', source: 'plan', layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#397D67', 'line-width': 3.5, 'line-opacity': 0.8, 'line-dasharray': [0.1, 2] } });
      map.addLayer({ id: 'trail-line', type: 'line', source: 'trail', layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#3D8BD9', 'line-width': 4, 'line-opacity': 0.75 } });
      map.addLayer({ id: 'guide-casing', type: 'line', source: 'guide', layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#FFFFFF', 'line-width': 8, 'line-opacity': 0.9 } });
      map.addLayer({ id: 'guide-line', type: 'line', source: 'guide', layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#FF9955', 'line-width': 5, 'line-dasharray': [1.2, 1.2] } });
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
        paint: { 'line-color': '#FFC9A3', 'line-width': 5, 'line-dasharray': [1.2, 1.4] } });
      map.addLayer({ id: 'route-walked', type: 'line', source: 'route-done', layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#FF9955', 'line-width': 5 } });
      map.addLayer({ id: 'saved-halo', type: 'circle', source: 'saved', filter: ['all', single, ['==', ['get', 'selected'], true]],
        paint: { 'circle-radius': 32, 'circle-color': 'rgba(57,125,103,0.16)', 'circle-stroke-color': '#397D67',
          'circle-stroke-width': 3, 'circle-translate': [0, -22] } });
      map.addLayer({ id: 'saved-cluster', type: 'circle', source: 'saved', filter: ['has', 'point_count'],
        paint: { 'circle-radius': ['step', ['get', 'point_count'], 18, 5, 22, 10, 26], 'circle-color': '#397D67',
          'circle-stroke-color': '#FFFFFF', 'circle-stroke-width': 3 } });
      map.addLayer({ id: 'saved-cluster-count', type: 'symbol', source: 'saved', filter: ['has', 'point_count'],
        layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-font': ['Noto Sans Bold'], 'text-size': 14,
          'text-allow-overlap': true }, paint: { 'text-color': '#FFFFFF' } });
      map.addLayer({ id: 'results-pins', type: 'symbol', source: 'results',
        layout: { 'icon-image': 'search-pin', 'icon-allow-overlap': true, 'text-field': ['get', 'name'],
          'text-font': ['Noto Sans Bold'], 'text-size': 11, 'text-offset': [0, 1.4], 'text-anchor': 'top', 'text-optional': true },
        paint: { 'text-color': '#2B6150', 'text-halo-color': '#FFFFFF', 'text-halo-width': 1.8 } });
      // The 묵을곳 stands as a lodge of its own instead of a place pin, from city zoom on.
      map.addLayer({ id: 'stay-mark', type: 'symbol', source: 'saved', filter: ['all', single, ['==', ['get', 'stay'], true]],
        layout: { 'icon-image': 'stay-mark', 'icon-size': ['interpolate', ['linear'], ['zoom'], 11, 0.6, 15, 0.95, 17, 1.1],
          'icon-anchor': 'bottom', 'icon-offset': [0, 8], 'icon-allow-overlap': true, 'text-font': ['Noto Sans Bold'], 'text-size': 12,
          'text-anchor': 'top', 'text-offset': [0, 0.6], 'text-optional': true, 'text-field': ['step', ['zoom'], '', 14, ['get', 'name']] },
        paint: { 'text-color': '#8A3A22', 'text-halo-color': '#FFFFFF', 'text-halo-width': 2 } });
      map.addLayer({ id: 'saved-pins', type: 'symbol', source: 'saved', filter: ['all', single, ['!=', ['get', 'stay'], true]],
        layout: { 'icon-image': ['get', 'icon'], 'icon-size': pinSize,
          'icon-anchor': 'bottom', 'icon-allow-overlap': true, 'text-font': ['Noto Sans Bold'],
          'text-size': 12, 'text-anchor': 'top', 'text-offset': [0, 0.3], 'text-optional': true,
          'text-field': ['step', ['zoom'], '', 15, ['get', 'name']],
          'symbol-sort-key': ['case', ['get', 'selected'], 2, ['==', ['get', 'marker'], 'tracked'], 1, 0] },
        paint: { 'text-color': '#25332E', 'text-halo-color': '#FFFFFF', 'text-halo-width': 2 } });
      // Quest state on each pin (quest-flow.markerOf): star for the tracked quest, gift when ready to complete, "!" new,
      // camera / cutlery / flag by kind, check when all done; a heart for places marked special. Hidden when zoomed
      // far out (clusters only), and the count of open quests shows from street level.
      map.addLayer({ id: 'saved-quests', type: 'symbol', source: 'saved', minzoom: 12,
        filter: ['all', single, ['any', ['has', 'marker'], ['all', ['get', 'visited'], ['!=', ['get', 'cleared'], true]]]],
        layout: { 'icon-image': ['coalesce', ['get', 'badge'], 'quest-done'], 'icon-size': pinSize,
          'icon-anchor': 'bottom', 'icon-offset': [21, -48], 'icon-allow-overlap': true,
          'symbol-sort-key': ['case', ['==', ['get', 'marker'], 'tracked'], 1, 0],
          'text-field': ['step', ['zoom'], '', 15.5, ['case', ['>', ['get', 'quests'], 1], ['to-string', ['get', 'quests']], '']],
          'text-font': ['Noto Sans Bold'], 'text-size': 10, 'text-offset': [3.1, -4.6], 'text-allow-overlap': true },
        paint: { 'text-color': '#25332E', 'text-halo-color': '#FFFFFF', 'text-halo-width': 2 } });
      map.addLayer({ id: 'saved-heart', type: 'symbol', source: 'saved', filter: ['all', single, ['==', ['get', 'favorite'], true]],
        layout: { 'icon-image': 'wish-star', 'icon-anchor': 'bottom', 'icon-offset': [-20, -44], 'icon-allow-overlap': true } });
      // The stop's number on the day's plan, at the pin's upper left (the quest badge is at the upper right).
      const numbered: FilterSpecification = ['all', single, ['has', 'mark']] as FilterSpecification;
      map.addLayer({ id: 'saved-order', type: 'symbol', source: 'saved', filter: numbered, layout: { 'icon-image': ['get', 'mark'], 'icon-anchor': 'bottom',
        'icon-offset': [-18, -30], 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'symbol-sort-key': ['case', ['has', 'order'], ['-', 100, ['get', 'order']], 0] } });
      // Where to go next keeps its number even when its pin is inside a group.
      map.addLayer({ id: 'next-stop', type: 'symbol', source: 'next', layout: { 'icon-image': ['get', 'mark'], 'icon-anchor': 'bottom',
        'icon-offset': [-18, -30], 'icon-allow-overlap': true, 'icon-ignore-placement': true } });
      map.addLayer({ id: 'draft-ring', type: 'circle', source: 'draft', paint: { 'circle-radius': 20, 'circle-color': 'rgba(255,153,85,0.22)',
        'circle-stroke-color': '#FF9955', 'circle-stroke-width': 3 } });
      map.addLayer({ id: 'draft-mark', type: 'symbol', source: 'draft', layout: { 'icon-image': ['get', 'icon'], 'icon-anchor': 'bottom',
        'icon-offset': [0, 6], 'icon-allow-overlap': true, 'icon-ignore-placement': true } });
      ready.current = true;
      sync();
      showPicking();
    });

    const pick = (layers: string[], point: PointLike): MapGeoJSONFeature | undefined =>
      map.queryRenderedFeatures(point, { layers: layers.filter(id => map.getLayer(id)) })[0];
    /** Small icons under a finger: the exact hit first, else the nearest icon within a fingertip. */
    const nearPoi = (point: { x: number; y: number }) => {
      const hit = pick(['poi', 'poi-label'], [point.x, point.y]);
      if (hit || !map.getLayer('poi')) return hit;
      const off = (f: MapGeoJSONFeature) => { const at = map.project((f.geometry as GeoJSON.Point).coordinates as LngLat);
        return Math.hypot(at.x - point.x, at.y - point.y); };
      return map.queryRenderedFeatures([[point.x - 18, point.y - 18], [point.x + 18, point.y + 18]], { layers: ['poi'] })
        .filter(f => f.geometry.type === 'Point').sort((a, b) => off(a) - off(b))[0];
    };
    /** A sheet is about to cover the lower half: slide the spot above it, keeping the zoom. */
    const lift = (y: number) => {
      const limit = map.getContainer().clientHeight * 0.36;
      if (y > limit) map.panBy([0, y - limit], { duration: 380 });
    };
    map.on('click', e => {
      if (longPressed) { longPressed = false; return; }
      const p = latest.current;
      const cluster = pick(['saved-cluster'], e.point);
      if (cluster && cluster.geometry.type === 'Point') {
        const at = cluster.geometry.coordinates as LngLat;
        void (map.getSource('saved') as GeoJSONSource).getClusterExpansionZoom(Number(cluster.properties.cluster_id))
          .then(zoom => map.easeTo({ center: at, zoom: Math.max(zoom, 15), duration: 500 })).catch(() => {});
        return;
      }
      const saved = pick(['saved-pins', 'stay-mark', 'saved-quests', 'saved-order', 'next-stop'], e.point);
      if (saved) { lift(e.point.y); return p.onPickSaved(String(saved.properties.id)); }
      const result = pick(['results-pins'], e.point);
      if (result) { lift(e.point.y); return p.onPickPlace(JSON.parse(String(result.properties.raw)) as Picked); }
      const poi = nearPoi(e.point);
      if (poi && poi.geometry.type === 'Point') {
        const [lng, lat] = poi.geometry.coordinates as LngLat;
        const props = poi.properties;
        // The name as the map shows it (style.ts): Korean, else English or romanised, else the local script.
        const label = String(props['name:ko'] ?? props['name:en'] ?? props['name:latin'] ?? props.name ?? '').trim();
        if (label) lift(e.point.y);
        if (label) return p.onPickPlace({ name: label.slice(0, 80), category: fromTile(props.class, props.subclass) as Category,
          lat, lng, osm_ref: tileRef(poi.id, label, lat, lng) });
      }
      if (p.picking) lift(e.point.y);
      p.onTapEmpty(e.lngLat.lat, e.lngLat.lng);
    });
    for (const layer of ['saved-pins', 'stay-mark', 'results-pins', 'poi', 'saved-quests', 'saved-cluster']) {
      map.on('mouseenter', layer, () => { map.getCanvas().style.cursor = 'pointer'; });
      map.on('mouseleave', layer, () => { map.getCanvas().style.cursor = ''; });
    }
    map.on('dragstart', () => latest.current.onFollowChange(false));
    // Floating UI shrinks while the person moves the map (only their own gestures, not camera animations).
    map.on('movestart', e => { if ((e as { originalEvent?: unknown }).originalEvent) latest.current.onInteract?.(true); });
    map.on('moveend', () => latest.current.onInteract?.(false));
    // Off-screen goal: an arrow on the screen edge, turned with the map (project() already applies bearing and pitch).
    const arrow = document.createElement('div');
    arrow.setAttribute('role', 'img');
    arrow.style.cssText = 'position:absolute;display:none;pointer-events:none;z-index:2;transform:translate(-50%,-50%)';
    arrow.innerHTML = '<div data-a style="width:34px;height:34px;border-radius:17px;background:#FF9955;border:2.5px solid #fff;'
      + 'box-shadow:0 2px 6px rgba(40,50,45,.3);display:flex;align-items:center;justify-content:center">'
      + '<svg width="16" height="16" viewBox="0 0 24 24"><path d="M5 12h13M13 6l6 6-6 6" stroke="#fff" stroke-width="3" fill="none" '
      + 'stroke-linecap="round" stroke-linejoin="round"/></svg></div><div data-l style="margin-top:3px;font:800 11px Pretendard,sans-serif;'
      + 'color:#25332E;background:rgba(255,253,248,.95);border-radius:8px;padding:1px 6px;white-space:nowrap;text-align:center"></div>';
    container.current!.appendChild(arrow);
    const placeArrow = () => {
      const edge = latest.current.edge;
      const box = container.current;
      if (!edge || !box) { arrow.style.display = 'none'; return; }
      const at = map.project(edge.point);
      const spot = edgePoint(box.clientWidth, box.clientHeight, at.x, at.y, edge.inset);
      if (!spot) { arrow.style.display = 'none'; return; }
      const here = latest.current.stage.here();
      arrow.style.display = 'flex'; arrow.style.flexDirection = 'column'; arrow.style.alignItems = 'center';
      arrow.style.left = spot.x + 'px'; arrow.style.top = spot.y + 'px';
      (arrow.querySelector('[data-a]') as HTMLElement).style.transform = `rotate(${spot.angle}deg)`;
      const text = here ? `${edge.label} · 직선 ${distanceLabel(metres(here, edge.point))}` : edge.label;
      const label = arrow.querySelector('[data-l]') as HTMLElement;
      label.textContent = text;
      // Keep the label on screen: slide it inward when the arrow sits near a side.
      const half = label.offsetWidth / 2;
      const x = Math.min(Math.max(spot.x, half + 6), box.clientWidth - half - 6);
      label.style.transform = `translateX(${Math.round(x - spot.x)}px)`;
      arrow.setAttribute('aria-label', `화면 밖 목적지 ${text} 방향`);
    };
    map.on('move', placeArrow);
    arrowRef.current = placeArrow;
    // Long press (touch) or right click opens the "new place" popup at that spot.
    let press: ReturnType<typeof setTimeout> | null = null;
    let longPressed = false;
    let pressAt = { x: 0, y: 0 };
    const cancelPress = () => { if (press) clearTimeout(press); press = null; };
    map.on('touchstart', e => {
      cancelPress();
      longPressed = false;
      if (e.originalEvent.touches.length !== 1) return;
      pressAt = { x: e.point.x, y: e.point.y };
      const at = e.lngLat;
      // Lifting the finger afterwards also reports a click: that one must not close what the long press opened.
      // A second short wait: on a busy phone the timer can run before moves that are already queued.
      press = setTimeout(() => { press = setTimeout(() => { press = null; longPressed = true; lift(pressAt.y); latest.current.onPickPoint(at.lat, at.lng); }, 60); }, 490);
    });
    map.on('touchmove', e => { if (Math.hypot(e.point.x - pressAt.x, e.point.y - pressAt.y) > 8) cancelPress(); });
    map.on('touchend', cancelPress);
    // Right click only: touch browsers also send this for the long press handled above.
    let touchedAt = 0;
    map.on('touchstart', () => { touchedAt = Date.now(); });
    map.on('contextmenu', e => { if (Date.now() - touchedAt > 1500) latest.current.onPickPoint(e.lngLat.lat, e.lngLat.lng); });
    map.on('moveend', () => { const c = map.getCenter(); latest.current.onMove([c.lng, c.lat]); });

    const draw = (frame: Frame) => {
      const seen = new Set<string>();
      const bearing = map.getBearing();
      frame.actors.forEach(actor => {
        seen.add(actor.id);
        const p = puppets.get(actor.id) ?? new Puppet(map, actor, id => latest.current.onCharacterTap(id));
        puppets.set(actor.id, p);
        p.update(actor, bearing);
        // Characters standing close together share the spot side by side.
        // Screen-horizontal so the pair reads as standing next to each other from any heading.
        const near = frame.actors.filter(o => metres(o.point, actor.point) < 12).map(o => o.id).sort();
        const slot = near.indexOf(actor.id) - (near.length - 1) / 2;
        p.place(actor.point, Math.round(slot * 44));
      });
      for (const [id, p] of puppets) if (!seen.has(id)) { p.remove(); puppets.delete(id); }
      // Glowing rings: the simulated destination plus places with quests in progress.
      const points = [...(frame.destination ? [frame.destination] : []), ...latest.current.active];
      const key = points.map(pt => pt.join(',')).join(';');
      if (key !== glowKey) {
        glowKey = key;
        glows.splice(0).forEach(g => g.remove());
        points.forEach(pt => glows.push(glowMarker(map, pt)));
      }
      for (const s of frame.sparks) if (!sparks.has(s.id)) sparks.set(s.id, sparkMarker(map, s.point, latest.current.stage.reduced));
      if (sparks.size > frame.sparks.length) for (const [id, m] of sparks) if (!frame.sparks.some(s => s.id === id)) { m.remove(); sparks.delete(id); }
      const special = latest.current.special, stars = (latest.current.stage.reduced ? 'still;' : '') + special.map(pt => pt.join(',')).join(';');
      if (stars !== twinkleKey) {
        twinkleKey = stars;
        twinkles.splice(0).forEach(m => m.remove());
        special.forEach(pt => twinkles.push(twinkleMarker(map, pt, latest.current.stage.reduced)));
      }
      if (!ready.current) return;
      if (frame.route !== route) {
        route = frame.route;
        (map.getSource('route') as GeoJSONSource).setData(line(route));
        if (!route) (map.getSource('route-done') as GeoJSONSource).setData(line(null));
      }
      if (frame.guide !== guide) { guide = frame.guide; (map.getSource('guide') as GeoJSONSource).setData(line(guide)); }
      if (frame.trail !== trail) { trail = frame.trail; (map.getSource('trail') as GeoJSONSource).setData(line(trail)); }
      if (frame.done && frames++ % 3 === 0) (map.getSource('route-done') as GeoJSONSource).setData(line(frame.done));
      if (latest.current.follow && frame.leader && (latest.current.stage.busy || frame.actors.some(a => a.mode === 'gps'))) {
        const c = map.getCenter();
        const [lng, lat] = frame.leader;
        // The same pace on a 60 Hz and a 120 Hz screen.
        const t = performance.now(), pull = 1 - Math.exp(-Math.min(100, t - followedAt) / 130);
        followedAt = t;
        map.jumpTo({ center: [c.lng + (lng - c.lng) * pull, c.lat + (lat - c.lat) * pull] });
      }
    };
    const unsubscribe = latest.current.stage.subscribe(draw);
    const stopCamera = latest.current.stage.onCamera(({ center, zoom, lift: up }) =>
      map.flyTo({ center, zoom: zoom ?? Math.max(map.getZoom(), 16), duration: 900, essential: true,
        offset: [0, up ? -Math.round(map.getContainer().clientHeight * 0.16) : 0] }));
    return () => {
      unsubscribe();
      stopCamera();
      cancelPress();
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
      properties: { ...place, stop: undefined, order: place.order ?? undefined, mark: place.stop ? stopIcon(place.stop, place.order) : undefined, cleared: place.stop?.state === 'done', selected: place.id === p.selected, marker: place.marker ?? undefined,
        badge: place.marker ? 'qm-' + place.marker : undefined, stay: !!place.stay,
        icon: picturePin(place.category, place.visited, place.photo, place.art, place.stop?.state === 'done') },
    }))));
    (map.getSource('next') as GeoJSONSource).setData(featureCollection(p.places.filter(place => place.stop?.next).map(place => ({ type: 'Feature',
      geometry: { type: 'Point', coordinates: [place.lng, place.lat] }, properties: { id: place.id, mark: stopIcon(place.stop!, place.order) } }))));
    (map.getSource('results') as GeoJSONSource).setData(featureCollection(p.results.map(r => ({
      type: 'Feature', geometry: { type: 'Point', coordinates: [r.lng, r.lat] },
      properties: { name: r.name, raw: JSON.stringify(r) },
    }))));
    (map.getSource('draft') as GeoJSONSource).setData(featureCollection(p.draft ? [{ type: 'Feature',
      geometry: { type: 'Point', coordinates: [p.draft.lng, p.draft.lat] }, properties: { icon: p.draft.stay ? 'stay-mark' : 'draft-pin' } }] : []));
    const fix = p.gps;
    (map.getSource('me') as GeoJSONSource).setData(featureCollection(fix ? [
      accuracyCircle(fix.latitude, fix.longitude, fix.accuracy ?? 30),
      { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [fix.longitude, fix.latitude] } },
    ] : []));
  }
  function showPicking() {
    const map = mapRef.current;
    if (!map || !ready.current || !map.getLayer('poi')) return;
    const picking = latest.current.picking ?? null;
    for (const id of ['poi', 'poi-label']) map.setFilter(id, poiFilter(picking) as FilterSpecification);
    map.setLayoutProperty('poi', 'icon-size', poiSize(picking) as ExpressionSpecification);
    map.setLayerZoomRange('poi', picking === 'stay' ? 13 : picking ? 14 : 15, 24);
    map.setLayerZoomRange('poi-label', picking === 'stay' ? 14 : picking ? 16 : 17, 24);
  }
  useEffect(sync, [props.places, props.results, props.selected, props.gps, props.draft]);
  useEffect(showPicking, [props.picking]);
  useEffect(() => { arrowRef.current(); }, [props.edge]);
  useEffect(() => {
    const map = mapRef.current;
    if (map && ready.current) (map.getSource('plan') as GeoJSONSource | undefined)?.setData(line(props.plan));
  }, [props.plan]);
  useEffect(() => { props.stage.refresh(); }, [props.active, props.special, props.stage]);

  useEffect(() => {
    const map = mapRef.current;
    const leader = props.stage.frame().leader;
    if (map && props.follow && leader && metres(leader, [map.getCenter().lng, map.getCenter().lat]) > 5) {
      map.easeTo({ center: leader, duration: 600 });
    }
  }, [props.follow, props.stage]);

  return <div ref={container} style={{ position: 'absolute', inset: 0, background: '#F6F0E2' }} />;
}
