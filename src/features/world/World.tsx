import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Platform, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { level } from '@/features/gamification/rules';
import { useAdventure, type Ready } from '@/features/trips/useAdventure';
import { useUser } from '@/features/auth/user';
import { read, remember } from '@/services/offline';
import { member, type Quest } from '@/types/adventure';
import { avatarOf } from './characters';
import { doneQuests, lastSpot, located, openQuests, stamps } from './dex';
import { GameContext, useToast, type Game, type Panel, type Reward } from './game';
import { gpsMessage, useGps, useLiveShare } from './live';
import type { MapPlace } from './map-types';
import { metres, type LngLat } from './motion';
import { cityCentre, walkingRoute } from './network';
import { categories, type Picked } from './places';
import { Dock, PartyHud, type Hero } from './Hud';
import { Panels, panelTitle } from './panels/Panels';
import { RewardBurst } from './Reward';
import { Stage } from './stage';
import { worldStyle, worldTime } from './style';
import { Fab, Sheet, font, g, type Snap } from './ui';
import WorldMap from './WorldMap';

const SEOUL: LngLat = [126.978, 37.5665];
const buzz = () => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});

export default function World() {
  const me = useUser();
  const state = useAdventure();
  const { trip, data } = state;
  const insets = useSafeAreaInsets();
  const stage = useMemo(() => new Stage(), []);
  const params = useLocalSearchParams<{ place?: string }>();
  // Development-only handle for driving the stage from browser devtools.
  useEffect(() => {
    if (__DEV__ && Platform.OS === 'web') (globalThis as { __tripquest?: unknown }).__tripquest = {
      stage, style: () => worldStyle(worldTime()) };
  }, [stage]);

  const [panel, setPanel] = useState<Panel>({ type: 'home' });
  const [snap, setSnap] = useState<Snap>('peek');
  const [follow, setFollow] = useState(false);
  const [results, setResults] = useState<Picked[]>([]);
  const [center, setCenter] = useState<LngLat | null>(null);
  const [reward, setReward] = useState<Reward | null>(null);
  const toast = useToast(s => s.show);
  // Location sharing is an explicit per-trip opt-in remembered on this device.
  const sharingKey = 'share-' + me + '-' + trip?.id;
  const [sharingChoice, setSharingChoice] = useState<Record<string, boolean>>({});
  const sharing = sharingChoice[sharingKey] ?? read<boolean>(sharingKey) === true;
  const setSharing = useCallback((on: boolean) => {
    remember(sharingKey, on);
    setSharingChoice(prev => ({ ...prev, [sharingKey]: on }));
  }, [sharingKey]);

  // Where the world opens: my last stamp, any saved place, the trip city, then Seoul.
  const [cities, setCities] = useState<Record<string, LngLat>>({});
  const city = trip ? cities[trip.id] ?? read<LngLat>('centre-' + trip.id) ?? null : null;
  useEffect(() => {
    if (!trip || city) return;
    let live = true;
    cityCentre(trip.city, trip.country).then(c => {
      if (!c || !live) return;
      remember('centre-' + trip.id, c);
      setCities(prev => ({ ...prev, [trip.id]: c }));
    }).catch(() => {});
    return () => { live = false; };
  }, [trip, city]);
  const mine = data && me ? lastSpot(data, me) : undefined;
  const anyPlace = data?.places.find(located);
  const home: LngLat = mine ? [mine.lng!, mine.lat!] : anyPlace ? [anyPlace.lng!, anyPlace.lat!] : city ?? SEOUL;

  const focusOn = useCallback((point: LngLat, zoom?: number) => stage.look(point, zoom), [stage]);
  // Re-centre once per trip as better information arrives (snapshot, then geocoded city).
  const homeShown = useRef('');
  const homeKey = home.join(',') + trip?.id;
  const homeStage = (trip?.id ?? '') + (data ? 'd' : '') + (city ? 'c' : '');
  useEffect(() => {
    if (homeShown.current === homeStage) return;
    homeShown.current = homeStage;
    focusOn(home, 15.6);
  }, [homeStage]); // eslint-disable-line react-hooks/exhaustive-deps

  // Members become characters; each starts at the last place they visited.
  const placed = useRef('');
  useEffect(() => {
    const cast = data && me ? data.members.map((m, i) => ({
      id: m.user_id, avatar: avatarOf(m, i), me: m.user_id === me,
      name: m.nickname || (m.user_id === me ? '나' : '파트너'),
    })) : [{ id: me || 'guest', name: '나', avatar: avatarOf(undefined, 0), me: true }];
    stage.cast(cast, home);
    if (data && trip && placed.current !== trip.id) {
      placed.current = trip.id;
      for (const m of data.members) {
        const spot = lastSpot(data, m.user_id);
        stage.place([m.user_id], spot ? [spot.lng, spot.lat] : home);
      }
    } else if (!data) stage.place([me || 'guest'], home);
  }, [data?.members, me, trip?.id, stage, homeKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const live = useLiveShare(trip?.id, me, sharing, stage);
  const myId = me || 'guest';
  const gps = useGps((fix, first) => {
    const point: LngLat = [fix.longitude, fix.latitude];
    stage.gps(myId, point);
    live.publish(point, fix.accuracy);
    if (!first) return;
    // First fix: bring the camera to where I really am, even if that is far from the trip city.
    setFollow(true);
    focusOn(point, 17);
    if (trip && metres(point, home) > 30000) toast(`📍 지금은 ${trip.city}에서 멀리 있어요. 캐릭터를 현재 위치로 옮겼어요.`);
  });
  const gpsOn = gps.on;
  const switchGps = (on: boolean) => {
    if (on) { gps.start(); return; }
    gps.stop();
    stage.release(myId);
  };
  const precise = gps.state === 'on' && (gps.fix?.accuracy ?? 0) <= 100;
  const gpsNotice = precise ? '' : gpsMessage(gps.state, gps.fix);

  // When the partner completes or records something, their character cheers on my map too.
  const lastSeen = useRef<string | null>(null);
  useEffect(() => {
    const latest = data?.activity[0];
    if (!latest || !data) return;
    if (lastSeen.current === null) { lastSeen.current = latest.id; return; }
    if (latest.id === lastSeen.current) return;
    lastSeen.current = latest.id;
    if (latest.user_id === me) return;
    const who = member(data, latest.user_id);
    const what = { quest_status: '퀘스트를 진행했어요', record: '새 추억을 기록했어요', visit: '장소에 도착했어요',
      spot: '새 장소를 지도에 추가했어요', quest_create: '새 퀘스트를 만들었어요' }[latest.action];
    if (what) { toast(`${who}: ${what}`); stage.cheer([latest.user_id]); }
  }, [data, me, stage, toast]);

  const visited = useMemo(() => new Set(data ? stamps(data).map(s => s.place.id) : []), [data]);
  const quests = useMemo(() => data ? openQuests(data) : new Map<string, number>(), [data]);
  const finished = useMemo(() => data ? doneQuests(data) : new Map<string, number>(), [data]);
  const places: MapPlace[] = useMemo(() => (data?.places ?? []).filter(located).map(p => ({
    id: p.id, name: p.label || p.name || categories[p.category].label, category: p.category,
    lat: p.lat, lng: p.lng, visited: visited.has(p.id), quests: quests.get(p.id) ?? 0,
    done: finished.get(p.id) ?? 0, favorite: p.favorite,
  })), [data?.places, visited, quests, finished]);

  // Deep link from other screens (e.g. the itinerary) shows that place until the player opens something else.
  const [linkSeen, setLinkSeen] = useState<string | undefined>();
  const linked = params.place && params.place !== linkSeen ? data?.places.find(p => p.id === params.place) : undefined;
  const shownPanel: Panel = linked ? { type: 'place', saved: linked.id } : panel;
  const shownSnap: Snap = linked && snap === 'peek' ? 'half' : snap;
  useEffect(() => {
    if (linked && located(linked)) focusOn([linked.lng, linked.lat], 17);
  }, [linked, focusOn]);
  const open = useCallback((next: Panel, size: Snap = 'half') => {
    setLinkSeen(params.place);
    setPanel(next);
    setSnap(size);
  }, [params.place]);
  const resize = useCallback((size: Snap) => { setLinkSeen(params.place); setSnap(size); }, [params.place]);
  const ready: Ready | null = trip && data ? { ...state, trip, data } : null;

  const game: Game = {
    state, ready, me, stage, center,
    open, focus: focusOn, toast,
    showResults: setResults,
    savedPlace: id => id ? data?.places.find(p => p.id === id) : undefined,
    celebrate: r => { setReward(r); buzz(); },
    async saveSpot(picked) {
      const existing = picked.osm_ref ? data?.places.find(p => p.osm_ref === picked.osm_ref) : undefined;
      if (existing) return existing.id;
      const result = await state.act('spot', { name: picked.name, category: picked.category,
        lat: picked.lat, lng: picked.lng, osm_ref: picked.osm_ref ?? undefined });
      if (!result?.id) return null;
      await state.query.refetch();
      return result.id;
    },
    async travelTo(place) {
      const actor = me ? stage.get(me) : undefined;
      const from = actor?.point ?? home;
      const to: LngLat = [place.lng, place.lat];
      const travellers = stage.frame().actors.filter(a => a.me || a.mode !== 'gps').map(a => a.id);
      toast('🧭 ' + place.name + '(으)로 출발!');
      setFollow(true);
      resize('peek');
      const { path, routed } = await walkingRoute(from, to);
      if (!routed && path.length > 3) toast('도보 경로를 찾지 못해 직선으로 이동해요');
      stage.travel(travellers, path, () => {
        buzz();
        toast(`🎉 ${place.name} 도착!`);
        open({ type: 'place', saved: place.saved, picked: place.picked, arrived: true });
      });
    },
    async complete(quest: Quest) {
      const before = data?.xp ?? 0;
      const result = await state.act('quest_status', { id: quest.id, revision: quest.revision, status: 'COMPLETED' });
      if (result?.queued) { toast('📶 오프라인이에요. 연결되면 완료가 반영돼요.'); return; }
      if (!result?.delta) return;
      const ids = stage.frame().actors.map(a => a.id);
      stage.cheer(ids);
      setReward({ title: '퀘스트 완료!', lines: [quest.name], xp: result.delta,
        levelUp: level(before + result.delta).rank > level(before).rank });
      buzz();
      const place = quest.saved_id ? data?.places.find(p => p.id === quest.saved_id) : undefined;
      open({ type: 'record', saved: quest.saved_id, quest,
        kind: place ? categories[place.category].record : 'other' });
    },
  };

  // Me first, then my partner. Per-member XP comes from the snapshot; older servers only send the trip total.
  const heroes: Hero[] = data && me ? data.members.map((m, i) => ({
    id: m.user_id, name: m.nickname || (m.user_id === me ? '나' : '파트너'), avatar: avatarOf(m, i),
    xp: m.xp ?? data.xp, me: m.user_id === me, live: live.partners.includes(m.user_id),
  })).sort((a, b) => Number(b.me) - Number(a.me))
    : [{ id: 'guest', name: '나', avatar: avatarOf(undefined, 0), xp: null, me: true, live: false }];
  const together = data ? level(data.xp) : null;
  const closeReward = useCallback(() => setReward(null), []);
  const pending = data ? data.quests.filter(q => q.status !== 'COMPLETED' && q.status !== 'SKIPPED').length : 0;

  return (
    <GameContext.Provider value={game}>
      <View style={{ flex: 1, backgroundColor: '#F8F1E2' }}>
        <WorldMap stage={stage} home={home} places={places} results={results}
          selected={shownPanel.type === 'place' ? shownPanel.saved ?? null : null}
          follow={follow} onFollowChange={setFollow} onMove={setCenter} gps={gps.fix}
          onPickSaved={id => open({ type: 'place', saved: id })}
          onPickPlace={picked => {
            const existing = picked.osm_ref ? data?.places.find(p => p.osm_ref === picked.osm_ref) : undefined;
            open(existing ? { type: 'place', saved: existing.id } : { type: 'place', picked });
          }}
          onPickPoint={(lat, lng) => {
            if (!ready) return;
            open({ type: 'place', picked: { name: '', category: 'other', lat, lng, osm_ref: null } });
          }} />

        {/* HUD: trip, the two explorers, settings. Map tools sit on the right edge. */}
        <View pointerEvents="box-none" style={{ position: 'absolute', top: insets.top + 8, left: 10, right: 10, gap: 8 }}>
          <View pointerEvents="box-none" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Pressable accessibilityRole="button" accessibilityLabel="여행 선택" onPress={() => router.push('/trips')}
              style={{ flexShrink: 1, backgroundColor: 'rgba(255,253,247,0.94)', borderRadius: 16, borderWidth: 2,
                borderColor: g.line, paddingHorizontal: 12, paddingVertical: 6 }}>
              <Text numberOfLines={1} style={{ color: g.ink, fontFamily: font, fontSize: 15 }}>
                🗺️ {trip ? trip.name : me ? '여행을 골라 주세요' : 'TripQuest'} ▾
                {together ? <Text style={{ color: '#C98A00', fontSize: 12 }}>{'  '}👫 Lv.{together.rank}</Text> : null}
              </Text>
            </Pressable>
            <View style={{ flex: 1 }} />
            <Fab emoji="⚙️" label="설정" onPress={() => router.push('/settings')} />
          </View>
          <View pointerEvents="box-none" style={{ flexDirection: 'row' }}>
            <PartyHud heroes={heroes} onPress={() => ready ? open({ type: 'party' }) : open({ type: 'home' })} />
          </View>
        </View>

        <View pointerEvents="box-none" style={{ position: 'absolute', right: 10, top: insets.top + 140, gap: 10 }}>
          <Fab emoji="🎯" label="따라가기" active={follow} onPress={() => {
            const next = !follow;
            setFollow(next);
            const leader = stage.frame().leader;
            if (next && leader) focusOn(leader);
          }} />
          <Fab emoji="📡" label={gps.state === 'on' && gps.fix?.accuracy != null ? '±' + Math.round(gps.fix.accuracy) + 'm'
            : gps.state === 'asking' || gps.state === 'weak' ? '찾는 중' : '내 위치'} active={gpsOn} onPress={() => switchGps(!gpsOn)} />
        </View>

        <Toast top={insets.top + 140} extra={gpsOn ? gpsNotice : ''} />

        <Sheet snap={shownSnap} onSnap={resize} header={<View style={{ gap: 4 }}>
          <Dock panel={shownPanel} badge={pending} disabled={!ready} onOpen={next => open(next)} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ color: g.ink, fontFamily: font, fontSize: 15, flex: 1 }}>
              {['home', 'quests', 'dex', 'memories'].includes(shownPanel.type) ? '' : panelTitle(shownPanel)}</Text>
            <Text accessibilityRole="link" onPress={() => Linking.openURL('https://www.openstreetmap.org/copyright')}
              style={{ color: g.soft, fontSize: 9 }}>
              © OpenStreetMap{Platform.OS === 'web' ? ' · OpenFreeMap · OpenMapTiles' : ''}</Text>
          </View>
        </View>}>
          <Panels panel={shownPanel} sharing={sharing} setSharing={setSharing} gpsOn={gpsOn} setGpsOn={switchGps}
            partners={live.partners} />
        </Sheet>
        {reward && <RewardBurst reward={reward} onClose={closeReward} />}
      </View>
    </GameContext.Provider>
  );
}

function Toast({ top, extra }: { top: number; extra: string }) {
  const { message, at, clear } = useToast();
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(clear, 2800);
    return () => clearTimeout(timer);
  }, [message, at, clear]);
  const text = message || extra;
  if (!text) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top, left: 16, right: 76, alignItems: 'flex-start' }}>
      <Text accessibilityLiveRegion="polite" style={{ backgroundColor: 'rgba(78,61,85,0.9)', color: '#FFF', fontWeight: '800',
        paddingHorizontal: 14, paddingVertical: 9, borderRadius: 16, overflow: 'hidden' }}>{text}</Text>
    </View>
  );
}
