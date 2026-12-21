import { useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams } from 'expo-router';
import { useJoinRequests } from '@/features/trips/joins';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { level } from '@/features/gamification/rules';
import { pendingInvite } from '@/features/trips/invite';
import { useAdventure, type Ready } from '@/features/trips/useAdventure';
import { useUser } from '@/features/auth/user';
import { read, remember } from '@/services/offline';
import { color, radius, shadow, type } from '@/theme/tokens';
import { member, type Quest } from '@/types/adventure';
import { avatarOf, type Model } from './characters';
import { MapControls, SimControls, TabBar, TopBar, TAB_HEIGHT, type Hero } from './Chrome';
import { doneQuests, lastSpot, located, openQuests, stamps } from './dex';
import { GameContext, rootOf, tabSnap as snapFor, useReward, useToast, type Game, type Goal, type Panel, type Tab, type Where } from './game';
import { confirmAction } from '@/lib/dialog';
import { ago, clearLocation, isFresh, storeLocation, useMemberLocations, type Spot } from './locations';
import { iga } from '@/lib/korean';
import { gpsMessage, useGps, useLiveShare } from './live';
import type { MapPlace } from './map-types';
import { measure, metres, type LngLat } from './motion';
import { cityCentre, searchPlaces, walkingRoute } from './network';
import { categories, type Picked } from './places';
import { Panels, SheetHeader } from './panels/Panels';
import { distanceLabel, isOpen, needOf, phaseOf, planLine, questArt, typeOf, verified } from './quests';
import { photoKey } from './place-info';
import { RewardBurst } from './Reward';
import { Stage } from './stage';
import { worldStyle, worldTime } from './style';
import { PEEK, Sheet, type Snap } from './ui';
import WorldMap from './WorldMap';

const SEOUL: LngLat = [126.978, 37.5665];
/** Pin picture for a place with no quest yet. */
const placeArt = { food: 'bowl', cafe: 'drink', sight: 'binoculars', shop: 'bag', other: 'backpack' } as const;
const buzz = () => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
const tap = () => void Haptics.selectionAsync().catch(() => {});
const lines: Record<Model, string[]> = {
  boy: ['배고파… 뭐 먹으러 갈까?', '여기서 사진 하나 찍자!', '다리 아파… 조금만 쉬었다 가자', '오늘도 같이 와서 좋다',
    '다음 퀘스트 어디야?', '길 잃어도 괜찮아, 같이 있잖아', '지도는 내가 볼게!'],
  girl: ['우와 여기 너무 예쁘다!', '이거 같이 먹어볼래?', '사진 찍어줘~', '오늘 걸음 수 엄청나겠다',
    '같이 여행 와서 행복해', '다음은 카페 가자', '기념품 하나만 사자!'],
};

export default function World() {
  const me = useUser();
  const state = useAdventure();
  const { trip, data } = state;
  const insets = useSafeAreaInsets();
  const stage = useMemo(() => new Stage(), []);
  const params = useLocalSearchParams<{ place?: string; tab?: string; at?: string }>();
  const reduced = useReducedMotion();
  useEffect(() => stage.setReduced(reduced), [stage, reduced]);
  // Development-only handle for driving the stage from browser devtools (and exporting the style).
  useEffect(() => {
    if (__DEV__ && Platform.OS === 'web') (globalThis as { __tripquest?: unknown }).__tripquest = {
      stage, style: () => worldStyle(worldTime()) };
  }, [stage]);

  const [tab, setTabState] = useState<Tab>('map');
  const [panel, setPanel] = useState<Panel>({ type: 'home' });
  // Someone arriving from an invite link sees the sign-up / login form straight away.
  const [snap, setSnap] = useState<Snap>(() => !me && pendingInvite() ? 'full' : 'peek');
  const [follow, setFollow] = useState(false);
  const [results, setResults] = useState<(Picked & { address?: string })[]>([]);
  const [center, setCenter] = useState<LngLat | null>(null);
  const [nearby, setNearby] = useState<string | null>(null);
  const [goal, setGoal] = useState<Goal | null>(null);
  const toast = useToast(s => s.show);
  const reward = useReward(s => s.reward);
  const showReward = useReward(s => s.show);
  const closeReward = useReward(s => s.clear);
  // Location sharing is an explicit per-trip opt-in remembered on this device.
  const sharingKey = 'share-' + me + '-' + trip?.id;
  const [sharingChoice, setSharingChoice] = useState<Record<string, boolean>>({});
  const sharing = sharingChoice[sharingKey] ?? read<boolean>(sharingKey) === true;
  const setSharing = useCallback((on: boolean) => {
    remember(sharingKey, on);
    setSharingChoice(prev => ({ ...prev, [sharingKey]: on }));
    // Stopping sharing removes my last location from the server at once.
    if (!on && trip) void clearLocation(trip.id).catch(() => {});
  }, [sharingKey, trip]);
  const lastStored = useRef(0);
  const sharingRef = useRef(sharing);
  useEffect(() => { sharingRef.current = sharing; if (!sharing) lastStored.current = 0; }, [sharing]);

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

  // Where a partner with no visits of their own starts: the trip city, never my own last place.
  const away: LngLat = city ?? (anyPlace ? [anyPlace.lng!, anyPlace.lat!] : SEOUL);
  const awayRef = useRef(away);
  useEffect(() => { awayRef.current = away; });
  const focusOn = useCallback((point: LngLat, zoom?: number) => stage.look(point, zoom), [stage]);
  // Re-centre once per trip as better information arrives (snapshot, then geocoded city).
  const homeShown = useRef('');
  const homeKey = home.join(',') + trip?.id;
  const homeStage = (trip?.id ?? '') + (data ? 'd' : '') + (city ? 'c' : '');
  useEffect(() => {
    if (homeShown.current === homeStage) return;
    homeShown.current = homeStage;
    focusOn(home, 16.2);
  }, [homeStage]); // eslint-disable-line react-hooks/exhaustive-deps

  // Members become the couple's characters; each starts where they last visited.
  // Members already given a starting place on this trip. A partner who joins later gets theirs when they
  // appear (stage.cast alone would put a new character right beside me).
  const placed = useRef<{ trip: string; ids: Set<string> }>({ trip: '', ids: new Set() });
  useEffect(() => {
    const cast = data && me ? data.members.map((m, i) => {
      const look = avatarOf(m, i);
      return { id: m.user_id, avatar: look, who: look.model, me: m.user_id === me,
        name: member(data, m.user_id) };
    }) : [{ id: me || 'guest', name: '찬이', avatar: avatarOf(undefined, 0), who: 'boy' as const, me: true },
      { id: 'guest-partner', name: '혜지', avatar: avatarOf(undefined, 1), who: 'girl' as const, me: false }];
    stage.cast(cast, home);
    if (data && trip) {
      if (placed.current.trip !== trip.id) placed.current = { trip: trip.id, ids: new Set() };
      for (const m of data.members) {
        if (placed.current.ids.has(m.user_id)) continue;
        placed.current.ids.add(m.user_id);
        const spot = lastSpot(data, m.user_id);
        stage.place([m.user_id], spot ? [spot.lng, spot.lat] : m.user_id === me ? home : away);
      }
    } else if (!data) stage.place(cast.map(c => c.id), home);
  }, [data?.members, me, trip?.id, stage, homeKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Where the couple is right now, chosen on this device: together (a partner who is not sharing walks
  // beside me), apart (each shares their own location), or not said yet (never drawn beside me).
  const whereKey = 'where-' + me + '-' + trip?.id;
  const [whereChoice, setWhereChoice] = useState<Record<string, Where | null>>({});
  const stored = read<Where>(whereKey);
  const where: Where | null = whereKey in whereChoice ? whereChoice[whereKey]! : stored === 'together' || stored === 'apart' ? stored : null;
  const together = where === 'together';
  const togetherRef = useRef(together);
  useEffect(() => { togetherRef.current = together; }, [together]);

  // The partner asked to see each other's location (they chose "따로 있어요").
  const askRef = useRef<(user: string) => void>(() => {});
  const live = useLiveShare(trip?.id, me, sharing, stage, user => askRef.current(user));
  const partnersRef = useRef(live.partners);
  useEffect(() => { partnersRef.current = live.partners; }, [live.partners]);
  /** Partners who are not sharing: beside me if we are together, else faded at their last known place. */
  const spotsRef = useRef<Spot[]>([]);
  const placePartners = useCallback((gpsOn: boolean) => {
    if (!data) return;
    for (const m of data.members) {
      if (m.user_id === me || partnersRef.current.includes(m.user_id)) continue;
      const actor = stage.get(m.user_id);
      if (!actor) continue;
      if (!togetherRef.current && spotsRef.current.some(s => s.user_id === m.user_id)) continue;
      if (!gpsOn) { stage.revive(m.user_id); continue; }
      if (togetherRef.current) { stage.revive(m.user_id); continue; }
      if (actor.stale) continue;
      if (actor.mode === 'follow') {
        const spot = lastSpot(data, m.user_id);
        stage.place([m.user_id], spot ? [spot.lng, spot.lat] : awayRef.current);
      }
      stage.lost(m.user_id);
    }
    if (gpsOn && togetherRef.current) stage.follow();
    else stage.unfollow();
  }, [data, me, stage]);
  const setWhere = useCallback((next: Where | null) => {
    remember(whereKey, next ?? undefined);
    togetherRef.current = next === 'together';
    setWhereChoice(prev => ({ ...prev, [whereKey]: next }));
  }, [whereKey]);
  const myId = me || 'guest';
  const goalRef = useRef(goal);
  useEffect(() => { goalRef.current = goal; }, [goal]);
  const gps = useGps((fix, first) => {
    const point: LngLat = [fix.longitude, fix.latitude];
    stage.gps(myId, point, fix.accuracy);
    placePartners(true);
    live.publish(point, fix.accuracy);
    if (sharingRef.current && trip && Date.now() - lastStored.current > 60_000) {
      lastStored.current = Date.now();
      void storeLocation(trip.id, fix.latitude, fix.longitude, fix.accuracy ?? null).catch(() => { lastStored.current = 0; });
    }
    // Real travel: entering the check-in radius of the destination (or any open quest place) offers arrival.
    if (data && (fix.accuracy ?? 0) <= Math.max(60, data.radius)) {
      const open = openQuests(data);
      const close = data.places.filter(located).filter(p => open.has(p.id) || p.id === goalRef.current?.saved)
        .map(p => ({ p, d: metres(point, [p.lng, p.lat]) })).filter(x => x.d <= data.radius).sort((a, b) => a.d - b.d)[0];
      const id = close?.p.id ?? null;
      if (id && id !== nearby) {
        toast(`${close!.p.label || close!.p.name} 근처에 왔어요. 도착을 기록할 수 있어요`);
        stage.perform([myId], 'jump', 900);
        buzz();
      }
      setNearby(id);
    }
    if (!first) return;
    // First fix: bring the camera to where I really am, even if that is far from the trip city.
    setFollow(true);
    focusOn(point, 17);
    const hidden = data?.members.filter(m => m.user_id !== myId && !partnersRef.current.includes(m.user_id)) ?? [];
    const names = hidden.map(m => member(data!, m.user_id)).join(', ');
    if (trip && metres(point, home) > 30000) toast(`지금은 ${trip.city}에서 멀리 있어요. 캐릭터를 현재 위치로 옮겼어요.`);
    else if (hidden.length && togetherRef.current) toast(`${names}도 옆에서 같이 걸어요. 따로 있으면 ‘따로 있어요’를 눌러 주세요`);
    else if (hidden.length) toast(`${names}의 실제 위치는 몰라요. ${names}도 위치 공유를 켜면 지도에서 움직여요`);
  });
  const gpsOn = gps.on;
  // A partner who joins while my location is on is not here unless we said so: fade them where they start.
  useEffect(() => {
    if (gpsOn) placePartners(true);
  }, [data?.members.length, gpsOn]); // eslint-disable-line react-hooks/exhaustive-deps
  const switchGps = (on: boolean) => {
    if (on) { gps.start(); return; }
    gps.stop();
    stage.release(myId);
    placePartners(false);
    setNearby(null);
  };
  // Turning sharing on stores where I am right away, not only at the next fix.
  const fixNow = gps.fix;
  useEffect(() => {
    if (!sharing || !trip || !fixNow || Date.now() - lastStored.current < 60_000) return;
    lastStored.current = Date.now();
    void storeLocation(trip.id, fixNow.latitude, fixNow.longitude, fixNow.accuracy ?? null).catch(() => { lastStored.current = 0; });
  }, [sharing, trip, fixNow]);

  // Apart: each partner stands at their last shared location (live broadcasts, when they arrive, win).
  const apart = where === 'apart' && (data?.members.length ?? 0) > 1;
  const spots = useMemberLocations(trip?.id, apart);
  useEffect(() => {
    spotsRef.current = apart ? spots.data ?? [] : [];
    if (!apart || !data) return;
    for (const spot of spots.data ?? []) {
      if (live.partners.includes(spot.user_id) || !stage.get(spot.user_id)) continue;
      const point: LngLat = [spot.lng, spot.lat];
      if (isFresh(spot)) { stage.gps(spot.user_id, point); continue; }
      stage.place([spot.user_id], point);
      stage.lost(spot.user_id);
    }
  }, [apart, spots.data, live.partners, data, stage]);

  const partnerName = data ? data.members.filter(m => m.user_id !== me).map(m => member(data, m.user_id)).join(', ') || '파트너' : '파트너';
  /** Turn on my side of location sharing (and GPS, which it needs). */
  const shareMine = () => {
    setSharing(true);
    if (!gpsOn) gps.start();
  };
  /** "같이 있어요" / "따로 있어요". Apart goes straight to the location-sharing consent and asks the partner too. */
  const chooseWhere = (next: Where) => {
    setWhere(next);
    placePartners(gpsOn);
    if (next === 'together') {
      toast(gpsOn ? `${partnerName}도 내 옆에서 같이 걸어요` : `같이 다니는 중이에요. 내 위치를 켜면 둘이 함께 움직여요`);
      return;
    }
    const ask = () => {
      live.ask();
      void spots.refetch().then(({ data: found }) => {
        const spot = found?.[0];
        if (!spot) { toast(`${partnerName}에게 위치 공유를 요청했어요. ${partnerName}이 동의하면 지도에 실제 위치가 보여요`); return; }
        spotsRef.current = found!;
        stage.place([spot.user_id], [spot.lng, spot.lat]);
        if (!isFresh(spot)) stage.lost(spot.user_id);
        focusOn([spot.lng, spot.lat], 13);
        toast(`${member(data!, spot.user_id)} 위치(${ago(spot.at)})로 지도를 옮겼어요`);
      });
    };
    if (sharing && gpsOn) { ask(); return; }
    confirmAction('위치 공유에 동의할까요?',
      `따로 있을 때는 둘 다 위치를 공유해야 서로 어디 있는지 보여요. 내 위치는 ${partnerName}에게만 보이고, 앱을 닫아도 보이도록 마지막 위치 1곳만 저장돼요. 공유를 끄면 바로 지워져요.`,
      () => { shareMine(); ask(); }, '동의하고 켜기');
  };
  useEffect(() => {
    askRef.current = user => {
      if (!data) return;
      const who = member(data, user);
      setWhere('apart');
      placePartners(gpsOn);
      if (sharing && gpsOn) { toast(`${iga(who)} 따로 있어요. 서로의 위치를 공유하는 중이에요`); return; }
      confirmAction(`${iga(who)} 서로 위치를 보자고 해요`,
        `지금 따로 있대요. 동의하면 내 위치가 ${who}에게만 보이고, 앱을 닫아도 보이도록 마지막 위치 1곳만 저장돼요. 공유를 끄면 바로 지워져요.`,
        () => { setSharing(true); if (!gpsOn) gps.start(); }, '동의하고 켜기');
    };
  });

  const precise = gps.state === 'on' && (gps.fix?.accuracy ?? 0) <= 100;
  const gpsNotice = precise ? '' : gpsMessage(gps.state, gps.fix);

  // When the partner completes or records something, their character reacts on my map too.
  const lastSeen = useRef<string | null>(null);
  useEffect(() => {
    if (!data) return;
    const latest = data.activity[0];
    // The first snapshot only marks where we are; an empty history must not swallow the next event.
    if (lastSeen.current === null) { lastSeen.current = latest?.id ?? ''; return; }
    if (!latest || latest.id === lastSeen.current) return;
    lastSeen.current = latest.id;
    if (latest.user_id === me) return;
    const who = member(data, latest.user_id);
    const what = { quest_status: ['퀘스트를 진행했어요', 'celebrate'], record: ['새 추억을 기록했어요', 'photo'],
      visit: ['장소에 도착했어요', 'jump'], spot: ['새 장소를 지도에 추가했어요', 'love'],
      quest_create: ['새 퀘스트를 만들었어요', 'love'], join: ['여행에 참여했어요! 이제 같이 다녀요', 'love'] }[latest.action] as [string, 'celebrate'] | undefined;
    if (what) { toast(`${who}: ${what[0]}`); stage.perform([latest.user_id], what[1]); }
  }, [data, me, stage, toast]);

  // The partner added places they want to go: say so at once (the home banner and 가고 싶은 곳 keep it).
  const wishSeen = useRef<{ trip?: string; ids?: Set<string> }>({});
  useEffect(() => {
    if (!data || !trip) return;
    const ids = new Set(data.places.filter(p => p.favorite).map(p => p.id));
    const prior = wishSeen.current;
    wishSeen.current = { trip: trip.id, ids };
    if (prior.trip !== trip.id || !prior.ids) return;
    const added = data.places.filter(p => ids.has(p.id) && !prior.ids!.has(p.id) && p.created_by && p.created_by !== me);
    if (!added.length) return;
    const first = added[0]!;
    toast(`💗 ${iga(member(data, first.created_by!))} 가고 싶은 곳을 추가했어요: ${first.label || first.name}${added.length > 1 ? ` 외 ${added.length - 1}곳` : ''}`);
    stage.perform([first.created_by!], 'love');
    buzz();
  }, [data, trip, me, stage, toast]);

  // Level up and achievement unlocks, compared with what this screen saw last.
  const seen = useRef<{ trip?: string; level?: number; badges?: string[] }>({});
  useEffect(() => {
    if (!data || !trip || !me) return;
    const rank = level(data.xp).rank;
    const prior = seen.current;
    if (prior.trip === trip.id) {
      const unlocked = data.badges.filter(b => !prior.badges?.includes(b));
      if (prior.level != null && rank > prior.level) {
        showReward({ title: '커플 레벨 업!', lines: [`Lv.${prior.level} → Lv.${rank}`, ...unlocked], levelUp: true, kind: 'level' });
        stage.cheer(stage.frame().actors.map(a => a.id));
      } else if (unlocked.length) {
        showReward({ title: '배지 획득!', lines: unlocked, kind: 'badge' });
        stage.perform(stage.frame().actors.map(a => a.id), 'love');
      }
    }
    seen.current = { trip: trip.id, level: rank, badges: data.badges };
  }, [data, trip, me, stage, showReward]);

  // A place sheet that finds a photo stores it; redraw the pins when that happens.
  const queryClient = useQueryClient();
  const [photoTick, setPhotoTick] = useState(0);
  useEffect(() => queryClient.getQueryCache().subscribe(event => {
    if (event.type === 'updated' && event.action.type === 'success' && event.query.queryKey[0] === 'place-info') setPhotoTick(n => n + 1);
  }), [queryClient]);
  const visited = useMemo(() => new Set(data ? stamps(data).filter(s => !s.simulated).map(s => s.place.id) : []), [data]);
  const quests = useMemo(() => data ? openQuests(data) : new Map<string, number>(), [data]);
  const finished = useMemo(() => data ? doneQuests(data) : new Map<string, number>(), [data]);
  const places: MapPlace[] = useMemo(() => (data?.places ?? []).filter(located).map(p => {
    // The pin shows the place's photo once known, else the item of its first open (or any) quest.
    const quest = data!.quests.find(q => q.saved_id === p.id && isOpen(phaseOf(q, data!.visits)))
      ?? data!.quests.find(q => q.saved_id === p.id);
    return {
      id: p.id, name: p.label || p.name || categories[p.category].label, category: p.category,
      lat: p.lat, lng: p.lng, visited: visited.has(p.id), quests: quests.get(p.id) ?? 0,
      done: finished.get(p.id) ?? 0, favorite: p.favorite,
      photo: p.osm_ref ? read<string>(photoKey(p.osm_ref)) ?? null : null,
      art: quest ? questArt(quest.id, typeOf(quest, p)) : placeArt[p.category],
    };
  }), [data, visited, quests, finished, photoTick]); // eslint-disable-line react-hooks/exhaustive-deps -- photoTick re-reads stored photos
  const active: LngLat[] = useMemo(() => goal ? [goal.point] : [], [goal]);
  const plan = useMemo(() => data ? planLine(data) : [], [data]);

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
  const setTab = useCallback((next: Tab) => {
    tap();
    setLinkSeen(params.place);
    setTabState(next);
    setPanel(rootOf[next]);
    setSnap(snapFor[next]);
  }, [params.place]);
  // Other screens can open a tab (the trip list opens 우리 to invite and approve the partner).
  useEffect(() => {
    // A navigation request, not derived state: it runs once per request (params.at).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (params.tab === 'us' || params.tab === 'quests' || params.tab === 'memories' || params.tab === 'map') setTab(params.tab);
  }, [params.at]); // eslint-disable-line react-hooks/exhaustive-deps

  // Owner: someone asked to join. Checked often while I have no partner yet.
  const owner = !!trip && trip.owner_id === me;
  const requests = useJoinRequests(trip?.id, owner, (data?.members.length ?? 0) < 2);
  const asked = useRef<string[] | null>(null);
  useEffect(() => {
    const now = requests.data?.map(r => r.user_id);
    if (!now) return;
    const fresh = asked.current ? requests.data!.filter(r => !asked.current!.includes(r.user_id)) : [];
    asked.current = now;
    if (!fresh.length) return;
    toast(`${fresh[0]!.name || fresh[0]!.email || '누군가'}님이 여행 참여를 요청했어요. 우리 탭에서 승인해 주세요`);
    buzz();
  }, [requests.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const ready: Ready | null = trip && data ? { ...state, trip, data } : null;
  const myPoint = (): LngLat => gps.fix && gps.state === 'on' ? [gps.fix.longitude, gps.fix.latitude]
    : stage.get(myId)?.point ?? home;

  const pop = (ids: string[], xp?: number) => {
    stage.perform(ids, 'jump', 800);
    setTimeout(() => stage.cheer(ids), 800);
    if (xp) stage.pop(myId, `+${xp} XP`);
  };

  const game: Game = {
    state, ready, me, stage, center, tab, goal, live: gpsOn,
    where, chooseWhere, sharing, partners: live.partners, spots: apart ? spots.data ?? [] : [],
    open, setTab, focus: focusOn, toast, results,
    showResults: setResults,
    savedPlace: id => id ? data?.places.find(p => p.id === id) : undefined,
    celebrate: r => { showReward(r); buzz(); },
    async search(text) {
      const rows = await searchPlaces(text, center ?? home, trip?.country);
      setResults(rows);
      setTabState('map');
      open({ type: 'search' }, 'half');
      if (rows[0]) focusOn([rows[0].lng, rows[0].lat], 15.5);
    },
    async saveSpot(picked) {
      const existing = picked.osm_ref ? data?.places.find(p => p.osm_ref === picked.osm_ref) : undefined;
      if (existing) return existing.id;
      const result = await state.act('spot', { name: picked.name, category: picked.category,
        lat: picked.lat, lng: picked.lng, osm_ref: picked.osm_ref ?? undefined });
      if (!result?.id) return null;
      await state.query.refetch();
      return result.id;
    },
    async headTo(target) {
      if (target.quest && target.quest.status === 'NOT_STARTED' &&
        !await state.act('quest_status', { id: target.quest.id, revision: target.quest.revision, status: 'IN_PROGRESS' })) return;
      const from = myPoint();
      const to: LngLat = [target.lng, target.lat];
      setTabState('map');
      open({ type: 'home' }, 'peek');
      const { path, routed } = await walkingRoute(from, to);
      const length = measure(path).at(-1) ?? metres(from, to);
      stage.guide(path);
      setGoal({ quest: target.quest?.id, saved: target.saved, name: target.name, point: to, routed, metres: length });
      // Show both ends of the trip: midpoint, zoomed out by distance.
      const mid: LngLat = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
      focusOn(mid, Math.max(12.5, Math.min(17, 17.3 - Math.log2(Math.max(1, length / 120)))));
      toast(routed ? `${target.name}까지 도보 ${distanceLabel(length)} · 경로 미리보기로 함께 걸어가 볼 수 있어요`
        : `${target.name}까지 ${distanceLabel(length)} · 도보 경로가 없어 직선 계획선으로 보여요`);
    },
    preview() {
      const path = stage.frame().guide;
      const target = goalRef.current;
      if (!path || !target) return;
      const travellers = stage.frame().actors.filter(a => a.me || a.mode !== 'gps').map(a => a.id);
      setFollow(true);
      stage.travel(travellers, path, () => {
        buzz();
        stage.guide(null);
        toast(`${target.name}에 도착했어요 (미리보기)`);
        if (target.saved) open({ type: 'place', saved: target.saved, arrived: true, simulated: true }, 'half');
      });
    },
    async arrive(saved, simulated) {
      const place = data?.places.find(p => p.id === saved);
      if (!place || !data) return false;
      // The database decides whether this is a GPS-verified arrival from the fix sent with it.
      const fix = !simulated && gps.state === 'on' ? gps.fix : null;
      const near = !!fix && located(place) && metres([fix.longitude, fix.latitude], [place.lng, place.lat])
        <= data.radius + Math.min(fix.accuracy ?? 0, 50);
      const mine = data.visits.find(v => v.saved_id === saved && v.user_id === me);
      // A preview arrival becomes real, and a manual stamp becomes verified, when it is sent again.
      const send = !mine || (mine.simulated && !simulated) || (mine.manual && !mine.simulated && near);
      let xp: number | undefined;
      let checked = !!mine && verified(mine);
      if (send) {
        const result = await state.act('visit', { saved_id: saved, manual: !near, memo: '', simulated,
          ...(fix ? { gps: { lat: fix.latitude, lng: fix.longitude, ...(fix.accuracy != null ? { accuracy: fix.accuracy } : {}) } } : {}) });
        if (!result) return false;
        xp = result.delta;
        // Before 202612210001 the database stores the client's own judgement and does not answer it.
        checked = result.verified ?? (near && !simulated);
      }
      if (!simulated && !checked && data.quests.some(q => q.saved_id === saved && isOpen(phaseOf(q, data.visits))))
        toast(gps.state === 'on' ? '아직 장소 반경 밖이에요. 방문 도장만 찍었고, 퀘스트는 가까이 가서 도착을 누르면 완료할 수 있어요'
          : '위치 확인 없이 방문 도장만 찍었어요. 퀘스트를 완료하려면 위치를 켜고 장소 근처에서 도착을 눌러 주세요');
      const pair = stage.frame().actors.map(a => a.id);
      if (!stage.busy && located(place)) stage.place(pair.filter(id => stage.get(id)?.mode !== 'gps'), [place.lng, place.lat]);
      pop(pair, xp);
      stage.guide(null);
      buzz();
      showReward({ title: simulated ? '미리 도착!' : '도착!', kind: 'arrive', xp,
        lines: [place.label || place.name || '장소', simulated ? '미리보기 방문이라 경험치는 없어요' : '스탬프를 찍었어요'] });
      return true;
    },
    async complete(quest: Quest, fresh?: boolean) {
      // Right after a photo upload the snapshot in this closure is stale.
      const now = fresh ? (await state.query.refetch()).data ?? data : data;
      if (!now) return;
      const need = needOf(quest, now);
      if (need === 'arrival') {
        toast('실제로 그 장소에 도착해야 완료할 수 있어요. 위치를 켜고 근처에서 도착을 눌러 주세요');
        return;
      }
      if (need === 'photo') {
        // Add the photo to the quest's record if there already is one; otherwise write one with it.
        const written = now.experiences.find(e => e.quest_id === quest.id);
        const place = quest.saved_id ? now.places.find(p => p.id === quest.saved_id) : undefined;
        open(written ? { type: 'record', existing: written, proof: true } : { type: 'record', saved: quest.saved_id, quest, proof: true,
          kind: place ? categories[place.category].record : typeOf(quest) === 'food' ? 'food' : 'other' }, 'full');
        toast('사진을 올리면 퀘스트가 완료돼요');
        return;
      }
      const myXp = now.xp;
      const result = await state.act('quest_status', { id: quest.id, revision: quest.revision, status: 'COMPLETED' });
      if (result?.queued) { toast('오프라인이에요. 연결되면 완료가 반영돼요.'); return; }
      if (!result) return;
      if (goalRef.current?.quest === quest.id) { setGoal(null); stage.guide(null); }
      // Both jump, then cheer; the partner sends hearts.
      const ids = stage.frame().actors.map(a => a.id);
      pop(ids, result.delta);
      setTimeout(() => ids.filter(id => id !== myId).forEach(id => stage.perform([id], 'love', 2400)), 800);
      showReward({ title: '퀘스트 완료!', lines: [quest.name], xp: result.delta, kind: 'quest',
        levelUp: !!result.delta && level(myXp + result.delta).rank > level(myXp).rank });
      buzz();
      // The record with the proof photo already exists: show it rather than a blank form.
      const written = now.experiences.find(e => e.quest_id === quest.id);
      if (written) { open({ type: 'record', existing: written }, 'full'); return; }
      const place = quest.saved_id ? now.places.find(p => p.id === quest.saved_id) : undefined;
      open({ type: 'record', saved: quest.saved_id, quest, kind: place ? categories[place.category].record : 'other' }, 'full');
    },
    async setStatus(quest, status) {
      const result = await state.act('quest_status', { id: quest.id, revision: quest.revision, status });
      if (!result) return;
      if (goalRef.current?.quest === quest.id && status !== 'IN_PROGRESS') { setGoal(null); stage.guide(null); }
      toast(status === 'SKIPPED' ? '보류했어요. 언제든 다시 꺼낼 수 있어요' : status === 'NOT_STARTED'
        ? (quest.status === 'COMPLETED' ? '완료를 취소했어요' : '방문 예정으로 돌려놨어요') : '이동 중으로 바꿨어요');
    },
    clearGoal() { setGoal(null); stage.guide(null); stage.stop(); },
  };

  const tapCharacter = useCallback((id: string) => {
    const actor = stage.get(id);
    if (!actor) return;
    const pool = lines[actor.who];
    stage.say(id, pool[Math.floor(Math.random() * pool.length)]!);
    if (Math.random() < 0.35) stage.perform(stage.frame().actors.map(a => a.id), 'love', 1800);
    else stage.perform([id], 'jump', 700);
  }, [stage]);

  // Me first, then my partner.
  const heroes: Hero[] = data && me ? data.members.map((m, i) => {
    const look = avatarOf(m, i);
    return { id: m.user_id, name: member(data, m.user_id), model: look.model, accent: look.accent,
      me: m.user_id === me, live: live.partners.includes(m.user_id) };
  }).sort((a, b) => Number(b.me) - Number(a.me))
    : [{ id: 'guest', name: '찬이', model: 'boy', accent: '#7FB3D5', me: true, live: false },
      { id: 'guest-partner', name: '혜지', model: 'girl', accent: '#FF8FAB', me: false, live: false }];
  const tabBar = TAB_HEIGHT + insets.bottom;
  const topBar = insets.top + 108;

  return (
    <GameContext.Provider value={game}>
      <View style={{ flex: 1, backgroundColor: color.bg }}>
        <WorldMap stage={stage} home={home} places={places} results={results} active={active} plan={plan}
          selected={shownPanel.type === 'place' ? shownPanel.saved ?? null : null}
          follow={follow} onFollowChange={setFollow} onMove={setCenter} gps={gps.fix} onCharacterTap={tapCharacter}
          onPickSaved={id => { setTabState('map'); open({ type: 'place', saved: id }); }}
          onPickPlace={picked => {
            const existing = picked.osm_ref ? data?.places.find(p => p.osm_ref === picked.osm_ref) : undefined;
            setTabState('map');
            open(existing ? { type: 'place', saved: existing.id } : { type: 'place', picked });
          }}
          onPickPoint={(lat, lng) => {
            if (!ready) { toast('여행을 선택하면 지도에 나만의 장소를 만들 수 있어요'); return; }
            tap();
            setTabState('map');
            open({ type: 'place', picked: { name: '', category: 'other', lat, lng, osm_ref: null } });
          }}
          onTapEmpty={() => { if (panel.type === 'place' || panel.type === 'search') open(rootOf[tab], snapFor[tab]); }} />

        <TopBar top={insets.top} trip={trip} heroes={heroes} level={data ? level(data.xp) : null} />
        {snap === 'peek' && <MapControls bottom={tabBar + PEEK + 12} follow={follow} gps={gps.state} accuracy={gps.fix?.accuracy ?? null}
          onFollow={() => {
            const next = !follow;
            setFollow(next);
            const leader = stage.frame().leader;
            if (next && leader) focusOn(leader);
          }}
          onGps={() => switchGps(!gpsOn)} />}
        <SimControls stage={stage} top={topBar + 4} />
        <Toast top={topBar + 52} extra={gpsOn ? gpsNotice : ''} />

        <Sheet snap={shownSnap} onSnap={resize} bottom={tabBar} top={insets.top + 8} page={shownPanel}
          header={<SheetHeader panel={shownPanel} nearby={nearby} />}>
          <Panels panel={shownPanel} sharing={sharing} setSharing={setSharing} gpsOn={gpsOn} setGpsOn={switchGps}

            partners={live.partners} />
        </Sheet>
        <TabBar tab={tab} onTab={setTab} bottom={insets.bottom}
          badge={data ? data.quests.filter(q => q.status === 'NOT_STARTED' || q.status === 'IN_PROGRESS').length : 0} />
        {reward && <RewardBurst reward={reward} onClose={closeReward} />}
      </View>
    </GameContext.Provider>
  );
}

function Toast({ top, extra }: { top: number; extra: string }) {
  const { message, at, clear } = useToast();
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(clear, 3200);
    return () => clearTimeout(timer);
  }, [message, at, clear]);
  const text = message || extra;
  if (!text) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top, left: 16, right: 16, alignItems: 'center' }}>
      <Text accessibilityLiveRegion="polite" accessibilityRole="alert" style={{ backgroundColor: 'rgba(41,43,53,0.9)',
        color: '#FFFFFF', ...type.label, paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.md, overflow: 'hidden',
        maxWidth: 520, textAlign: 'center', ...shadow.float }}>
        {text}</Text>
    </View>
  );
}
