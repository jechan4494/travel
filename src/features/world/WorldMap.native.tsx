import Constants from 'expo-constants';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, View, useWindowDimensions } from 'react-native';
import { Text } from '@/components/Text';
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';
import { Icon } from '@/components/Icon';
import { color } from '@/theme/tokens';
import { facingFor } from './character-anim';
import { CharacterSprite } from './CharacterSprite';
import { indexPins, visiblePins, type Bubble, type Region } from './cluster';
import type { MapPlace, WorldMapProps } from './map-types';
import { metres, type LngLat } from './motion';
import { categories, type Picked } from './places';
import type { Frame } from './stage';

const coord = ([lng, lat]: LngLat) => ({ latitude: lat, longitude: lng });
const delta = (zoom: number) => 360 / 2 ** zoom;

/**
 * Native map. iOS uses Apple Maps (no key, works in Expo Go); Android needs the
 * Google Maps SDK key from app.config.js. Saved places and search results are memoized
 * apart from the characters, so the ~30 fps character updates never re-render the pins.
 */
export default function WorldMap(props: WorldMapProps) {
  const map = useRef<MapView>(null);
  const { width } = useWindowDimensions();
  const [region, setRegion] = useState<Region>(() => ({ ...coord(props.home), latitudeDelta: delta(15.5), longitudeDelta: delta(15.5) }));
  const [frame, setFrame] = useState<Frame>(() => props.stage.frame());
  const last = useRef(0);
  const latest = useRef(props);
  useEffect(() => { latest.current = props; });
  // The same functions for good, so a moving character does not make the pins draw again.
  const pickSaved = useCallback((id: string) => latest.current.onPickSaved(id), []);
  const openBubble = useCallback((b: Bubble) => map.current?.animateToRegion({ latitude: b.lat, longitude: b.lng, latitudeDelta: delta(b.zoom + 1), longitudeDelta: delta(b.zoom + 1) }, 450), []);
  const androidKey = Boolean(Constants.expoConfig?.extra?.maps?.android);

  useEffect(() => props.stage.subscribe(next => {
    const t = Date.now();
    // 30 fps is plenty for two markers and keeps the JS thread free.
    if (t - last.current < 33 && next.route && !next.paused) return;
    last.current = t;
    setFrame(next);
    const p = latest.current;
    if (p.follow && next.leader && t % 300 < 40) {
      map.current?.animateCamera({ center: coord(next.leader) }, { duration: 250 });
    }
  }), [props.stage]);

  useEffect(() => props.stage.onCamera(({ center, zoom = 16, lift }) =>
    map.current?.animateToRegion({ ...coord([center[0], center[1] - (lift ? delta(zoom) * 0.2 : 0)]), latitudeDelta: delta(zoom),
      longitudeDelta: delta(zoom) }, 800)),
  [props.stage]);

  if (Platform.OS === 'android' && !androidKey) return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: color.bg, padding: 24 }}>
      <Text style={{ color: color.text, textAlign: 'center' }}>Android 지도는 Google Maps 키가 들어간 개발 빌드에서 열려요.</Text>
    </View>
  );

  return (
    <MapView ref={map} style={{ flex: 1 }} provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
      initialRegion={{ ...coord(props.home), latitudeDelta: delta(15.5), longitudeDelta: delta(15.5) }}
      pitchEnabled showsPointsOfInterests showsBuildings showsUserLocation={!!props.gps} showsCompass={false}
      onMapReady={() => latest.current.onReady?.()}
      onPanDrag={() => latest.current.onFollowChange(false)}
      onLongPress={e => latest.current.onPickPoint(e.nativeEvent.coordinate.latitude, e.nativeEvent.coordinate.longitude)}
      onRegionChangeComplete={r => { setRegion(r); latest.current.onMove([r.longitude, r.latitude]); }}
      onPress={e => {
        if ((e.nativeEvent as { action?: string }).action === 'marker-press') return;
        latest.current.onTapEmpty(e.nativeEvent.coordinate.latitude, e.nativeEvent.coordinate.longitude);
      }}
      onPoiClick={e => {
        // Google Maps only: Apple Maps does not say which of its places was tapped (there, World asks OSM about the point).
        const { name, coordinate } = e.nativeEvent;
        latest.current.onPickPlace({ name: name.replace(/\s+/g, ' ').trim().slice(0, 80), category: 'other', lat: coordinate.latitude,
          lng: coordinate.longitude, osm_ref: null });
      }}>
      {props.draft && <Marker key={'draft' + props.draft.lat + ',' + props.draft.lng} coordinate={{ latitude: props.draft.lat, longitude: props.draft.lng }}
        anchor={{ x: 0.5, y: 1 }} tracksViewChanges={false}>
        <View style={{ width: 40, height: 40, borderRadius: 14, borderWidth: 3, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center',
          backgroundColor: props.draft.stay ? '#D9694A' : color.secondary }}>
          <Icon name={props.draft.stay ? 'bed' : 'plus'} size={20} color="#FFFFFF" active />
        </View>
      </Marker>}
      {props.plan.length > 1 && <Polyline coordinates={props.plan.map(coord)} strokeColor={color.plan} strokeWidth={3}
        lineDashPattern={[2, 8]} />}
      {frame.trail.length > 1 && <Polyline coordinates={frame.trail.map(coord)} strokeColor={color.gps} strokeWidth={4} />}
      {frame.guide && <Polyline coordinates={frame.guide.map(coord)} strokeColor={color.walk} strokeWidth={4}
        lineDashPattern={[8, 7]} />}
      {frame.done && <Polyline coordinates={frame.done.map(coord)} strokeColor={color.walk} strokeWidth={5} />}
      <Pins places={props.places} selected={props.selected} region={region} width={width} onPick={pickSaved} onOpen={openBubble} />
      <Results results={props.results} onPick={r => latest.current.onPickPlace(r)} />
      {[...(frame.destination ? [frame.destination] : []), ...props.active].map(pt => (
        <Marker key={'glow' + pt.join(',')} coordinate={coord(pt)} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
          <View style={{ width: 34, height: 34, borderRadius: 17, borderWidth: 3, borderColor: color.accent,
            backgroundColor: 'rgba(255,200,87,0.3)' }} />
        </Marker>
      ))}
      {frame.actors.map(a => {
        const near = frame.actors.filter(o => metres(o.point, a.point) < 12).map(o => o.id).sort();
        // Side by side: a few metres apart across the map, matching the web layout.
        const dx = (near.indexOf(a.id) - (near.length - 1) / 2) * 0.00009;
        return (
          <Marker key={a.id} coordinate={coord([a.point[0] + dx, a.point[1]])} anchor={{ x: 0.5, y: 0.92 }}
            tracksViewChanges onPress={() => latest.current.onCharacterTap(a.id)}>
            <View style={{ alignItems: 'center', opacity: a.stale ? 0.45 : 1 }}>
              {a.me && <Text style={{ backgroundColor: color.primary, color: '#FFFFFF', borderRadius: 8, overflow: 'hidden',
                paddingHorizontal: 6, fontSize: 11, fontFamily: 'Jua', borderWidth: 2, borderColor: '#FFFFFF' }}>나</Text>}
              {!!a.speech && <Text style={{ backgroundColor: color.surface, borderWidth: 2, borderColor: color.text, borderRadius: 8,
                paddingHorizontal: 8, paddingVertical: 3, color: color.text, fontFamily: 'Jua', maxWidth: 180 }}>{a.speech.text}</Text>}
              {!!a.float && <Text style={{ color: color.accentInk, fontFamily: 'Jua', fontSize: 16 }}>{a.float.text}</Text>}
              <CharacterSprite who={a.who} look={a.avatar.look} action={a.action} facing={facingFor(a.heading)} scale={0.5} />
              <Text style={{ fontSize: 11, fontFamily: 'Jua', color: color.text, backgroundColor: color.surface, borderWidth: 2,
                borderColor: a.avatar.accent, borderRadius: 8, paddingHorizontal: 6, overflow: 'hidden' }}>{a.name}</Text>
            </View>
          </Marker>
        );
      })}
    </MapView>
  );
}

const Pins = memo(function Pins({ places, selected, region, width, onPick, onOpen }: { places: MapPlace[]; selected: string | null;
  region: Region; width: number; onPick: (id: string) => void; onOpen: (bubble: Bubble) => void }) {
  const index = useMemo(() => indexPins(places, selected), [places, selected]);
  const { pins, bubbles } = useMemo(() => visiblePins(index, region, width), [index, region, width]);
  return <>{bubbles.map(b => <Marker key={'c' + b.id + '-' + b.count} coordinate={{ latitude: b.lat, longitude: b.lng }} anchor={{ x: 0.5, y: 0.5 }}
    tracksViewChanges={false} accessibilityLabel={`장소 ${b.count}곳, 누르면 확대`} onPress={() => onOpen(b)}>
    <View style={{ width: 42, height: 42, borderRadius: 21, borderWidth: 3, borderColor: '#FFFFFF', backgroundColor: color.primary, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '800' }}>{b.count}</Text></View>
  </Marker>)}{pins.map(p => {
    const cat = categories[p.category];
    const on = selected === p.id;
    return (
      <Marker key={p.id + (on ? 's' : '') + p.quests + p.done + (p.visited ? 'v' : '') + (p.stay ? 'b' : '') + (p.order ?? '')} coordinate={{ latitude: p.lat, longitude: p.lng }}
        anchor={{ x: 0.5, y: 1 }} tracksViewChanges={false} onPress={() => onPick(p.id)}>
        <View style={{ alignItems: 'center' }}>
          {(p.quests > 0 || p.done > 0) && <View style={{ backgroundColor: p.quests > 0 ? color.accent : color.secondary,
            borderRadius: 8, paddingHorizontal: 6, marginBottom: 2 }}>
            <Text style={{ fontWeight: '900', color: p.quests > 0 ? color.text : '#FFFFFF', fontSize: 11 }}>
              {p.quests > 0 ? p.quests : '✓'}</Text>
          </View>}
          {p.order != null && <View style={{ backgroundColor: color.text, borderRadius: 9, minWidth: 18, height: 18, alignItems: 'center', justifyContent: 'center', marginBottom: 2 }}>
            <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '800' }}>{p.order}</Text></View>}
          <View style={{ backgroundColor: p.stay ? '#D9694A' : p.visited ? color.accent : cat.color, borderRadius: p.stay ? 10 : 20, padding: p.stay ? 8 : 6,
            borderWidth: on ? 3 : 2, borderColor: on ? color.primary : '#FFFFFF' }}>
            <Icon name={p.stay ? 'bed' : cat.icon} size={p.stay ? 22 : 18} color={p.visited && !p.stay ? color.text : '#FFFFFF'} active />
          </View>
          <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: '800', color: color.text, maxWidth: 110,
            textShadowColor: '#FFFFFF', textShadowRadius: 3 }}>{p.name}</Text>
        </View>
      </Marker>
    );
  })}</>;
});

const Results = memo(function Results({ results, onPick }: { results: Picked[]; onPick: (r: Picked) => void }) {
  return <>{results.map(r => (
    <Marker key={'r' + (r.osm_ref ?? r.name + r.lat)} coordinate={{ latitude: r.lat, longitude: r.lng }}
      pinColor={color.primary} title={r.name} onPress={() => onPick(r)} />
  ))}</>;
});
