import { useQuery, useQueryClient } from '@tanstack/react-query';
import { cloud } from '@/lib/cloud';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useJoinRequests } from '@/features/trips/joins';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Linking, Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCoupleNews } from '@/features/character/couple';
import { useExpedition, useHiddenQuest, useTraveler, useTravelerNews } from '@/features/traveler/api';
import { pendingInvite } from '@/features/trips/invite';
import { destination, isOpen as isAhead, numberedDay, remaining, stopMarkers } from '@/features/itinerary/order';
import { useStops, type Gps } from '@/features/itinerary/useStops';
import { usePlanDay } from '@/stores/planDay';
import { useAdventure, type Ready } from '@/features/trips/useAdventure';
import { useUser } from '@/features/auth/user';
import { read, remember } from '@/services/offline';
import { color } from '@/theme/tokens';
import { member, placeName, type Item, type Quest } from '@/types/adventure';
import { blank } from '@/features/character/look';
import { avatarOf } from './characters';
import { backgroundUntil, type BackgroundState } from './background-policy';
import { backgroundConfig, backgroundState, foregroundSent, startBackground, stopBackground, updateBackground } from './background';
import { locationPrefs, myRoute, socialProblem, tripCodes, useProfile } from '@/features/social/api';
import { phaseOf as tripPhase, tripToday } from '@/features/trips/model';
import { MapControls, SimControls, TabBar, TopBar, TAB_HEIGHT, type Hero } from './Chrome';
import { doneQuests, lastSpot, located, openQuests, stamps } from './dex';
import { GameContext, rootOf, tabAlias, tabSnap as snapFor, tabs, useReward, useToast, type Game, type Goal, type Journey, type Panel, type Reward, type Tab, type Where } from './game';
import { confirmAction, notify, useDialogs } from '@/lib/dialog';
import { ago, clearLocation, isFresh, storeLocation, useMemberLocations, type Spot } from './locations';
import { iga, yeyo } from '@/lib/korean';
import { useGps, useLiveShare } from './live';
import type { MapPlace } from './map-types';
import { measure, metres, type LngLat } from './motion';
import { cityCentre, lookupPoint, searchPlaces, walkingRoute } from './network';
import { categories, savedMatch, type Picked } from './places';
import { knownCity } from './cities';
import { PickBar } from './GuidePopup';
import { openNights } from './guide';
import { LocationChip } from './LocationChip';
import { DayChip } from './StopCard';
import { myLocation } from './location-state';
import { laterKey, nextStep, prepare, preparing, type PrepId } from './prepare';
import { Toast } from './Toast';
import { stayQuest as stayQuestOf } from './required';
import { locationPermission } from '@/services/geo';
import { useBack } from '@/lib/useBack';
import { Coach, useTyping } from './Coach';
import { useConnection } from '@/stores/connection';
import { anchor } from '@/features/tutorial/anchors';
import { END, begin, dueGuide, settle, type Run } from '@/features/tutorial/engine';
import { guideOf, guides, type Facts } from '@/features/tutorial/guides';
import { closeGuide, openGuide, useTutorialBook, useTutorialStore } from '@/features/tutorial/store';
import { Panels, SheetHeader } from './panels/Panels';
import { distanceLabel, isOpen, needOf, phaseOf, planLine, questArt, typeOf, verified } from './quests';
import { photoKey } from './place-info';
import { LocationHelp, type LocationProblem } from './LocationHelp';
import { RewardBurst } from './Reward';
import { TogetherBanner } from './panels/TogetherBanner';
import { Stage } from './stage';
import { useCalm } from '@/lib/calm';
import { feel } from '@/lib/haptics';
import { useEffects } from '@/stores/effects';
import { actOf, sparkles } from '@/features/events/acts';
import { FOUND, SURPRISE } from '@/features/events/changes';
import { EventCard } from '@/features/events/EventCard';
import { specs, type Target, type TripEvent } from '@/features/events/kinds';
import { drop } from '@/features/events/queue';
import { change, did, emit, undid } from '@/features/events/store';
import type { Now } from '@/features/events/surprise';
import { answerOffer, forgetOffer, useTripEvents } from '@/features/events/useTripEvents';
import { DOUBT, plausible, wasError, type Sample } from './gps-policy';
import { useTripNotices } from './useTripNotices';
import { worldStyle, worldTime } from './style';
import { PEEK, Sheet, type Snap } from './ui';
import WorldMap from './WorldMap';
import { EVENING, hourIn, nightsOf, tripDays } from './stays';
import { AskBanner } from './panels/PlaceAsk';
import { ProposalBanner } from './panels/ProposalBanner';
import { answerAsk, askPlace, cancelAsk, useAsks } from './ask-api';
import { chat, waitingFor } from './asks';
import { answerProposal, propose as sendProposal, questProblem, useProposals, useStays, type Proposal } from './quest-api';
import { discover, markerOf, rowsOf, speedOf, todayProgress, trackerOrder, type Heard } from './quest-flow';

const SEOUL: LngLat = [126.978, 37.5665];
const noResults: Picked[] = [];
/** The door opened by itself already since the app started. */
let greeted = false;
const noProposals: Proposal[] = [];
const hasOffer = (list: Proposal[] | undefined, me: string) => !!list?.some(p => p.status === 'pending' && p.to_user === me);
/** Pin picture for a place with no quest yet. */
const placeArt = { food: 'bowl', cafe: 'drink', sight: 'binoculars', shop: 'bag', stay: 'backpack', transport: 'backpack', other: 'backpack' } as const;
const buzz = () => feel('success');
const tap = () => feel('tick');
/** Sheets with something half-written in them: no card slides over these. */
const writing = new Set<Panel['type']>(['record', 'quest-edit', 'quest-quick', 'quest-done', 'stay', 'schedule', 'search', 'ask', 'briefing']);
/** Things any character might say when tapped. Not tied to who they are. */
const lines = ['배고파… 뭐 먹으러 갈까?', '여기서 사진 하나 찍자!', '다리 아파… 조금만 쉬었다 가자', '오늘도 같이 와서 좋다',
  '다음 퀘스트 어디야?', '길 잃어도 괜찮아, 같이 있잖아', '우와 여기 너무 예쁘다!', '이거 같이 먹어볼래?', '사진 찍어줘~',
  '오늘 걸음 수 엄청나겠다', '다음은 카페 가자', '기념품 하나만 사자!'];
/** What two characters do when their people meet, by how I labelled the other person. */
const meeting = { lover: 'love', friend: 'celebrate', family: 'jump', other: 'jump' } as const;

/** What quest_create needs to make a deleted quest again. */
const remake = (q: Quest, shared: boolean) => ({ name: q.name, description: q.description ?? '', kind: q.kind, priority: q.priority, reward: q.reward, saved_id: q.saved_id,
  day: q.due, menu: q.menu ?? null, activity: q.activity ?? null, category: q.category ?? 'free', budget: q.budget ?? null, budget_currency: q.budget_currency ?? null,
  ...(shared ? { target: q.audience ?? 'all', assignees: q.audience === 'members' ? q.assignees ?? [] : [], proof: q.proof ?? 'auto', together: !!q.together } : {}) });

export default function World() {
  const me = useUser();
  const state = useAdventure();
  const { trip, data } = state;
  const insets = useSafeAreaInsets();
  const stage = useMemo(() => new Stage(), []);
  const params = useLocalSearchParams<{ place?: string; stop?: string; tab?: string; at?: string }>();
  const reduced = useCalm();
  useEffect(() => stage.setReduced(reduced), [stage, reduced]);
  // Development-only handle for driving the stage from browser devtools (and exporting the style).
  useEffect(() => {
    if (__DEV__ && Platform.OS === 'web') (globalThis as { __tripquest?: unknown }).__tripquest = {
      stage, emit, style: () => worldStyle(worldTime()) };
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
  // The quest tracker: a pinned quest (kept per trip on this device), the one chosen by swiping, and quests seen.
  const [pins, setPins] = useState<Record<string, string | null>>({});
  const [interacting, setInteracting] = useState(false);
  const [seenTick, setSeenTick] = useState(0);
  const toast = useToast(s => s.show);
  const reward = useReward(s => s.reward);
  /** Quests already celebrated on this device: a replayed answer or a Realtime duplicate never plays it twice. */
  const celebrated = useRef(new Set<string>());
  const showReward = useReward(s => s.show);
  const closeReward = useReward(s => s.clear);
  // Location sharing is a per-trip consent kept by the server (202612240001): it is on only while the trip is
  // ACTIVE, I agreed and I am not hiding. Older servers without that answer fall back to this device's choice.
  const profile = useProfile();
  const traveler = useTraveler();
  const sharingKey = 'share-' + me + '-' + trip?.id;
  const [sharingChoice, setSharingChoice] = useState<Record<string, boolean>>({});
  const phase = data?.trip?.phase ?? (trip ? tripPhase(trip) : 'PLANNING');
  const sharing = data?.me ? data.me.sharing : sharingChoice[sharingKey] ?? read<boolean>(sharingKey) === true;
  const applySharing = useCallback(async (changes: Parameters<typeof locationPrefs>[1], fallback: boolean) => {
    if (!trip) return;
    if (!data?.me) {
      remember(sharingKey, fallback);
      setSharingChoice(prev => ({ ...prev, [sharingKey]: fallback }));
      if (!fallback) void clearLocation(trip.id).catch(() => {});
      return;
    }
    try {
      await locationPrefs(trip.id, changes);
      await state.query.refetch();
    } catch (error) { notify('위치 설정을 바꾸지 못했어요', socialProblem(error)); }
  }, [trip, data?.me, sharingKey, state.query]);
  const lastStored = useRef(0);
  /** Starts this phone's GPS (set below, where the GPS lives). */
  const startGpsRef = useRef<() => void>(() => {});
  const sharingRef = useRef(sharing);
  const setSharing = useCallback((on: boolean) => {
    if (!trip) return;
    if (!on) { void applySharing({ consent: false }, false); return; }
    if (data?.me && phase !== 'ACTIVE') {
      notify('여행이 시작되면 공유할 수 있어요', phase === 'PLANNING'
        ? '계획 중에는 위치 없이 함께 준비해요. 여행 기간이 되거나 여행장이 ‘여행 시작’을 누르면 위치 공유를 켤 수 있어요.'
        : '끝났거나 취소된 여행이라 위치를 공유하지 않아요.');
      return;
    }
    const others = data ? data.members.filter(m => m.user_id !== me).map(m => member(data, m.user_id)).join(', ') : '';
    confirmAction('이 여행에서 내 위치를 공유할까요?',
      `${others || '이 여행의 메이트'}에게만 보여요. 다른 여행이나 친구에게는 보이지 않아요. 앱을 다시 열어도 보이도록 마지막 위치 1곳만 저장되고, `
      + '공유를 끄거나, 여행이 끝나거나, 여행에서 나가면 바로 지워져요. 언제든 잠시 숨길 수도 있어요.',
      () => {
        // Agreeing to share is agreeing to be located: without GPS nothing would be sent. Inside the tap, for iOS Safari.
        startGpsRef.current();
        void applySharing({ consent: true, hide_minutes: 0 }, true);
      }, '동의하고 켜기');
  }, [trip, data, me, phase, applySharing]);
  const hide = useCallback((minutes: number) => {
    void applySharing({ hide_minutes: minutes }, minutes === 0);
    void updateBackground({ hiddenUntil: minutes ? Date.now() + minutes * 60_000 : 0 });
  }, [applySharing]);

  // Background sharing: its own consent and OS permission ("항상"), only while ACTIVE and sharing.
  const [background, setBackgroundState] = useState<BackgroundState | null>(null);
  const refreshBackground = useCallback(() => { void backgroundState().then(setBackgroundState); }, []);
  useEffect(() => {
    refreshBackground();
    const sub = AppState.addEventListener('change', next => { if (next === 'active') refreshBackground(); });
    return () => sub.remove();
  }, [refreshBackground]);
  const wantBackground = !!(trip && data?.me && phase === 'ACTIVE' && data.me.consent && data.me.background);
  // On every launch and change: stop what the server no longer allows; restart what it allows but the OS lost.
  useEffect(() => {
    if (!trip || !data?.me || !me) return;
    const config = backgroundConfig();
    if (!wantBackground) {
      if (config?.trip === trip.id) void stopBackground().then(refreshBackground);
      return;
    }
    void backgroundState().then(state => {
      if (state.running && state.config?.trip === trip.id) return;
      if (state.permission !== 'granted') return;
      void startBackground({ trip: trip.id, user: me, saver: config?.saver ?? false, until: backgroundUntil(trip.end_date),
        hiddenUntil: data.me?.hidden_until ? Date.parse(data.me.hidden_until) : 0 }).then(refreshBackground);
    });
  }, [wantBackground, trip, data?.me, me, refreshBackground]);
  const setBackground = useCallback((on: boolean) => {
    if (!trip || !me || !data?.me) return;
    if (!on) {
      void stopBackground().then(refreshBackground);
      void applySharing({ background: false }, false);
      return;
    }
    if (Platform.OS === 'web') { notify('앱에서만 쓸 수 있어요', '웹 브라우저는 화면이 꺼지면 위치를 보낼 수 없어요. iPhone 앱을 설치해 주세요.'); return; }
    if (phase !== 'ACTIVE' || !data.me.consent) { notify('먼저 위치 공유를 켜 주세요', '여행 중에 위치 공유에 동의한 다음 백그라운드 공유를 켤 수 있어요.'); return; }
    confirmAction('앱을 닫아도 위치를 공유할까요?',
      '화면이 잠겨 있거나 카메라·카카오톡·다른 지도 앱을 쓰는 동안에도 이 여행의 메이트에게 내 위치가 보여요. '
      + 'iPhone이 “항상 허용” 권한을 물으면 허용해 주세요. 상단에 위치 사용 표시가 보이고, 배터리를 더 써요(절전 모드로 줄일 수 있어요). '
      + '여행이 끝나거나, 여행에서 나가거나, 로그아웃하거나, 여기서 끄면 바로 멈춰요. 앱을 완전히 종료(위로 밀어 닫기)하면 iOS가 멈춰요.',
      () => void (async () => {
        const result = await startBackground({ trip: trip.id, user: me, saver: backgroundConfig()?.saver ?? false,
          until: backgroundUntil(trip.end_date) });
        refreshBackground();
        if (result === 'on') { await applySharing({ background: true }, false); toast('앱을 닫아도 위치를 공유해요'); return; }
        if (result === 'unsupported') { notify('이 앱에서는 쓸 수 없어요', 'Expo Go에서는 백그라운드 위치가 동작하지 않아요. 개발 빌드나 설치된 앱에서 켜 주세요.'); return; }
        confirmAction('위치 권한을 “항상”으로 바꿔 주세요',
          result === 'denied' ? '위치 권한이 꺼져 있어요. 설정 › TripQuest › 위치에서 “항상”과 “정확한 위치”를 켜 주세요.'
            : 'iPhone 설정 › TripQuest › 위치에서 “항상”을 고르고 “정확한 위치”를 켜 주세요. 돌아오면 다시 켜 주세요.',
          () => void Linking.openSettings(), '설정 열기');
      })(), '동의하고 켜기');
  }, [trip, me, data?.me, phase, applySharing, refreshBackground]); // eslint-disable-line react-hooks/exhaustive-deps
  const setSaver = useCallback((on: boolean) => {
    void updateBackground({ saver: on }).then(refreshBackground);
    toast(on ? '절전 모드: 60m마다, 대략적인 위치로 보내요' : '일반 모드: 15m마다 정확한 위치로 보내요');
  }, [refreshBackground]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { sharingRef.current = sharing; if (!sharing) lastStored.current = 0; }, [sharing]);

  // Where the world opens: my last stamp, any saved place, the trip city, then Seoul.
  const [cities, setCities] = useState<Record<string, LngLat>>({});
  const city = trip ? cities[trip.id] ?? knownCity(trip.city) ?? read<LngLat>('centre-' + trip.id) ?? null : null;
  useEffect(() => {
    if (!trip || city) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // One lost request must not leave the trip in the fallback city.
    const find = (tries: number) => cityCentre(trip.city, trip.country).then(c => {
      if (!c || !live) return;
      remember('centre-' + trip.id, c);
      setCities(prev => ({ ...prev, [trip.id]: c }));
    }).catch(() => { if (live && tries > 1) timer = setTimeout(() => void find(tries - 1), 4000); });
    void find(4);
    return () => { live = false; clearTimeout(timer); };
  }, [trip, city]);
  const mine = data && me ? lastSpot(data, me) : undefined;
  const anyPlace = data?.places.find(located);
  const home: LngLat = mine ? [mine.lng!, mine.lat!] : anyPlace ? [anyPlace.lng!, anyPlace.lat!] : city ?? SEOUL;

  // Where a partner with no visits of their own starts: the trip city, never my own last place.
  const away: LngLat = city ?? (anyPlace ? [anyPlace.lng!, anyPlace.lat!] : SEOUL);
  const awayRef = useRef(away);
  useEffect(() => { awayRef.current = away; });
  const focusOn = useCallback((point: LngLat, zoom?: number, lift?: boolean) => stage.look(point, zoom, lift), [stage]);
  // Re-centre once per trip as better information arrives (snapshot, then geocoded city).
  const homeShown = useRef('');
  /** The map was moved by hand ('hand') or taken to a chosen place ('place'): late information leaves it alone. */
  const touched = useRef<'hand' | 'place' | null>(null);
  const centred = useRef(false);
  const homeKey = home.join(',') + trip?.id;
  const homeStage = (trip?.id ?? '') + (data ? 'd' : '') + (city ? 'c' : '');
  useEffect(() => {
    if (homeShown.current === homeStage) return;
    // Late information must not pull the map from under someone, except away from the fallback city (Seoul).
    if (!homeShown.current.startsWith(trip?.id ?? '-')) { touched.current = null; centred.current = false; }
    homeShown.current = homeStage;
    if (touched.current === 'place' || (touched.current && centred.current)) return;
    centred.current = !!(mine || anyPlace || city);
    focusOn(home, 16.2);
  }, [homeStage]); // eslint-disable-line react-hooks/exhaustive-deps

  // Members become the couple's characters; each starts where they last visited.
  // Members already given a starting place on this trip. A partner who joins later gets theirs when they
  // appear (stage.cast alone would put a new character right beside me).
  const placed = useRef<{ trip: string; ids: Set<string> }>({ trip: '', ids: new Set() });
  useEffect(() => {
    // Who is "me" is always the signed-in account; everyone else is another traveller, whatever their look.
    const own = profile.data ? { look: profile.data.look, avatar: null } : undefined;
    const cast = data && me ? data.members.map(m => {
      const look = avatarOf(m);
      return { id: m.user_id, avatar: look, who: look.model, me: m.user_id === me,
        name: member(data, m.user_id) };
    }) : [{ id: me || 'guest', name: profile.data?.nickname || '나', avatar: avatarOf(own), who: avatarOf(own).model, me: true }];
    stage.cast(cast, home);
    if (data && trip) {
      if (placed.current.trip !== trip.id) placed.current = { trip: trip.id, ids: new Set() };
      for (const m of data.members) {
        if (placed.current.ids.has(m.user_id)) continue;
        // Until the trip city is known everyone waits at the fallback; the real start replaces it.
        if (mine || anyPlace || city) placed.current.ids.add(m.user_id);
        const spot = lastSpot(data, m.user_id);
        stage.place([m.user_id], spot ? [spot.lng, spot.lat] : m.user_id === me ? home : away);
      }
    } else if (!data) stage.place(cast.map(c => c.id), home);
  }, [data?.members, me, trip?.id, stage, homeKey, profile.data?.look, profile.data?.nickname]); // eslint-disable-line react-hooks/exhaustive-deps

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
  const memberIds = useMemo(() => data?.members.map(m => m.user_id), [data?.members]);
  // With route recording on, my map starts from the route the server kept (it survives app restarts).
  const recording = !!data?.me?.record_route;
  useEffect(() => {
    if (!recording || !trip?.id) return;
    let live = true;
    myRoute(trip.id).then(points => { if (live) stage.seedTrail(points); }).catch(() => undefined);
    return () => { live = false; };
  }, [recording, trip?.id, stage]);
  const live = useLiveShare(phase === 'COMPLETED' || phase === 'CANCELLED' ? undefined : trip?.id, me, sharing, stage,
    user => askRef.current(user), memberIds);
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
  const stayIdsRef = useRef<Set<string>>(new Set());
  /** Places of today's stops still ahead: being near one suggests clearing it, and never does it by itself. */
  const stopsRef = useRef<Set<string>>(new Set());
  useEffect(() => { goalRef.current = goal; }, [goal]);
  // Nearby discovery reuses the GPS fixes already coming in: no extra location or Places requests.
  const heard = useRef<Heard>(new Map());
  const lastFix = useRef<{ point: LngLat; at: number } | null>(null);
  /** How I move now, for the surprise quests; and a jump that a second reading has yet to confirm. */
  const moving = useRef<{ speed: number | null; at: number }>({ speed: null, at: 0 });
  const doubt = useRef<{ from: Sample; jump: Sample; keys: string[] } | null>(null);
  const sampled = useRef<Sample | null>(null);
  const gps = useGps((fix, first) => {
    const point: LngLat = [fix.longitude, fix.latitude];
    const speed = speedOf(lastFix.current, { point, at: Date.now() });
    lastFix.current = { point, at: Date.now() };
    moving.current = { speed, at: Date.now() };
    // A reading far from the last one may be an error. What it says waits a moment, and is taken back if the next one disagrees.
    const sample: Sample = { lat: fix.latitude, lng: fix.longitude, accuracy: fix.accuracy ?? null, at: Date.now() };
    const before = sampled.current;
    if (doubt.current && wasError(doubt.current.from, doubt.current.jump, sample)) { const { keys } = doubt.current; change(q => drop(q, keys)); }
    doubt.current = before && !plausible(before, sample) ? { from: before, jump: sample, keys: [] } : null;
    if (sample.accuracy == null || sample.accuracy <= 80) sampled.current = sample;
    const tell = (event: Omit<TripEvent, 'at' | 'scope'>) => {
      doubt.current?.keys.push(event.key);
      emit({ ...event, at: Date.now(), scope: 'me', who: [myId], ...(doubt.current ? { readyAt: Date.now() + DOUBT } : {}) });
    };
    if (data && trip && me && read<boolean>('discovery-off-' + me) !== true) {
      const found = discover(rowsOf(data, me, point), heard.current, Date.now(), fix.accuracy ?? null, data.radius, speed, tripToday(trip));
      if (found) {
        heard.current.set(found.row.quest.id, { stage: found.stage, at: Date.now() });
        const name = found.row.place?.label || found.row.place?.name || found.row.quest.name;
        // Arrival has its own message below (with the check-in radius); near and close speak here.
        const quest = found.row.quest, far = distanceLabel(found.row.distance ?? 0);
        if (found.stage === 'near') tell({ key: 'near:' + quest.id, kind: 'near', again: 3 * 3600_000, title: '근처에 진행할 수 있는 퀘스트가 있어요', body: `${quest.name} · ${far}`,
          target: { type: 'quest', id: quest.id } });
        if (found.stage === 'close') tell({ key: 'close:' + quest.id, kind: 'close', again: 30 * 60_000, title: '거의 도착했어요', say: `거의 다 왔어! ${name}까지 ${far}` });
      }
    }
    stage.gps(myId, point, fix.accuracy);
    placePartners(true);
    live.publish(point, fix.accuracy);
    if (sharingRef.current) foregroundSent();
    if (sharingRef.current && trip && Date.now() - lastStored.current > 60_000) {
      lastStored.current = Date.now();
      void storeLocation(trip.id, fix.latitude, fix.longitude, fix.accuracy ?? null).catch(() => { lastStored.current = 0; });
    }
    // Real travel: entering the check-in radius of the destination (or any open quest place) offers arrival.
    if (data && (fix.accuracy ?? 0) <= Math.max(60, data.radius)) {
      const open = openQuests(data);
      const close = data.places.filter(located).filter(p => open.has(p.id) || stopsRef.current.has(p.id) || p.id === goalRef.current?.saved || stayIdsRef.current.has(p.id))
        .map(p => ({ p, d: metres(point, [p.lng, p.lat]) })).filter(x => x.d <= data.radius).sort((a, b) => a.d - b.d)[0];
      const id = close?.p.id ?? null;
      if (id && id !== nearby && stayIdsRef.current.has(id) && trip) {
        // Back at the 묵을곳 in the evening: offer to wrap up the day, once a day. Nothing ends by itself.
        const day = tripToday(trip), key = 'day-end-' + trip.id;
        const hour = hourIn(trip.timezone);
        if (hour != null && hour >= EVENING && read<string>(key) !== day && phase === 'ACTIVE') {
          remember(key, day);
          stage.perform([myId], 'jump', 900);
          setPanel({ type: 'day-end', day });
          setSnap('half');
        }
        tell({ key: 'stay:' + id, kind: 'stay', again: 2 * 3600_000, title: '묵을곳에 돌아왔어요', body: hour != null && hour >= EVENING ? '오늘도 수고했어요' : '잠깐 쉬었다 가요',
          point: [close!.p.lng, close!.p.lat] });
      } else if (id && id !== nearby) {
        const here = data.quests.find(q => q.saved_id === close!.p.id && isOpen(phaseOf(q, data.visits)));
        const kind = here ? typeOf(here, close!.p) : null;
        tell({ key: 'arrive:' + id, kind: 'arrive', again: 30 * 60_000, title: '도착했어요!', point: [close!.p.lng, close!.p.lat], target: { type: 'place', id, arrived: true }, action: '도착 기록',
          body: `${close!.p.label || close!.p.name} 근처에 왔어요. ` + (kind === 'photo' ? '여기서 사진을 남겨볼까요?' : kind === 'food' ? '맛있게 먹고 기록을 남겨볼까요?' : '도착을 기록할 수 있어요') });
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
    else if (hidden.length && togetherRef.current) toast(`${names}도 옆에서 같이 걸어요`, { label: '따로 있어요', run: () => chooseWhere('apart') });
    else if (hidden.length) toast(`${names}의 실제 위치는 몰라요. ${names}도 위치 공유를 켜면 지도에서 움직여요`);
  });
  const gpsOn = gps.on;
  // GPS lost (permission taken away, no signal source): stop repeating my last position to mates.
  const gpsLost = gps.state === 'denied' || gps.state === 'unavailable' || gps.state === 'insecure' || gps.state === 'unsupported';
  const pauseLive = live.pause;
  useEffect(() => { if (gpsLost) pauseLive(); }, [gpsLost, pauseLive]);
  const sending = sharing && (gps.state === 'on' || gps.state === 'weak');
  // GPS asked for but the permission or the phone's location is off: say which, and open that settings screen.
  const [helpClosed, setHelpClosed] = useState(false);
  const gpsWorking = gps.state === 'on' || gps.state === 'weak' || gps.state === 'asking';
  const gpsOffKey = 'gps-off-' + me;
  const startGps = () => { setHelpClosed(false); remember(gpsOffKey, undefined); gps.start(); };
  useEffect(() => { startGpsRef.current = () => { if (!gpsWorking) startGps(); }; });
  const locationProblem: LocationProblem | null = !helpClosed && (gps.state === 'denied' || gps.state === 'unavailable') ? gps.state : null;
  const gpsStart = gps.start;
  // Back from Settings: try again at once, so turning it on there is all it takes.
  useEffect(() => {
    if (!locationProblem) return;
    const sub = AppState.addEventListener('change', next => { if (next === 'active') gpsStart(); });
    return () => sub.remove();
  }, [locationProblem, gpsStart]);
  // Sharing is a choice that lasts until I end it, so opening the app again carries on sending, unless I turned GPS off
  // myself or the phone would have to ask first (then the map says that nothing is being sent).
  const gpsIdle = gps.state === 'off';
  useEffect(() => {
    if (!sharing || !gpsIdle || read<boolean>(gpsOffKey)) return;
    let current = true;
    void locationPermission().then(answer => { if (current && answer === 'granted') gpsStart(true); });
    return () => { current = false; };
  }, [sharing, gpsIdle, gpsOffKey, gpsStart]);
  // A partner who joins while my location is on is not here unless we said so: fade them where they start.
  useEffect(() => {
    if (gpsOn) placePartners(true);
  }, [data?.members.length, gpsOn]); // eslint-disable-line react-hooks/exhaustive-deps
  const switchGps = (on: boolean) => {
    if (on) { startGps(); return; }
    remember(gpsOffKey, true);
    gps.stop();
    live.pause();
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

  // Each partner who shares stands at their last shared location (live broadcasts, when they arrive, win). Only when we
  // said we are together do they walk beside me instead. Not having answered that question must not hide them.
  const others = (data?.members.length ?? 1) - 1;
  const watching = !together && others > 0 && phase === 'ACTIVE';
  const spots = useMemberLocations(trip?.id, watching, live.partners.length >= others);
  const refetchSpots = spots.refetch;
  const stoppedSince = live.stoppedSince;
  const liveCount = useRef(0);
  useEffect(() => {
    // Someone stopped being live: ask the server at once whether they still share and where they were last.
    if (watching && live.partners.length < liveCount.current) void refetchSpots();
    liveCount.current = live.partners.length;
  }, [live.partners, watching, refetchSpots]);
  useEffect(() => {
    const before = spotsRef.current;
    spotsRef.current = watching ? spots.data ?? [] : [];
    if (!watching || !data) return;
    // They stopped sharing: no position is current any more.
    for (const old of before) if (!spotsRef.current.some(s => s.user_id === old.user_id) && !live.partners.includes(old.user_id)) stage.lost(old.user_id);
    for (const spot of spots.data ?? []) {
      if (live.partners.includes(spot.user_id) || !stage.get(spot.user_id)) continue;
      const point: LngLat = [spot.lng, spot.lat];
      if (isFresh(spot) && !stoppedSince(spot.user_id, spot.at)) { stage.gps(spot.user_id, point); continue; }
      stage.place([spot.user_id], point);
      stage.lost(spot.user_id);
    }
  }, [watching, spots.data, live.partners, data, stage, stoppedSince]);

  const partnerName = data ? data.members.filter(m => m.user_id !== me).map(m => member(data, m.user_id)).join(', ') || '메이트' : '메이트';
  /** Turn on my side of location sharing (and GPS, which it needs). */
  const shareMine = () => {
    setSharing(true);
    if (!gpsWorking) startGps();
  };
  /** "같이 있어요" / "따로 있어요". Apart goes straight to the location-sharing consent and asks the partner too. */
  const chooseWhere = (next: Where) => {
    setWhere(next);
    placePartners(gpsOn);
    if (next === 'together') {
      // Walking together needs my own location: turn it on now (inside the tap, so iOS shows its prompt).
      if (!gpsWorking) startGps();
      toast(`${partnerName}도 내 옆에서 같이 걸어요`);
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
    shareMine();
    ask();
  };
  useEffect(() => {
    askRef.current = user => {
      if (!data) return;
      const who = member(data, user);
      setWhere('apart');
      placePartners(gpsOn);
      if (sharing && gpsOn) { toast(`${iga(who)} 따로 있어요. 서로의 위치를 공유하는 중이에요`); return; }
      toast(`${iga(who)} 서로 위치를 보자고 해요`, { label: '공유 켜기', run: () => setSharing(true) });
    };
  });

  useTripNotices(data, trip, me, stage);

  // A place sheet that finds a photo stores it; redraw the pins when that happens.
  const queryClient = useQueryClient();
  const [photoTick, setPhotoTick] = useState(0);
  useEffect(() => queryClient.getQueryCache().subscribe(event => {
    if (event.type === 'updated' && event.action.type === 'success' && event.query.queryKey[0] === 'place-info') setPhotoTick(n => n + 1);
  }), [queryClient]);
  const today = trip ? tripToday(trip) : '';
  const pinKey = 'pin-' + me + '-' + trip?.id;
  const pinnedRaw = pinKey in pins ? pins[pinKey]! : read<string>(pinKey) ?? null;
  const seenKey = 'seen-' + me + '-' + trip?.id;
  const seen = useMemo(() => new Set(read<string[]>(seenKey) ?? []), [seenKey, seenTick]); // eslint-disable-line react-hooks/exhaustive-deps
  const markSeen = useCallback((ids: string[]) => {
    const now = new Set(read<string[]>(seenKey) ?? []);
    if (ids.every(id => now.has(id))) return;
    ids.forEach(id => now.add(id));
    remember(seenKey, [...now].slice(-500));
    setSeenTick(n => n + 1);
  }, [seenKey]);
  const order = useMemo(() => data && me ? trackerOrder(rowsOf(data, me, stage.here()), pinnedRaw, today) : [],
    [data, me, pinnedRaw, today, stage, goal, !!gps.fix]); // eslint-disable-line react-hooks/exhaustive-deps -- goal, fix: re-read my point after moving and once it is known
  // The quest being tracked is kept per trip on this device, so a relaunch goes on with the same goal.
  const trackKey = me && trip ? 'track-' + me + '-' + trip.id : '';
  const [tracks, setTracks] = useState<Record<string, string>>({});
  const trackChoice = trackKey ? tracks[trackKey] ?? read<string>(trackKey) ?? null : null;
  const setTrackChoice = (id: string) => {
    if (!trackKey) return;
    remember(trackKey, id);
    setTracks(prev => ({ ...prev, [trackKey]: id }));
  };
  const pinned = pinnedRaw && order.some(r => r.quest.id === pinnedRaw) ? pinnedRaw : null;
  const tracked = pinned ?? (trackChoice && order.some(r => r.quest.id === trackChoice) ? trackChoice : order[0]?.quest.id ?? null);
  const trackedRow = order.find(r => r.quest.id === tracked);
  const proposals = useProposals(trip && data ? trip.id : undefined);
  const asks = useAsks(trip && data ? trip.id : undefined);
  // Opening the quest book counts as seeing every quest in it: their "!" badges turn into kind badges.
  const stays = useStays(trip && data ? trip.id : undefined);
  const required = useMemo(() => trip && stays.isSuccess && (data?.schema ?? 0) >= 4 && (phase === 'PLANNING' || phase === 'ACTIVE')
    ? stayQuestOf(trip, stays.data) : null, [trip, stays.isSuccess, stays.data, data?.schema, phase]);
  // Done by any of us, it is done for all: say so on every phone, once, when it happens in front of us.
  const stayDone = useRef<{ trip: string; done: boolean } | null>(null);
  useEffect(() => {
    if (!required || !trip) return;
    if (stayDone.current?.trip === trip.id && !stayDone.current.done && required.done) toast('필수 퀘스트 완료! 우리의 묵을곳을 모두 정했어요');
    stayDone.current = { trip: trip.id, done: required.done };
  }, [required, trip, toast]);
  const visited = useMemo(() => new Set(data ? stamps(data).filter(s => !s.simulated).map(s => s.place.id) : []), [data]);
  /** Where I have been myself: a mate's visit does not clear a place on my map. */
  const been = useMemo(() => new Set((data?.visits ?? []).filter(v => v.user_id === me && !v.simulated).map(v => v.saved_id)), [data?.visits, me]);
  const quests = useMemo(() => data ? openQuests(data) : new Map<string, number>(), [data]);
  const finished = useMemo(() => data ? doneQuests(data) : new Map<string, number>(), [data]);
  const byPlace = useMemo(() => {
    const out = new Map<string, ReturnType<typeof rowsOf>>();
    if (!data || !me) return out;
    for (const row of rowsOf(data, me, null)) if (row.quest.saved_id) out.set(row.quest.saved_id, [...out.get(row.quest.saved_id) ?? [], row]);
    return out;
  }, [data, me]);
  const stayIds = useMemo(() => new Set([...(stays.data ?? []).map(s => s.saved_id),
    ...(data?.places ?? []).filter(p => p.category === 'stay').map(p => p.id)]), [stays.data, data?.places]);
  useEffect(() => { stayIdsRef.current = stayIds; }, [stayIds]);
  useEffect(() => { stopsRef.current = new Set((data?.items ?? []).filter(i => i.day === today && isAhead(i)).map(i => i.saved_id)); }, [data?.items, today]);
  // The day's stops carry their number, and the plan line follows them; without a plan it follows the quests.
  const planView = usePlanDay(s => s && s.trip === trip?.id ? s : null);
  const chosenDay = planView?.day ?? null, band = planView?.band ?? 'all';
  const numbered = data && chosenDay !== 'all' ? numberedDay(data.items, today, chosenDay) : null;
  const plans = useStops(state);
  const current = data?.mine?.current ?? null;
  const numbers = useMemo(() => remaining(data?.items ?? []), [data?.items]);
  const stops = useMemo(() => numbered || chosenDay === 'all' ? stopMarkers(data?.items ?? [], numbered, band, current) : new Map<string, never>(), [data?.items, numbered, chosenDay, band, current]);
  const surprising = useCallback((place: string) => !!data?.quests.some(q => q.saved_id === place && (q.activity === SURPRISE || q.activity === FOUND || q.kind === 'HIDDEN')
    && (q.status === 'NOT_STARTED' || q.status === 'IN_PROGRESS')), [data]);
  const sparkling = useEffects(s => s.sparkle);
  // Twinkling: places with a surprise, and what a mate found that none of us has been to yet. Six at most, the newest.
  const special: LngLat[] = useMemo(() => !sparkling || !data || phase !== 'ACTIVE' ? [] : data.places.filter(located)
    .filter(p => surprising(p.id) || p.favorite && p.created_by !== me && !visited.has(p.id)).slice(-6).map(p => [p.lng, p.lat]), [sparkling, data, phase, surprising, visited, me]);
  const places: MapPlace[] = useMemo(() => (data?.places ?? []).filter(located)
    // A time of day leaves the day's other stops out; what is not on the plan stays.
    .filter(p => band === 'all' || stops.has(p.id) || !data!.items.some(i => i.saved_id === p.id && (!numbered || i.day === numbered))).map(p => {
    const mark = stops.get(p.id);
    // The pin shows the place's photo once known, else the item of its first open (or any) quest.
    const quest = data!.quests.find(q => q.saved_id === p.id && isOpen(phaseOf(q, data!.visits)))
      ?? data!.quests.find(q => q.saved_id === p.id);
    return {
      id: p.id, name: p.label || p.name || categories[p.category].label, category: p.category,
      lat: p.lat, lng: p.lng, visited: been.has(p.id), quests: quests.get(p.id) ?? 0,
      done: finished.get(p.id) ?? 0, favorite: p.favorite && !mark,
      photo: p.osm_ref ? read<string>(photoKey(p.osm_ref)) ?? null : null,
      art: quest ? questArt(quest.id, typeOf(quest, p)) : placeArt[p.category],
      marker: tracked && data!.quests.find(q => q.id === tracked)?.saved_id === p.id || !surprising(p.id) ? markerOf(byPlace.get(p.id) ?? [], tracked, seen, data!, me) : 'special', stay: stayIds.has(p.id), order: mark?.order,
      stop: mark && { state: mark.state, next: !!mark.next, day: mark.day && trip ? tripDays(trip.start_date, trip.end_date).indexOf(mark.day) + 1 : undefined, waiting: plans.waiting.has(mark.item), more: mark.more ?? 0 },
    };
  }), [data, stops, numbered, band, trip, plans.waiting, been, quests, finished, photoTick, byPlace, tracked, seen, me, stayIds, surprising]); // eslint-disable-line react-hooks/exhaustive-deps -- photoTick re-reads stored photos
  // Glow (a gentle pulse) on the destination and on the tracked quest's place.
  const trackedPoint: LngLat | null = trackedRow?.place && located(trackedRow.place) ? [trackedRow.place.lng, trackedRow.place.lat] : null;
  const active: LngLat[] = useMemo(() => [...(goal ? [goal.point] : []),
    ...(trackedPoint && (!goal || metres(goal.point, trackedPoint) > 5) ? [trackedPoint] : [])], [goal, trackedPoint?.[0], trackedPoint?.[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  const plan = useMemo(() => {
    if (!data) return [];
    const line = data.items.filter(i => i.day === numbered && isAhead(i)).map(i => data.places.find(p => p.id === i.saved_id)).flatMap(p => p && located(p) ? [[p.lng, p.lat] as LngLat] : []);
    return line.length > 1 || data.items.some(i => i.day === numbered) ? line : planLine(data);
  }, [data, numbered]);

  // Deep link from other screens (e.g. the itinerary) shows that place until the player opens something else.
  const [linkSeen, setLinkSeen] = useState<string | undefined>();
  // `at`: the same place can be opened again by another notification.
  const linkKey = params.place ? params.place + (params.at ?? '') : undefined;
  const linked = linkKey && linkKey !== linkSeen ? data?.places.find(p => p.id === params.place) : undefined;
  const shownPanel: Panel = linked ? { type: 'place', saved: linked.id } : panel;
  const shownSnap: Snap = linked && snap === 'peek' ? 'half' : snap;
  useEffect(() => {
    if (linked && located(linked)) focusOn([linked.lng, linked.lat], 17, true);
  }, [linked, focusOn]);
  const open = useCallback((next: Panel, size: Snap = 'half') => {
    setLinkSeen(linkKey);
    setPanel(next);
    setSnap(size);
  }, [linkKey]);
  const resize = useCallback((size: Snap) => { setLinkSeen(linkKey); setSnap(size); }, [linkKey]);
  // ---- Choosing places on the map.
  const tripKey = me && trip ? me + '-' + trip.id : '';
  const [choice, setChoice] = useState<{ key: string; kind: 'stay' | 'quest' | null } | null>(null);
  const picking = tripKey && data && choice?.key === tripKey ? choice.kind : null;
  const startPick = (kind: 'stay' | 'quest', search?: boolean) => {
    setFollow(false);
    setChoice({ key: tripKey, kind });
    setTabState('map');
    setLinkSeen(linkKey);
    setPanel(search ? { type: 'search' } : { type: 'home' });
    setSnap(search ? 'half' : 'peek');
    if (search && results.length) setResults([]);
  };
  const stopPick = () => {
    setChoice({ key: tripKey, kind: null });
    setResults([]);
  };
  const setTab = useCallback((next: Tab) => {
    if (next !== 'map') setChoice(prev => prev?.kind ? { ...prev, kind: null } : prev);
    tap();
    setLinkSeen(linkKey);
    setTabState(next);
    // Opening the quest book counts as seeing every quest in it: their "!" badges turn into kind badges.
    if (next === 'quests' && data) markSeen(data.quests.map(q => q.id));
    setPanel(rootOf[next]);
    setSnap(snapFor[next]);
  }, [linkKey, data, markSeen]);
  // Other screens can open a tab (the trip list opens 우리 to invite and approve the partner).
  useEffect(() => {
    // A navigation request, not derived state: it runs once per request (params.at).
    const wanted = params.tab ? tabAlias[params.tab] ?? tabs.find(t => t.id === params.tab)?.id : undefined;
    if (wanted) setTab(wanted); // eslint-disable-line react-hooks/set-state-in-effect
  }, [params.at]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- The tutorial (features/tutorial): while it runs, the card at the bottom follows its steps.
  const book = useTutorialBook(me);
  const lesson = guideOf(book.active);
  const lessonRun = lesson ? book.runs[lesson.id] : undefined;
  const run = lessonRun && trip && lessonRun.trip === trip.id && lessonRun.status === 'running' ? lessonRun : null;
  const teaching = !!run;
  const [mapDrawn, setMapDrawn] = useState(false);
  const [practised, setPractised] = useState(false);
  const [stumbledAt, setStumbledAt] = useState(0);
  const stumbled = useCallback(() => setStumbledAt(Date.now()), []);
  const offline = useConnection(s => s.offline);

  // ---- Getting ready (prepare.ts): what is missing follows from the trip itself; putting a step off is mine alone.
  const [laters, setLaters] = useState<Record<string, string[]>>({});
  const later = tripKey ? laters[tripKey] ?? read<string[]>(laterKey(me, trip!.id)) ?? [] : [];
  const postpone = (id: PrepId) => {
    if (!tripKey || later.includes(id)) return;
    const next = [...later, id];
    remember(laterKey(me, trip!.id), next);
    setLaters(prev => ({ ...prev, [tripKey]: next }));
  };
  const nights = trip && stays.data ? nightsOf(trip.start_date, trip.end_date) : 0;
  const prep = trip && data && stays.isFetched ? prepare({ nights, staysKept: (data.schema ?? 0) >= 4 && stays.isSuccess, stays: (stays.data ?? []).length,
    open: openNights(trip.start_date, trip.end_date, stays.data ?? []).length, places: data.places.filter(p => !stayIds.has(p.id)).length,
    quests: data.quests.length, owner: trip.owner_id === me, mates: data.members.length - 1, solo: trip.relation === 'solo' || !!run?.solo }, later) : [];
  const lessonPrep = run && prep.find(p => !p.done && (p.id === run.step || p.id === 'place' && run.step === 'go'));
  const prepNow = teaching ? lessonPrep ?? null : preparing(phase, prep, data?.quests.length ?? 0) ? nextStep(prep) : null;
  // The last thing falls into place in front of us: say so once.
  const allSet = prep.length > 0 && prep.every(p => p.done);
  const wasSet = useRef<{ trip: string; set: boolean } | null>(null);
  useEffect(() => {
    if (!prep.length || !trip) return;
    if (wasSet.current?.trip === trip.id && !wasSet.current.set && allSet && phase === 'PLANNING' && !teaching) {
      toast('여행 준비가 끝났어요! 이제 출발만 하면 돼요');
      stage.perform(stage.frame().actors.map(a => a.id), 'celebrate', 1600);
    }
    wasSet.current = { trip: trip.id, set: allSet };
  }, [allSet, prep.length, trip, phase, teaching, stage, toast]);
  const location = myLocation({ phase, mates: (data?.members.length ?? 1) - 1, sharing, hidden: !!data?.me?.hidden_until && !!data.me.consent && !sharing,
    gps: gps.state, offline, accuracy: gps.fix?.accuracy ?? null });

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
    toast(`${fresh[0]!.name || fresh[0]!.email || '누군가'}님이 여행 참여를 요청했어요`, { label: '확인하기', run: () => open({ type: 'invite' }, 'full') });
    buzz();
  }, [requests.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const dataRef = useRef(data);
  useEffect(() => { dataRef.current = data; }, [data]);
  const ready: Ready | null = trip && data ? { ...state, trip, data } : null;
  const myPoint = (): LngLat => gps.fix && gps.state === 'on' ? [gps.fix.longitude, gps.fix.latitude]
    : stage.get(myId)?.point ?? home;

  const pop = (ids: string[], xp?: number) => {
    stage.perform(ids, 'jump', 800);
    setTimeout(() => stage.cheer(ids), 800);
    if (xp) stage.pop(myId, `+${xp}점`);
  };

  // ---- Today's stops, as I am clearing them.
  const myGps = (): Gps | undefined => gps.fix && gps.state === 'on' ? { lat: gps.fix.latitude, lng: gps.fix.longitude, ...(gps.fix.accuracy != null && { accuracy: gps.fix.accuracy }) } : undefined;
  const days = trip ? tripDays(trip.start_date, trip.end_date) : [];
  const todays = data?.items.filter(i => i.day === today) ?? [];
  const heading = phase === 'ACTIVE' ? destination(data?.items ?? [], today, current) : null;
  const dayName = (day: string) => day === today ? '오늘의 여행' : `DAY ${days.indexOf(day) + 1}`;
  const nameOfStop = (item: Item) => placeName(dataRef.current ?? data!, item.saved_id);
  const toMap = () => { setTabState('map'); open({ type: 'home' }, 'peek'); };
  const addDay = phase === 'COMPLETED' || phase === 'CANCELLED' ? null
    : chosenDay && chosenDay !== 'all' && days.includes(chosenDay) && chosenDay >= today ? chosenDay : days.find(d => d >= today) ?? null;
  const journey: Journey = {
    on: plans.on, today, addDay, shown: numbered, band, items: todays, heading, chosen: !!heading && heading.id === current, numbers, waiting: plans.waiting,
    style: data?.mine?.style ?? null, marks: data?.mine?.days[today] ?? { briefed: false, started: false, ended: false },
    async clear(item) {
      const result = await plans.set(item, 'done', myGps());
      if (!result) return;
      const left = (dataRef.current ?? data!).items.filter(i => i.day === item.day && i.id !== item.id && isAhead(i));
      const next = destination(left, item.day, null), all = !next && todays.length > 0 && item.day === today;
      pop([myId], result.delta);
      buzz();
      const words = ['장소 클리어!', result.delta ? `+${result.delta}점` : '', all ? '오늘의 여행 일정을 클리어했어요!' : next && item.day === today ? `다음 목적지는 ${yeyo(nameOfStop(next))}.` : '',
        result.queued ? '연결되면 저장돼요.' : ''];
      toast(words.filter(Boolean).join(' '), { label: '실행 취소', run: () => void journey.reopen({ ...item, state: 'done' }) },
        [{ label: '사진·메모 남기기', run: () => open({ type: 'record', saved: item.saved_id, kind: categories[data!.places.find(p => p.id === item.saved_id)?.category ?? 'other'].record }, 'full') }]);
    },
    async skip(item) {
      if (await plans.set(item, 'skipped')) toast(`건너뛰었어요: ${nameOfStop(item)}`, { label: '실행 취소', run: () => void journey.reopen({ ...item, state: 'skipped' }) });
    },
    async reopen(item) {
      if (!await plans.set(item, 'open')) return;
      toast(item.state === 'done' ? '완료를 취소했어요. 도착 기록과 받은 점수는 그대로예요' : '다시 일정에 넣었어요');
    },
    async head(item) {
      if (!await plans.head(item?.id ?? null)) return;
      toMap();
      const place = item && data?.places.find(p => p.id === item.saved_id);
      if (place && located(place)) { setFollow(false); focusOn([place.lng, place.lat], 16); }
    },
    async add(saved, placing = {}) {
      const day = placing.day ?? addDay;
      if (!day) { toast('여행이 끝나서 일정을 더할 수 없어요'); return null; }
      // A stop is there already: whether to go to it or to visit twice is asked, never guessed.
      if (!placing.again && data?.items.some(i => i.day === day && i.saved_id === saved)) { open({ type: 'schedule', saved }, 'half'); return null; }
      const result = await plans.add(saved, { ...placing, day });
      if (!result?.id) return null;
      if (planView?.day !== 'all') usePlanDay.setState({ trip: trip!.id, day, band: 'all' }, true);
      const id = result.id;
      toMap();
      if (result.existing) toast('이미 일정에 있는 곳이에요');
      else toast(`${dayName(day)} 일정에 추가했어요.`, { label: '실행 취소', run: () => void state.act('item_delete', { id }).then(ok => { if (ok) toast('일정에서 뺐어요'); }) },
        [{ label: '수정', run: () => open({ type: 'schedule', saved, item: id }, 'half') }]);
      buzz();
      return id;
    },
    async visitNow(saved) {
      const here = todays.filter(i => i.saved_id === saved), ahead = here.find(isAhead);
      if (ahead) { await journey.head(ahead); return; }
      const go = async (again: boolean) => {
        const added = await plans.add(saved, { day: today, again });
        if (!added?.id || !await plans.head(added.id)) return;
        toMap();
        toast(`${placeName(dataRef.current ?? data!, saved)}로 떠나요. 도착하면 방문 완료를 눌러 주세요`);
      };
      if (here.length) confirmAction('한 번 더 방문할까요?', '오늘 이미 다녀왔거나 건너뛴 곳이에요. 앞의 기록은 그대로 두고 새 방문으로 넣어요.', () => void go(true), '한 번 더 방문');
      else await go(false);
    },
    async setStyle(style) { if (await plans.style(style)) toast(style === 'plan' ? '계획형으로 여행해요. 일정은 그대로예요' : '자유형으로 여행해요. 일정은 그대로예요'); },
    async mark(mark) { await plans.mark(today, mark); },
    dayName: day => day === today ? '오늘' : `DAY ${days.indexOf(day) + 1}`,
    view: (day, hours) => usePlanDay.setState({ trip: trip!.id, day, band: hours }, true),
  };

  const game: Game = {
    journey,
    state, ready, me, stage, center, tab, goal, live: gpsOn,
    where, chooseWhere, sharing, setSharing, hide, phase, background, setBackground, setSaver, partners: live.partners, spots: watching ? spots.data ?? [] : [], heardAt: live.heardAt, sending, stayQuest: required,
    open, setTab, focus: focusOn, toast, results,
    picking, startPick, stopPick, stumbled, teaching, location,
    fixLocation(what) {
      if (what === 'share') { if (data?.me?.consent) { startGpsRef.current(); void applySharing({ consent: true, hide_minutes: 0 }, true); } else shareMine(); }
      else if (what === 'unhide') { startGpsRef.current(); hide(0); }
      else if (what === 'help') setHelpClosed(false);
      else startGps();
    },
    prep, prepNow, postpone,
    prepare(id) {
      const none = !(stays.data ?? []).length;
      if (id === 'invite') open({ type: 'invite' }, 'full');
      else if (id === 'stay' && !none) open({ type: 'stay' }, 'full');
      else startPick(id === 'stay' ? 'stay' : 'quest');
    },
    stayAdded(point) {
      setChoice({ key: tripKey, kind: null });
      setResults([]);
      setTabState('map');
      open({ type: 'home' }, 'peek');
      if (point) focusOn(point);
    },
    questAdded(id, name, queued) {
      setChoice({ key: tripKey, kind: null });
      setResults([]);
      // A waiting quest gets its real id only once it is saved, so it cannot be followed yet.
      if (!queued && !order.some(r => r.quest.id === trackChoice)) setTrackChoice(id);
      setTabState('map');
      open({ type: 'home' }, 'peek');
      // The tutorial goes on by itself once the quest is saved.
      if (queued) toast(`아직 저장하지 못해 보관했어요 · ${name} · 자동으로 다시 보내요`);
      else if (!teaching) toast(`퀘스트를 만들었어요 · ${name}`, { label: '하나 더', run: () => startPick('quest') });
      buzz();
    },
    async removeQuest(quest) {
      const remove = async () => {
        if (!await state.act('quest_delete', { id: quest.id, revision: quest.revision })) return;
        if (goalRef.current?.quest === quest.id) { setGoal(null); stage.guide(null); }
        if (shownPanel.type === 'quest' || shownPanel.type === 'quest-edit') open(rootOf[tab], snapFor[tab]);
        // A quest nobody has begun can simply be made again: undo instead of a question beforehand.
        toast('퀘스트를 지웠어요', begun ? undefined : { label: '되돌리기', run: () => void state.act('quest_create', remake(quest, (data?.schema ?? 0) >= 4)).then(back => {
          if (back) toast('퀘스트를 되돌렸어요');
        }) });
      };
      const begun = !(quest.status === 'NOT_STARTED' || quest.status === 'SKIPPED') || !!quest.done_by?.length || !!data?.experiences.some(e => e.quest_id === quest.id);
      if (begun) confirmAction('퀘스트를 삭제할까요?', `${quest.name} · 진행한 내용이 있어서 되돌릴 수 없어요.`, () => void remove(), '삭제');
      else await remove();
    },
    back() {
      const at = shownPanel;
      if (at.type === 'stop' || at.type === 'schedule' && at.item) open({ type: 'home' }, tab === 'map' ? 'peek' : snapFor[tab]);
      else if ((at.type === 'quest-quick' || at.type === 'quest-edit' || at.type === 'schedule' || at.type === 'ask') && at.saved) open({ type: 'place', saved: at.saved });
      else if (at.type === 'quest-quick' && at.picked) open({ type: 'place', picked: at.picked });
      else open(rootOf[tab], snapFor[tab]);
    },
    focusAll() {
      const points = stage.frame().actors.map(a => a.point);
      if (!points.length) return;
      const lng = points.map(p => p[0]), lat = points.map(p => p[1]);
      const span = Math.max(Math.max(...lng) - Math.min(...lng), Math.max(...lat) - Math.min(...lat), 0.001);
      setFollow(false);
      focusOn([(Math.max(...lng) + Math.min(...lng)) / 2, (Math.max(...lat) + Math.min(...lat)) / 2],
        Math.max(3, Math.min(16.5, 9.2 - Math.log2(span))));
    },
    showResults: setResults,
    savedPlace: id => id ? data?.places.find(p => p.id === id) : undefined,
    celebrate: r => { showReward(r); buzz(); },
    async search(text) {
      // Around the trip's city, also when its position has not arrived yet (the map would still show the fallback city).
      const near = city || !trip ? center ?? home : await cityCentre(trip.city, trip.country).catch(() => null) ?? center ?? home;
      const rows = await searchPlaces(text, near, trip?.country).catch(error => { stumbled(); throw error; });
      setStumbledAt(0);
      setResults(rows);
      touched.current = 'place';
      setTabState('map');
      open({ type: 'search' }, 'half');
      if (rows[0]) focusOn([rows[0].lng, rows[0].lat], 15.5, true);
    },
    async saveSpot(picked) {
      const existing = savedMatch(data?.places ?? [], picked);
      if (existing) return existing.id;
      const result = await state.act('spot', { name: picked.name, category: picked.category,
        lat: picked.lat, lng: picked.lng, osm_ref: picked.osm_ref ?? undefined,
        // Picked for this trip: it is on everyone's list of places to go, whatever is done with it next.
        favorite: picked.category !== 'stay' });
      if (!result?.id) return null;
      await state.query.refetch();
      return result.id;
    },
    async headTo(target) {
      if (target.quest) did(`quest_status:${target.quest.id}:IN_PROGRESS`);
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
      // Today's stop here is cleared by the same arrival. The place pays once, however it is said.
      const stop = simulated ? undefined : todays.filter(i => i.saved_id === saved && isAhead(i)).sort((a, b) => Number(b.id === current) - Number(a.id === current))[0];
      if (stop && plans.on) void plans.set(stop, 'done', myGps());
      const pair = stage.frame().actors.map(a => a.id);
      if (!stage.busy && located(place)) stage.place(pair.filter(id => stage.get(id)?.mode !== 'gps'), [place.lng, place.lat]);
      pop(pair, xp);
      stage.guide(null);
      buzz();
      showReward({ title: simulated ? '미리 도착!' : '도착!', kind: 'arrive', xp,
        lines: [place.label || place.name || '장소', simulated ? '미리보기 방문이라 점수는 없어요' : '스탬프를 찍었어요'] });
      return true;
    },
    async completeLater(quest) {
      await (quest.together ? state.act('quest_done', { id: quest.id })
        : state.act('quest_status', { id: quest.id, revision: quest.revision, status: 'COMPLETED' }));
      toast('아직 저장하지 못해 기록을 보관했어요. 자동으로 다시 보내고, 저장되면 완료돼요');
      open(rootOf[tab], snapFor[tab]);
    },
    async complete(quest: Quest, fresh?: boolean, quick?: boolean) {
      // Right after a photo upload the snapshot in this closure is stale.
      const now = fresh ? (await state.query.refetch()).data ?? data : data;
      if (!now) return;
      const need = needOf(quest, now, myId);
      if (need === 'arrival') {
        toast(quest.together ? '내가 그 장소에 실제로 도착해야 내 몫을 완료할 수 있어요'
          : '실제로 그 장소에 도착해야 완료할 수 있어요. 위치를 켜고 근처에서 도착을 눌러 주세요');
        return;
      }
      if (need === 'record') {
        const place = quest.saved_id ? now.places.find(p => p.id === quest.saved_id) : undefined;
        open({ type: 'record', saved: quest.saved_id, quest, proof: 'record',
          kind: place ? categories[place.category].record : 'other' }, 'full');
        toast('기록을 남기면 퀘스트를 완료할 수 있어요');
        return;
      }
      if (need === 'photo') {
        // Add the photo to the quest's record if there already is one; otherwise write one with it.
        const written = now.experiences.find(e => e.quest_id === quest.id);
        const place = quest.saved_id ? now.places.find(p => p.id === quest.saved_id) : undefined;
        open(written ? { type: 'record', existing: written, proof: 'photo' } : { type: 'record', saved: quest.saved_id, quest, proof: 'photo',
          kind: place ? categories[place.category].record : typeOf(quest) === 'food' ? 'food' : 'other' }, 'full');
        toast('사진을 올리면 퀘스트가 완료돼요');
        return;
      }
      // Together quests: each person completes their own part; the quest closes when the whole crew is done.
      // Said before asking: the news of it can be back before the answer. This button celebrates it, not an event.
      const doing = quest.together ? 'coop:' + quest.id : `quest_status:${quest.id}:COMPLETED`;
      did(doing);
      const result = quest.together ? await state.act('quest_done', { id: quest.id })
        : await state.act('quest_status', { id: quest.id, revision: quest.revision, status: 'COMPLETED' });
      if (!result || result.queued || result.completed === false) undid(doing);
      if (result?.queued) { toast('아직 저장하지 못해 보관했어요. 자동으로 다시 보내고, 저장되면 완료가 반영돼요'); return; }
      if (!result) return;
      if (quest.together && result.completed === false) {
        pop([myId], result.delta);
        showReward({ who: [myId], title: '내 몫 완료!', lines: [quest.name, '모두 완료하면 퀘스트가 끝나요'], xp: result.delta, kind: 'quest' });
        buzz();
        return;
      }
      if (goalRef.current?.quest === quest.id) { setGoal(null); stage.guide(null); }
      // Both jump, then cheer; the partner sends hearts.
      const ids = stage.frame().actors.map(a => a.id);
      pop(ids, result.delta);
      setTimeout(() => ids.filter(id => id !== myId).forEach(id => stage.perform([id], 'love', 2400)), 800);
      if (celebrated.current.has(quest.id)) return;
      celebrated.current.add(quest.id);
      const after = todayProgress(now.quests.map(q => q.id === quest.id ? { ...q, status: 'COMPLETED' as const } : q), today);
      const nextRow = order.find(r => r.quest.id !== quest.id);
      showReward({ who: ids, title: '퀘스트 완료!', lines: [quest.name], xp: result.delta, kind: 'quest',
        together: ids.length > 1,
        progress: { done: after.done, total: after.total }, next: nextRow ? { id: nextRow.quest.id, name: nextRow.quest.name } : undefined });
      if (nextRow) setTrackChoice(nextRow.quest.id);
      buzz();
      // The record with the proof photo already exists: show it rather than a blank form.
      const written = now.experiences.find(e => e.quest_id === quest.id);
      // Finished the quick way: back to the map, the record is already saved (and editable in 추억).
      if (quick) { open({ type: 'home' }, 'peek'); return; }
      if (written) { open({ type: 'record', existing: written }, 'full'); return; }
      const place = quest.saved_id ? now.places.find(p => p.id === quest.saved_id) : undefined;
      open({ type: 'record', saved: quest.saved_id, quest, kind: place ? categories[place.category].record : 'other' }, 'full');
    },
    async setStatus(quest, status) {
      did(`quest_status:${quest.id}:${status}`);
      const result = await state.act('quest_status', { id: quest.id, revision: quest.revision, status });
      if (!result) return;
      if (goalRef.current?.quest === quest.id && status !== 'IN_PROGRESS') { setGoal(null); stage.guide(null); }
      const undo = quest.status === 'COMPLETED' ? undefined : { label: '되돌리기', run: () => {
        const now = dataRef.current?.quests.find(q => q.id === quest.id);
        if (now) void state.act('quest_status', { id: now.id, revision: now.revision, status: quest.status });
      } };
      toast(status === 'SKIPPED' ? '보류했어요' : status === 'NOT_STARTED'
        ? (quest.status === 'COMPLETED' ? '완료를 취소했어요' : '방문 예정으로 돌려놨어요') : '이동 중으로 바꿨어요', undo);
    },
    clearGoal() { setGoal(null); stage.guide(null); stage.stop(); },
    tracked, pinned, interacting, seen,
    stays: stays.data ?? [],
    proposals: proposals.data ?? [],
    asks: asks.data ?? null,
    pin(id) {
      remember(pinKey, id ?? undefined);
      setPins(prev => ({ ...prev, [pinKey]: id }));
      if (id) setTrackChoice(id);
      toast(id ? '이 퀘스트를 고정했어요. 지도에서 계속 먼저 보여요' : '고정을 풀었어요');
    },
    track(id, still) {
      setTrackChoice(id);
      if (pinned && pinned !== id) { remember(pinKey, undefined); setPins(prev => ({ ...prev, [pinKey]: null })); }
      markSeen([id]);
      const row = order.find(r => r.quest.id === id);
      if (!still && row?.place && located(row.place)) focusOn([row.place.lng, row.place.lat]);
      tap();
    },
    showQuest(id) {
      const quest = data?.quests.find(q => q.id === id);
      if (!quest) return;
      markSeen([id]);
      const place = quest.saved_id ? data!.places.find(p => p.id === quest.saved_id) : undefined;
      setTabState('map');
      if (place && located(place)) { setFollow(false); focusOn([place.lng, place.lat], 16.5, true); }
      open({ type: 'quest', id }, 'half');
    },
    async addStop(saved) {
      const place = data?.places.find(p => p.id === saved) ?? (await state.query.refetch()).data?.places.find(p => p.id === saved);
      if (!place || !await state.act('place_plan', { id: saved, revision: place.revision ?? 1, status: 'planned' })) return;
      toast(`들를 곳에 추가했어요: ${place.label || place.name || '저장 장소'}`);
      // Back to the map, where the next place is a tap away.
      setTabState('map');
      open({ type: 'home' }, 'peek');
    },
    async askPlace(saved, note, day) {
      if (!trip) return false;
      try {
        const result = await askPlace(trip.id, saved, note, day);
        await queryClient.invalidateQueries({ queryKey: ['asks', trip.id] });
        toast(!result.replayed ? '물어봤어요! 답이 오면 알려 줄게요' : result.from_user === me ? '이미 물어본 곳이에요. 답을 기다리는 중이에요' : '메이트가 먼저 물어본 곳이에요. 답해 보세요');
        if (!result.replayed) stage.perform([myId], 'love', 1200);
        return true;
      } catch (error) { stumbled(); notify('물어보지 못했어요', questProblem(error)); return false; }
    },
    async answerAsk(ask, yes) {
      if (!trip) return;
      try {
        const result = await answerAsk(ask.id, yes);
        await Promise.all([queryClient.invalidateQueries({ queryKey: ['asks', trip.id] }), state.query.refetch()]);
        if (result.status === 'cancelled') { toast('메이트가 질문을 취소했어요'); return; }
        // A "not sure" is where talking starts.
        open({ type: 'place', saved: ask.saved_id });
        if (!yes) { toast(`${member(data!, ask.from_user)}님에게 알려 줬어요. 한마디 남겨 볼까요?`); return; }
        stage.perform(stage.frame().actors.map(a => a.id), 'love', 2000);
        buzz();
        toast('좋아! 들를 곳에 추가했어요');
      } catch (error) { notify('답하지 못했어요', questProblem(error)); }
    },
    async cancelAsk(ask) {
      if (!trip) return;
      try { await cancelAsk(ask.id); toast('물어본 것을 취소했어요'); } catch (error) { notify('취소하지 못했어요', questProblem(error)); }
      await queryClient.invalidateQueries({ queryKey: ['asks', trip.id] });
    },
    async propose(to, draft) {
      if (!trip) return false;
      try {
        const result = await sendProposal(trip.id, to, draft);
        void queryClient.invalidateQueries({ queryKey: ['proposals', trip.id] });
        toast(result.replayed ? '이미 보낸 제안이에요. 답을 기다리는 중이에요' : `${member(data!, to)}님에게 퀘스트를 제안했어요`);
        stage.perform([myId], 'love', 1200);
        return true;
      } catch (error) { notify('제안을 보내지 못했어요', questProblem(error)); return false; }
    },
    async answer(proposal, accept) {
      if (!trip) return;
      try {
        const result = await answerProposal(proposal.id, accept);
        await Promise.all([queryClient.invalidateQueries({ queryKey: ['proposals', trip.id] }), state.query.refetch()]);
        if (!accept) { toast('나중에 할게요. 제안한 사람에게 알려 줬어요'); return; }
        const ids = stage.frame().actors.map(a => a.id);
        stage.perform(ids, 'love', 2000);
        buzz();
        toast(`같이 하기로 했어요! ${proposal.draft.name}`);
        if (result.quest_id) { setTrackChoice(result.quest_id); markSeen([result.quest_id]); }
      } catch (error) { notify('답하지 못했어요', questProblem(error)); }
    },
  };

  // Tapping a character: a word bubble and a hop, and the info card (others) or my own card.
  const tapCharacter = useCallback((id: string) => {
    const actor = stage.get(id);
    if (!actor) return;
    stage.say(id, lines[Math.floor(Math.random() * lines.length)]!);
    stage.perform([id], 'jump', 700);
    if (data && data.members.some(m => m.user_id === id)) {
      setTabState('map');
      open({ type: 'person', id }, 'half');
    }
  }, [stage, data, open]);

  // Meeting on the map: when two sharing travellers come within 15 m, their characters react by relation.
  // Each pair reacts at most once every 10 minutes.
  const met = useRef(new Map<string, number>());
  useEffect(() => {
    if (!data || !me) return;
    return stage.subscribe(frame => {
      const mine = frame.actors.find(a => a.me && a.mode === 'gps');
      if (!mine) return;
      for (const other of frame.actors) {
        if (other.me || other.mode !== 'gps' || other.stale) continue;
        if (metres(mine.point, other.point) > 15) continue;
        if (Date.now() - (met.current.get(other.id) ?? 0) < 600_000) continue;
        met.current.set(other.id, Date.now());
        const relation = data.members.find(m => m.user_id === other.id)?.relation ?? 'friend';
        // Not in the middle of drawing a frame.
        setTimeout(() => emit({ key: 'meet:' + other.id, kind: 'mate_near', at: Date.now(), again: 590_000, scope: 'me', who: [other.id], title: '메이트를 만났어요',
          say: relation === 'lover' ? '여기 있었네!' : relation === 'family' ? '여기야~' : '하이파이브!' }), 0);
      }
    });
  }, [stage, data, me]);

  // ---- Travel events (features/events): one at a time, when there is a moment for it.
  const focused = useIsFocused();
  const expedition = useExpedition(trip?.id, data).data;
  useTravelerNews(data, teaching || !focused, expedition);
  useHiddenQuest(trip?.id, expedition, teaching || !focused || !!reward || !!picking);
  // Joined somebody's trip: my own side of it is shown once, when nothing else is going on.
  const introduced = useRef('');
  const introduce = !!expedition?.mate && !expedition.met && expedition.open && expedition.state !== 'ended' && expedition.state !== 'settled';
  useEffect(() => {
    if (!introduce || !trip || !focused || teaching || !!reward || !!picking || introduced.current === trip.id) return;
    introduced.current = trip.id;
    router.push({ pathname: '/expedition', params: { trip: trip.id } });
  }, [introduce, trip, focused, teaching, reward, picking]);
  useCoupleNews(data, teaching || !focused || !!reward || !!picking || introduce);
  const [front, setFront] = useState(true);
  useEffect(() => { const sub = AppState.addEventListener('change', next => setFront(next === 'active')); return () => sub.remove(); }, []);
  const typing = useTyping();
  const asking = useDialogs(d => d.queue.length > 0);
  const spoken = useToast(t => !!t.message);
  // A screen that just changed gets a moment to settle before anything comes over it.
  const page = tab + shownPanel.type + shownSnap;
  const [settledPage, setSettledPage] = useState(page);
  useEffect(() => { const timer = setTimeout(() => setSettledPage(page), 450); return () => clearTimeout(timer); }, [page]);
  const listedProposals = proposals.data;
  const surroundings = (): Now | null => {
    if (!data || !trip || !me || !front) return null;
    const time = new Date().toLocaleTimeString('en-GB', { timeZone: trip.timezone, hour12: false, hour: '2-digit', minute: '2-digit' });
    const point: LngLat | null = gps.fix && gps.state === 'on' ? [gps.fix.longitude, gps.fix.latitude] : null;
    const near = stage.frame().actors.filter(a => !a.me && !a.stale && (a.mode === 'follow' || a.mode === 'gps' && !!point && metres(a.point, point) < 40)).map(a => a.id);
    return { data, me, phase, at: Date.now(), today, minutes: +time.slice(0, 2) * 60 + +time.slice(3, 5), dayOf: iso => new Date(iso).toLocaleDateString('en-CA', { timeZone: trip.timezone }),
      point, accuracy: gps.fix?.accuracy ?? null, speed: Date.now() - moving.current.at < 90_000 ? moving.current.speed : null, mates: near,
      busy: !!goal || stage.busy || !!prepNow || !onMapNow.current };
  };
  const onMapNow = useRef(false);
  useEffect(() => { onMapNow.current = tab === 'map' && shownSnap === 'peek' && focused; }, [tab, shownSnap, focused]);
  const react = (event: TripEvent) => {
    const on = stage.frame().actors.map(a => a.id), others = (event.who ?? []).filter(id => id !== myId && on.includes(id));
    if (event.point && sparkling && sparkles.has(event.kind)) stage.spark(event.point);
    if (event.kind === 'mate_near') {
      stage.perform([myId, ...others], meeting[data?.members.find(m => m.user_id === others[0])?.relation ?? 'friend'], 2400);
      if (others[0]) stage.say(others[0], event.say ?? '안녕!');
      return;
    }
    const act = actOf(event);
    if (!act) return;
    const who = act.who === 'me' ? [myId] : act.who === 'them' ? others : (event.who ?? []).filter(id => on.includes(id));
    if (act.action) stage.perform(who, act.action, act.ms);
    if (act.mark) { for (const id of who) stage.say(id, '!', 1500); return; }
    const speaker = act.by === 'them' ? others[0] : myId, words = event.say ?? act.say;
    if (speaker && words) stage.say(speaker, words, 3000);
  };
  const { event, close: closeEvent } = useTripEvents({ data, trip, me, phase, today, proposals: listedProposals ?? noProposals, asks: asks.data, typing,
    hold: !front || !focused || typing || asking || interacting || !!picking || teaching || !!reward || !!locationProblem || page !== settledPage
      || writing.has(shownPanel.type) || spoken && shownSnap === 'peek' && (hasOffer(listedProposals, me) || !!picking), now: surroundings, react });
  // The evening without a way back to the 묵을곳 (a day trip, GPS off): offer to look back on the day, once.
  useEffect(() => {
    if (phase !== 'ACTIVE' || !trip || !data) return;
    const look = () => {
      if ((hourIn(trip.timezone) ?? 0) < 21 || read<string>('day-end-' + trip.id) === today) return;
      if (!data.activity.some(a => a.user_id === me && new Date(a.created_at).toLocaleDateString('en-CA', { timeZone: trip.timezone }) === today)) return;
      emit({ key: 'wrap:' + today, kind: 'day_wrap', at: Date.now(), scope: 'me', title: '오늘 하루는 어땠나요?', body: '오늘의 모험을 정리해 보세요', target: { type: 'panel', panel: 'day-end', day: today }, action: '정리하기' });
    };
    look();
    const timer = setInterval(look, 300_000);
    return () => clearInterval(timer);
  }, [phase, trip, data, today, me]);
  /** To the quest, the place or the person an event is about: the map glides there. */
  const goTo = (target: Target) => {
    if (target.type === 'quest') { if (data?.quests.some(q => q.id === target.id)) game.showQuest(target.id); else setTab('quests'); return; }
    if (target.type === 'panel') {
      if (target.panel === 'quests') { setTab('quests'); return; }
      if (target.panel === 'trip') { setTab('trip'); return; }
      open(target.panel === 'day-end' ? { type: 'day-end', day: target.day } : { type: 'memories' }, target.panel === 'day-end' ? 'half' : 'full');
      return;
    }
    const place = target.type === 'place' ? data?.places.find(p => p.id === target.id) : undefined;
    if (target.type === 'place' && !place) { toast('지금은 지도에 없는 장소예요'); return; }
    const point = target.type === 'point' ? target.point : target.type === 'person' ? stage.get(target.id)?.point : place && located(place) ? [place.lng, place.lat] as LngLat : null;
    setFollow(false);
    setTabState('map');
    if (target.type === 'point') open({ type: 'home' }, 'peek');
    else open(target.type === 'person' ? { type: 'person', id: target.id } : { type: 'place', saved: target.id, arrived: target.arrived }, 'half');
    if (point) focusOn(point, 16.5, true);
  };
  const answerEvent = async (offered: TripEvent, yes: boolean) => {
    answerOffer(offered, yes ? 'yes' : 'no');
    const offer = offered.offer;
    if (!offer || !data) return;
    if (!yes) { stage.say(myId, '다음에 하자!'); return; }
    const made = await state.act('quest_create', { name: offer.name, description: offer.description, kind: offer.hidden ? 'HIDDEN' : 'SUB', priority: 3, reward: offer.reward, saved_id: offer.saved_id, day: today,
      menu: null, activity: offer.hidden ? FOUND : SURPRISE, category: offer.category, budget: null, budget_currency: null,
      ...((data.schema ?? 0) >= 4 ? { target: offer.together ? 'all' : 'me', assignees: [], proof: offer.proof, together: offer.together && data.members.length > 1 } : {}) });
    if (!made) return;
    stage.perform([myId], 'celebrate', 1800);
    stage.say(myId, '좋아, 해 보자!');
    if (made.id && !made.queued) { setTrackChoice(made.id); markSeen([made.id]); }
    toast(made.queued ? '아직 저장하지 못해 보관했어요. 자동으로 다시 보내고, 저장되면 퀘스트가 생겨요' : '퀘스트에 담았어요. 하고 싶을 때 천천히 해요');
  };
  const moment = event && specs[event.kind].tier === 'moment' ? event : null, card = event && !moment ? event : null;
  const momentReward = useMemo<Reward | null>(() => moment && { title: moment.title, lines: moment.lines ?? (moment.body ? [moment.body] : []), kind: 'event', icon: specs[moment.kind].icon, night: moment.kind === 'day_end',
    who: moment.who, confetti: !!specs[moment.kind].sparkle, show: specs[moment.kind].show }, [moment]);

  // Me first, then everyone else on the trip.
  const heroes: Hero[] = data && me ? data.members.map(m => {
    const look = avatarOf(m);
    return { id: m.user_id, name: member(data, m.user_id), model: look.model, look: look.look, accent: look.accent,
      me: m.user_id === me, live: live.partners.includes(m.user_id) };
  }).sort((a, b) => Number(b.me) - Number(a.me))
    : [{ id: 'guest', name: profile.data?.nickname || '나', model: 'boy', look: profile.data?.look ?? blank,
      accent: profile.data?.look?.accent ?? '#7FB3D5', me: true, live: false }];
  const root = shownPanel.type === rootOf[tab].type;
  const onMap = tab === 'map' && root;
  // The tutorial's picture of the app (guides.ts): plain values, so the same rules hold after a restart, a lost connection
  // or a mate's change arriving live.
  const lessonStep = lesson?.steps.find(s => s.id === run?.step);
  const code = useQuery({ queryKey: ['trip-code', trip?.id], enabled: owner && lessonStep?.id === 'invite', retry: false,
    queryFn: () => tripCodes.status(trip!.id) });
  const known: Facts | null = ready && stays.isFetched ? {
    map: mapDrawn, home: onMap && shownSnap === 'peek' && !picking, tab, panel: shownPanel.type,
    placed: 'saved' in shownPanel && !!shownPanel.saved || 'picked' in shownPanel && !!shownPanel.picked,
    results: results.length > 0, picking, nights: ready.trip.end_date > ready.trip.start_date ? 1 : 0, staysKept: (ready.data.schema ?? 0) >= 4,
    stays: (stays.data ?? []).length, places: ready.data.places.filter(p => !stayIds.has(p.id)).length, quests: ready.data.quests.length,
    going: (asks.data ?? []).length > 0 || ready.data.places.some(p => p.category !== 'stay' && (p.status ?? 'wish') !== 'wish') || ready.data.quests.some(q => q.status === 'IN_PROGRESS'),
    owner, mates: ready.data.members.length - 1, code: !!code.data, phase, gps: gps.state === 'on' || gps.state === 'weak', practised,
    solo: !!run?.solo, page: '',
  } : null;
  const facts = known && { ...known, page: lessonStep?.pages?.(known)[run?.page ?? 0] ?? '' };
  const setRun = (next: Run) => {
    if (!lesson) return;
    setPractised(false);
    if (next.solo) postpone('invite');
    openGuide(me, lesson.id, next);
  };
  const endLesson = (status: 'paused' | 'done') => {
    if (!run) return;
    closeGuide(me, status, status === 'done' || run.reached === END);
    if (picking) stopPick();
    if (status === 'done') setTab('map');
    else toast('설정의 ‘앱 사용법 이어서 보기’에서 언제든 다시 볼 수 있어요');
  };
  // Steps already done (here, earlier or by a mate) are passed; a step finished in front of the person gets a word.
  const shownStep = useRef('');
  const settled = lesson && run && facts ? settle(lesson, run, facts) : run;
  useEffect(() => {
    if (!lesson || !run || !settled) return;
    if (settled === run) { shownStep.current = run.trip + run.step; return; }
    if (lessonStep?.cheer && shownStep.current === run.trip + run.step) toast(lessonStep.cheer);
    openGuide(me, lesson.id, settled);
  }, [settled, run, lesson, lessonStep, me, toast]);
  // A guide for this very moment, only if none was on screen since the app opened and nothing else is asking.
  const freshStart = useTutorialStore(s => s.fresh);
  const due = facts && trip && freshStart && !prepNow && !picking && !reward && !gpsWorking ? dueGuide(guides, book, facts) : null;
  useEffect(() => { if (due && trip) openGuide(me, due.id, begin(due, trip.id)); }, [due, trip, me]);
  const draft = shownPanel.type === 'place' && shownPanel.picked && !shownPanel.saved
    ? { lat: shownPanel.picked.lat, lng: shownPanel.picked.lng, stay: false }
    : shownPanel.type === 'stay' && shownPanel.picked ? { lat: shownPanel.picked.lat, lng: shownPanel.picked.lng, stay: true }
      : shownPanel.type === 'quest-quick' && shownPanel.picked ? { lat: shownPanel.picked.lat, lng: shownPanel.picked.lng, stay: false } : null;
  const draftLat = draft?.lat, draftLng = draft?.lng, draftStay = draft?.stay;
  const draftMark = useMemo(() => draftLat == null || draftLng == null ? null : { lat: draftLat, lng: draftLng, stay: !!draftStay }, [draftLat, draftLng, draftStay]);
  /** A place tapped on the map or found by searching: the 묵을곳 being chosen, else the place's own sheet. */
  const choose = (picked: Picked & { address?: string }) => {
    setTabState('map');
    touched.current = 'place';
    const existing = savedMatch(data?.places ?? [], picked);
    if (picking === 'stay') { open(existing ? { type: 'stay', saved: existing.id } : { type: 'stay', picked }); return; }
    open(existing ? { type: 'place', saved: existing.id } : { type: 'place', picked });
  };
  // The day's briefing, once for each person and day: as soon as the map is there and nothing else is asking.
  const brief = plans.on && phase === 'ACTIVE' && days.includes(today) && !journey.marks.briefed && onMap && snap === 'peek' && front && focused && mapDrawn && !picking && !teaching && !due && !reward && !event && !gpsWorking && !params.place;
  const briefedFor = useRef('');
  useEffect(() => {
    if (!brief || briefedFor.current === tripKey + today) return;
    const timer = setTimeout(() => { briefedFor.current = tripKey + today; open({ type: 'briefing' }, 'full'); }, 600);
    return () => clearTimeout(timer);
  }, [brief, tripKey, today, open]);
  // The itinerary page sends a stop here to be changed in detail.
  useEffect(() => {
    const item = params.stop ? data?.items.find(i => i.id === params.stop) : undefined;
    // A navigation request, not derived state: it runs once per request (params.at).
    if (item) { setTabState('map'); open({ type: 'schedule', saved: item.saved_id, item: item.id }, 'full'); } // eslint-disable-line react-hooks/set-state-in-effect
  }, [params.stop, params.at]); // eslint-disable-line react-hooks/exhaustive-deps
  useBack(!!picking || !root, () => {
    if (!root) game.back();
    else stopPick();
  });
  // Nobody signed in: the door opens once by itself. Closing it leaves the map to look around.
  const plain = !params.place && !params.tab;
  useEffect(() => { if (!me && cloud && plain && focused && !greeted) { greeted = true; router.push('/login'); } }, [me, plain, focused]);
  const tabBar = TAB_HEIGHT + insets.bottom;
  const topBar = insets.top + 60;
  const cards = !!ready && snap === 'peek' && !picking && !teaching;
  useEffect(() => { chat.card = cards; return () => { chat.card = false; }; }, [cards]);
  const questioned = waitingFor(asks.data, me).length > 0;
  const invited = (proposals.data ?? []).some(p => p.status === 'pending' && p.to_user === me);

  return (
    <GameContext.Provider value={game}>
      <View ref={anchor('world')} collapsable={false} style={{ flex: 1, backgroundColor: color.bg, overflow: 'hidden' }}>
        <WorldMap onReady={() => setMapDrawn(true)} stage={stage} home={home} places={places} results={draftMark ? noResults : results} active={active} special={special} plan={plan}
          selected={shownPanel.type === 'place' ? shownPanel.saved ?? null : null}
          follow={follow} onFollowChange={setFollow} onMove={setCenter} gps={gps.fix} onCharacterTap={tapCharacter}
          picking={picking} draft={draftMark}
          onPickSaved={id => { setTabState('map'); touched.current = 'place'; open(picking === 'stay' ? { type: 'stay', saved: id } : { type: 'place', saved: id }); }}
          onPickPlace={choose}
          onPickPoint={(lat, lng) => {
            if (!ready) { toast('여행을 선택하면 지도에 나만의 장소를 만들 수 있어요'); return; }
            tap();
            choose({ name: '', category: picking === 'stay' ? 'stay' : 'other', lat, lng, osm_ref: null });
          }}
          onTapEmpty={(lat, lng) => {
            // Choosing: any building will do. Its name and address are looked up in the sheet that opens.
            if (picking) { tap(); choose({ name: '', category: picking === 'stay' ? 'stay' : 'other', lat, lng, osm_ref: null }); return; }
            if (!root && (panel.type === 'place' || panel.type === 'search' || panel.type === 'quest' || panel.type === 'quest-quick' || panel.type === 'schedule' || panel.type === 'ask' || panel.type === 'stop' || panel.type === 'stops' || panel.type === 'plan-view')) {
              open(rootOf[tab], snapFor[tab]);
              return;
            }
            // Apple Maps draws its own places but never says which was tapped: ask OSM what stands exactly there.
            if (Platform.OS === 'ios' && ready && onMap) void lookupPoint(lat, lng, false).then(found => {
              if (found.name) choose({ name: found.name, category: found.category ?? 'other', lat, lng, osm_ref: null, address: found.address });
            }).catch(() => {});
          }}
          onInteract={moving => { if (moving) touched.current ??= 'hand'; setInteracting(moving); }}
          edge={tab === 'map' && snap === 'peek' && !picking && !teaching && trackedPoint && trackedRow ? { point: trackedPoint, label: trackedRow.quest.name.length > 9 ? trackedRow.quest.name.slice(0, 8) + '…' : trackedRow.quest.name,
            inset: { top: topBar + 64, right: 76, left: 24, bottom: tabBar + PEEK + 24 + (invited || questioned ? 150 : 0) } } : null} />

        <TopBar top={insets.top} trip={trip} heroes={heroes} level={traveler.data?.level ?? null} unread={profile.data?.unread ?? 0}
          below={ready && shownSnap === 'peek' && !picking ? <View pointerEvents="box-none" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}><LocationChip /><DayChip /></View> : undefined} />
        {snap === 'peek' && <MapControls bottom={tabBar + PEEK + 12} follow={follow} gps={gps.state} accuracy={gps.fix?.accuracy ?? null}
          onSearch={() => { setResults([]); open({ type: 'search' }, 'half'); }}
          onGps={() => {
            if (!gpsWorking) { switchGps(true); return; }
            // Already on: bring me back to the middle and keep me there while I walk.
            setFollow(true);
            focusOn(myPoint(), 17);
          }} />}
        <SimControls stage={stage} top={topBar + 56} />
        {cards && (questioned ? <AskBanner bottom={tabBar + PEEK + 12} /> : <ProposalBanner bottom={tabBar + PEEK + 12} />)}
        <TogetherBanner bottom={tabBar + PEEK + 12} hidden={!me || tab !== 'map' || snap !== 'peek' || !!picking || teaching || introduce || !!ready && (questioned || invited)}
          asked={prepNow?.id === 'invite' || !!prep.find(p => p.id === 'invite')?.later} />
        {picking && root ? <PickBar kind={picking} bottom={tabBar} /> : <Sheet snap={shownSnap} onSnap={resize} bottom={tabBar} top={insets.top + 8} page={shownPanel}
          header={<SheetHeader panel={shownPanel} nearby={nearby} />}>
          <Panels panel={shownPanel} sharing={sharing} setSharing={setSharing} gpsOn={gpsOn} setGpsOn={switchGps}
            partners={live.partners} />
        </Sheet>}
        <TabBar tab={tab} onTab={setTab} bottom={insets.bottom} open={!!picking && root}
          badge={data ? data.quests.filter(q => q.status === 'NOT_STARTED' || q.status === 'IN_PROGRESS').length + (required && !required.done ? 1 : 0) : 0} />
        <Toast place={shownPanel.type + shownSnap} bottom={tabBar + (shownSnap === 'peek' && !(picking && root) ? PEEK : 0)} sheet={shownSnap !== 'peek'}
          top={shownSnap === 'peek' && (invited || !!picking || teaching) ? topBar + 60 : null} />
        {lesson && run && facts && settled === run && !reward && !locationProblem && <Coach guide={lesson} run={run} facts={facts} top={insets.top}
          bottom={insets.bottom} tabBar={tabBar} offline={offline} failedAt={Math.max(state.failedAt, stumbledAt)} onRun={setRun}
          onPractised={() => setPractised(true)} onClose={endLesson} />}
        {card && <EventCard key={card.key} event={card} top={insets.top + 6} onClose={() => { if (card.offer) forgetOffer(card); closeEvent(card.key); }}
          onGo={card.target ? () => goTo(card.target!) : undefined} onAnswer={card.offer ? yes => void answerEvent(card, yes) : undefined} />}
        {reward ? <RewardBurst reward={reward} onClose={closeReward} /> : moment && momentReward && <RewardBurst key={moment.key}
          reward={moment.target && moment.action ? { ...momentReward, action: { label: moment.action, run: () => goTo(moment.target!) } } : momentReward} onClose={() => closeEvent(moment.key)} />}
        {locationProblem && <LocationHelp problem={locationProblem} onRetry={startGps} onClose={() => setHelpClosed(true)} />}
      </View>
    </GameContext.Provider>
  );
}
