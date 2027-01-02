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
import { pace } from './pace';
import { StopNumber, stopColor } from '@/features/itinerary/Stops';
import { categories, type Picked } from './places';
import type { Actor, Frame, Spark, Stage } from './stage';
import { Burst } from './Burst';

/** The quest badge over a pin: the same signs as on the web map, so a quest never looks like just a place. */
const badges: Record<NonNullable<MapPlace['marker']>, { icon?: string; bg: string; fg: string; round?: boolean }> = {
  tracked: { icon: 'star', bg: '#FF7F5C', fg: '#FFFFFF', round: true }, ready: { icon: 'gift', bg: '#FFD15C', fg: '#17233A' }, new: { bg: '#FFD15C', fg: '#17233A' },
  photo: { icon: 'camera', bg: '#F28CA8', fg: '#FFFFFF' }, food: { icon: 'food', bg: '#E8A23A', fg: '#FFFFFF' }, goal: { icon: 'flag', bg: '#1B66C9', fg: '#FFFFFF' },
  done: { icon: 'check', bg: '#2B8453', fg: '#FFFFFF' }, special: { icon: 'sparkle', bg: '#7A5CC2', fg: '#FFFFFF', round: true } };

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
  const latest = useRef(props);
  useEffect(() => { latest.current = props; });
  // The same functions for good, so a moving character does not make the pins draw again.
  const pickSaved = useCallback((id: string) => latest.current.onPickSaved(id), []);
  const openBubble = useCallback((b: Bubble) => map.current?.animateToRegion({ latitude: b.lat, longitude: b.lng, latitudeDelta: delta(b.zoom + 1), longitudeDelta: delta(b.zoom + 1) }, 450), []);
  const tapCharacter = useCallback((id: string) => latest.current.onCharacterTap(id), []);
  const androidKey = Boolean(Constants.expoConfig?.extra?.maps?.android);

  // Following moves the camera itself; nothing here is drawn again for it.
  useEffect(() => {
    const follow = pace((center: LngLat) => map.current?.animateCamera({ center: coord(center) }, { duration: 250 }), 300);
    const off = props.stage.subscribe(next => { if (latest.current.follow && next.leader) follow.push([...next.leader]); });
    return () => { off(); follow.stop(); };
  }, [props.stage]);

  useEffect(() => props.stage.onCamera(({ center, zoom = 16, lift }) =>
    map.current?.animateToRegion({ ...coord([center[0], center[1] - (lift ? delta(zoom) * 0.2 : 0)]), latitudeDelta: delta(zoom),
      longitudeDelta: delta(zoom) }, props.stage.reduced ? 0 : 800)),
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
      <Lines stage={props.stage} />
      <Pins places={props.places} selected={props.selected} region={region} width={width} onPick={pickSaved} onOpen={openBubble} />
      <Results results={props.results} onPick={r => latest.current.onPickPlace(r)} />
      {props.active.map(pt => <Glow key={pt.join(',')} at={pt} />)}
      {props.special.map(pt => <Star key={'s' + pt.join(',')} at={pt} />)}
      <Sparks stage={props.stage} />
      <Characters stage={props.stage} onTap={tapCharacter} />
    </MapView>
  );
}

/** What the characters are doing, 30 times a second at most: plenty for a few markers, and it keeps the JS thread free. */
function useFrame(stage: Stage) {
  const [frame, setFrame] = useState<Frame>(() => stage.frame());
  useEffect(() => {
    const drawn = pace(setFrame, 33), off = stage.subscribe(drawn.push);
    return () => { off(); drawn.stop(); };
  }, [stage]);
  return frame;
}

const Glow = memo(function Glow({ at }: { at: LngLat }) {
  return <Marker coordinate={coord(at)} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
    <View style={{ width: 34, height: 34, borderRadius: 17, borderWidth: 3, borderColor: color.accent, backgroundColor: 'rgba(255,200,87,0.3)' }} />
  </Marker>;
});

/** A special place: drawn once, so it costs nothing while the map moves. */
const Star = memo(function Star({ at }: { at: LngLat }) {
  return <Marker coordinate={coord(at)} anchor={{ x: 0.5, y: 1.9 }} tracksViewChanges={false} zIndex={1}>
    <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#7A5CC2', borderWidth: 2, borderColor: '#FFFFFF' }}>
      <Icon name="sparkle" size={13} color="#FFFFFF" active /></View>
  </Marker>;
});

/** Only listens for bursts beginning or ending: the characters' steps do not draw this again. */
const Sparks = memo(function Sparks({ stage }: { stage: Stage }) {
  const [sparks, setSparks] = useState<Spark[]>([]);
  useEffect(() => stage.subscribe(frame => setSparks(frame.sparks)), [stage]);
  return <>{stage.reduced ? null : sparks.map(s => <Marker key={s.id} coordinate={coord(s.point)} anchor={{ x: 0.5, y: 0.7 }} tracksViewChanges tappable={false}>
    <View pointerEvents="none" style={{ width: 130, height: 130, alignItems: 'center', justifyContent: 'center' }}><Burst count={8} radius={50} size={20} only="sparkle" /></View>
  </Marker>)}</>;
});

/** Where I walked, the way ahead and what is done of it. Apart from the map, so a step does not draw the map again. */
const Lines = memo(function Lines({ stage }: { stage: Stage }) {
  const frame = useFrame(stage);
  return <>
    {frame.trail.length > 1 && <Polyline coordinates={frame.trail.map(coord)} strokeColor={color.gps} strokeWidth={4} />}
    {frame.guide && <Polyline coordinates={frame.guide.map(coord)} strokeColor={color.walk} strokeWidth={4} lineDashPattern={[8, 7]} />}
    {frame.done && <Polyline coordinates={frame.done.map(coord)} strokeColor={color.walk} strokeWidth={5} />}
    {frame.destination && <Glow key={frame.destination.join(',')} at={frame.destination} />}
  </>;
});

const Characters = memo(function Characters({ stage, onTap }: { stage: Stage; onTap: (id: string) => void }) {
  const { actors } = useFrame(stage);
  return <>{actors.map(a => {
    const near = actors.filter(o => metres(o.point, a.point) < 12).map(o => o.id).sort();
    // Side by side: a few metres apart across the map, matching the web layout.
    const dx = (near.indexOf(a.id) - (near.length - 1) / 2) * 0.00009;
    return <Marker key={a.id} coordinate={coord([a.point[0] + dx, a.point[1]])} anchor={{ x: 0.5, y: 0.92 }} tracksViewChanges onPress={() => onTap(a.id)}>
      <Figure who={a.who} look={a.avatar.look} accent={a.avatar.accent} name={a.name} me={a.me} stale={!!a.stale} action={a.action}
        facing={facingFor(a.heading)} speech={a.speech?.text} float={a.float?.text} />
    </Marker>;
  })}</>;
});

/** One character's picture. Walking only moves its marker; this is drawn again when what it shows changes. */
const Figure = memo(function Figure({ who, look, accent, name, me, stale, action, facing, speech, float }: Pick<Actor, 'who' | 'name' | 'me' | 'action'>
  & { look: Actor['avatar']['look']; accent: string; stale: boolean; facing: ReturnType<typeof facingFor>; speech?: string; float?: string }) {
  return <View style={{ alignItems: 'center', opacity: stale ? 0.45 : 1 }}>
    {me && <Text style={{ backgroundColor: color.primary, color: '#FFFFFF', borderRadius: 8, overflow: 'hidden',
      paddingHorizontal: 6, fontSize: 11, fontFamily: 'Jua', borderWidth: 2, borderColor: '#FFFFFF' }}>나</Text>}
    {speech === '!' ? <Text style={{ backgroundColor: color.secondary, color: '#FFFFFF', borderRadius: 14, overflow: 'hidden', borderWidth: 2, borderColor: '#FFFFFF',
      paddingHorizontal: 13, fontFamily: 'Jua', fontSize: 26, lineHeight: 34 }}>!</Text> : !!speech && <Text style={{ backgroundColor: color.surface, borderWidth: 2, borderColor: color.text, borderRadius: 8,
      paddingHorizontal: 8, paddingVertical: 3, color: color.text, fontFamily: 'Jua', maxWidth: 180 }}>{speech}</Text>}
    {!!float && <Text style={{ color: color.accentInk, fontFamily: 'Jua', fontSize: 16 }}>{float}</Text>}
    <CharacterSprite who={who} look={look} action={action} facing={facing} scale={0.5} />
    <Text style={{ fontSize: 11, fontFamily: 'Jua', color: color.text, backgroundColor: color.surface, borderWidth: 2,
      borderColor: accent, borderRadius: 8, paddingHorizontal: 6, overflow: 'hidden' }}>{name}</Text>
  </View>;
});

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
      <Marker key={p.id + (on ? 's' : '') + p.quests + p.done + (p.visited ? 'v' : '') + (p.stay ? 'b' : '') + (p.order ?? '') + (p.stop ? p.stop.state + p.stop.next + p.stop.waiting + (p.stop.day ?? '') : '') + (p.favorite ? 'f' : '') + (p.marker ?? '')} coordinate={{ latitude: p.lat, longitude: p.lng }}
        anchor={{ x: 0.5, y: 1 }} tracksViewChanges={false} onPress={() => onPick(p.id)}>
        <View style={{ alignItems: 'center' }}>
          {p.marker && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: badges[p.marker].bg, borderWidth: 2, borderColor: '#FFFFFF',
            borderRadius: badges[p.marker].round ? 13 : 8, minWidth: 26, height: 26, justifyContent: 'center', paddingHorizontal: 4, marginBottom: 2 }}>
            {badges[p.marker].icon ? <Icon name={badges[p.marker].icon!} size={14} color={badges[p.marker].fg} active /> : <Text style={{ fontWeight: '900', color: badges[p.marker].fg, fontSize: 14 }}>!</Text>}
            {p.quests > 1 && <Text style={{ fontWeight: '900', color: badges[p.marker].fg, fontSize: 11 }}>{p.quests}</Text>}
          </View>}
          {p.stop ? <View style={{ alignItems: 'center', marginBottom: 2 }}>
            <View style={p.stop.next ? { borderWidth: 3, borderColor: stopColor.open, borderRadius: 20, padding: 2, backgroundColor: '#FFFFFF' } : { borderWidth: 2, borderColor: '#FFFFFF', borderRadius: 16 }}>
              <StopNumber state={p.stop.state} order={p.order} waiting={p.stop.waiting} size={26} /></View>
            {p.stop.day != null && <Text style={{ color: '#FFFFFF', backgroundColor: color.text, fontSize: 10, fontWeight: '800', borderRadius: 6, overflow: 'hidden', paddingHorizontal: 5 }}>DAY {p.stop.day}</Text>}
          </View> : p.favorite && <View style={{ marginBottom: 1 }}><Icon name="star" size={22} color="#E5A50A" active filled /></View>}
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
