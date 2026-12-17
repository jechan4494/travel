import Constants from 'expo-constants';
import { useEffect, useRef, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';
import { facingFor } from './character-anim';
import { CharacterSprite } from './CharacterSprite';
import type { WorldMapProps } from './map-types';
import { metres, type LngLat } from './motion';
import { categories } from './places';
import type { Frame } from './stage';

const coord = ([lng, lat]: LngLat) => ({ latitude: lat, longitude: lng });
const delta = (zoom: number) => 360 / 2 ** zoom;

/**
 * Native map. iOS uses Apple Maps (no key, works in Expo Go); Android needs the
 * Google Maps SDK key from app.config.js. Apple Maps cannot take a custom pastel
 * style, so the game look comes from the characters, pins and sheet instead.
 */
export default function WorldMap(props: WorldMapProps) {
  const map = useRef<MapView>(null);
  const [frame, setFrame] = useState<Frame>(() => props.stage.frame());
  const last = useRef(0);
  const latest = useRef(props);
  useEffect(() => { latest.current = props; });
  const androidKey = Boolean(Constants.expoConfig?.extra?.maps?.android);

  useEffect(() => props.stage.subscribe(next => {
    const t = Date.now();
    // 30 fps is plenty for two markers and keeps the JS thread free.
    if (t - last.current < 33 && next.route) return;
    last.current = t;
    setFrame(next);
    const p = latest.current;
    if (p.follow && next.leader && t % 300 < 40) {
      map.current?.animateCamera({ center: coord(next.leader) }, { duration: 250 });
    }
  }), [props.stage]);


  useEffect(() => props.stage.onCamera(({ center, zoom = 16 }) =>
    map.current?.animateToRegion({ ...coord(center), latitudeDelta: delta(zoom), longitudeDelta: delta(zoom) }, 800)),
  [props.stage]);

  if (Platform.OS === 'android' && !androidKey) return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F8F1E2', padding: 24 }}>
      <Text style={{ color: '#5B4A5E', textAlign: 'center' }}>Android 지도는 Google Maps 키가 들어간 개발 빌드에서 열려요.</Text>
    </View>
  );

  return (
    <MapView ref={map} style={{ flex: 1 }} provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
      initialRegion={{ ...coord(props.home), latitudeDelta: delta(15.5), longitudeDelta: delta(15.5) }}
      pitchEnabled showsPointsOfInterests showsBuildings showsUserLocation={!!props.gps}
      onPanDrag={() => latest.current.onFollowChange(false)}
      onLongPress={e => latest.current.onPickPoint(e.nativeEvent.coordinate.latitude, e.nativeEvent.coordinate.longitude)}
      onRegionChangeComplete={r => latest.current.onMove([r.longitude, r.latitude])}
      onPress={e => {
        if ((e.nativeEvent as { action?: string }).action === 'marker-press') return;
        latest.current.onPickPoint(e.nativeEvent.coordinate.latitude, e.nativeEvent.coordinate.longitude);
      }}>
      {frame.route && <Polyline coordinates={frame.route.map(coord)} strokeColor="#FFB3C6" strokeWidth={5}
        lineDashPattern={[6, 8]} />}
      {frame.done && <Polyline coordinates={frame.done.map(coord)} strokeColor="#FF6B8B" strokeWidth={5} />}
      {props.places.map(p => (
        <Marker key={p.id} coordinate={{ latitude: p.lat, longitude: p.lng }} anchor={{ x: 0.5, y: 1 }}
          tracksViewChanges={false} onPress={() => latest.current.onPickSaved(p.id)}>
          <View style={{ alignItems: 'center' }}>
            {(p.quests > 0 || p.done > 0) && <Text style={{ backgroundColor: p.quests > 0 ? '#FFD166' : '#7ACFAB',
              borderRadius: 8, paddingHorizontal: 6, fontWeight: '900', color: p.quests > 0 ? '#5B4A5E' : '#FFFFFF',
              overflow: 'hidden' }}>{p.quests > 0 ? '!' : '✓'}</Text>}
            <View style={{ backgroundColor: p.visited ? '#FFE08A' : categories[p.category].color, borderRadius: 20,
              borderWidth: props.selected === p.id ? 3 : 2, borderColor: props.selected === p.id ? '#FF6B8B' : '#5B4A5E', padding: 6 }}>
              <Text style={{ fontSize: 18 }}>{p.visited ? '✅' : categories[p.category].emoji}</Text>
            </View>
            <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: '700', color: '#5B4A5E', maxWidth: 110 }}>{p.name}</Text>
          </View>
        </Marker>
      ))}
      {props.results.map(r => (
        <Marker key={'r' + (r.osm_ref ?? r.name + r.lat)} coordinate={{ latitude: r.lat, longitude: r.lng }}
          pinColor="#9D8DF1" title={r.name} onPress={() => latest.current.onPickPlace(r)} />
      ))}
      {[...(frame.destination ? [frame.destination] : []), ...props.active].map(pt => (
        <Marker key={'glow' + pt.join(',')} coordinate={coord(pt)} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
          <View style={{ width: 34, height: 34, borderRadius: 17, borderWidth: 3, borderColor: '#FFD166',
            backgroundColor: 'rgba(255,209,102,0.35)' }} />
        </Marker>
      ))}
      {frame.actors.map(a => {
        const near = frame.actors.filter(o => metres(o.point, a.point) < 12).map(o => o.id).sort();
        // Side by side: a few metres apart across the map, matching the web layout.
        const dx = (near.indexOf(a.id) - (near.length - 1) / 2) * 0.00009;
        return (
          <Marker key={a.id} coordinate={coord([a.point[0] + dx, a.point[1]])} anchor={{ x: 0.5, y: 0.92 }}
            tracksViewChanges onPress={() => latest.current.onCharacterTap(a.id)}>
            <View style={{ alignItems: 'center' }}>
              {!!a.speech && <Text style={{ backgroundColor: '#FFFDF6', borderWidth: 2, borderColor: '#4E3D55', borderRadius: 6,
                paddingHorizontal: 8, paddingVertical: 3, color: '#4E3D55', fontFamily: 'Jua', maxWidth: 180 }}>{a.speech.text}</Text>}
              {!!a.float && <Text style={{ color: '#E8A400', fontFamily: 'Jua', fontSize: 16 }}>{a.float.text}</Text>}
              <CharacterSprite who={a.who} action={a.action} facing={facingFor(a.heading)} scale={0.5} />
              <Text style={{ fontSize: 11, fontFamily: 'Jua', color: '#5B4A5E', backgroundColor: '#FFFFFF', borderWidth: 2,
                borderColor: a.avatar.accent, borderRadius: 8, paddingHorizontal: 6, overflow: 'hidden' }}>{a.name}</Text>
            </View>
          </Marker>
        );
      })}
    </MapView>
  );
}
