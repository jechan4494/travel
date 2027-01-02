// What to do now, always in view at the bottom of the map: the next thing to prepare while planning, the quest to go to
// on the way. One card with one main button, so nobody has to open a menu to know what is next.
import { useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, Pressable, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Text } from '@/components/Text';
import { Icon } from '@/components/Icon';
import { anchor } from '@/features/tutorial/anchors';
import { tripToday } from '@/features/trips/model';
import { color, radius, spacing, touch, type } from '@/theme/tokens';
import { avatarOf } from './characters';
import { useGame } from './game';
import { metres, type LngLat } from './motion';
import { Portrait } from './panels/AvatarView';
import { NextStep } from './panels/NextStep';
import { QuestThumb } from './panels/QuestThumb';
import type { PrepId, PrepStep } from './prepare';
import { rowsOf, todayProgress, trackerOrder } from './quest-flow';
import { distanceLabel, phases } from './quests';
import { FreeCard, StopCard, useCardMode } from './StopCard';
import { Btn, Meter, Press } from './ui';

/** My point on the map, re-read when it moves more than a few metres (GPS or the walking preview). */
function useMyPoint() {
  const game = useGame();
  const [point, setPoint] = useState<LngLat | null>(() => game.stage.here());
  const last = useRef(point);
  useEffect(() => game.stage.subscribe(() => {
    const now = game.stage.here();
    if (now ? last.current && metres(last.current, now) < 5 : !last.current) return;
    last.current = now;
    setPoint(now);
  }), [game.stage]);
  return point;
}

export function NowCard({ nearby }: { nearby: string | null }) {
  const game = useGame();
  const step = game.prepNow;
  const mode = useCardMode(s => s.mode), { journey } = game, travelling = journey.on && game.phase === 'ACTIVE' && !game.teaching;
  if (step && !journey.items.length) return <PrepCard step={step} steps={game.prep} />;
  // A quest on its way, or chosen, keeps its card; otherwise the day's stops lead.
  if (travelling && mode !== 'quest' && !(mode === null && game.goal?.quest)) {
    if (journey.items.length) return <StopCard nearby={nearby} />;
    if (journey.style === 'free') return <FreeCard />;
  }
  if (step) return <PrepCard step={step} steps={game.prep} />;
  return <QuestNow nearby={nearby} />;
}

/** Where the tutorial points for each step of getting ready. */
const anchors: Record<PrepId, string> = { stay: 'stay-pick', place: 'quest-new', quest: 'quest-new', invite: 'prep-invite' };
const icons: Record<PrepId, string> = { stay: 'bed', place: 'pin', quest: 'flag', invite: 'addUser' };

function PrepCard({ step, steps }: { step: PrepStep; steps: PrepStep[] }) {
  const game = useGame();
  const done = steps.filter(s => s.done).length;
  const look = avatarOf(game.ready?.data.members.find(m => m.user_id === game.me));
  return <Animated.View key={step.id} entering={FadeIn.duration(200)} accessibilityLabel="여행 준비" style={{ gap: 10, minHeight: 116 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
      <View style={{ width: 52, height: 52, borderRadius: 18, backgroundColor: color.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Portrait model={look.model} look={look.look} size={46} mood="happy" /></View>
      <View style={{ flex: 1, minWidth: 0 }} accessibilityLiveRegion="polite">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Text style={{ color: color.primaryInk, ...type.eyebrow }}>여행 준비 {done}/{steps.length}</Text>
          <View style={{ flexDirection: 'row', gap: 4, flex: 1 }}>{steps.map(s => <View key={s.id} style={{ width: 16, height: 5, borderRadius: 3,
            backgroundColor: s.done ? color.primary : s.id === step.id ? color.accent : color.lineStrong }} />)}</View>
        </View>
        <Text numberOfLines={1} style={{ color: color.text, fontSize: 18, lineHeight: 24, fontWeight: '800', letterSpacing: -0.4 }}>{step.title}</Text>
        <Text numberOfLines={1} style={{ color: color.muted, ...type.caption }}>{step.hint}</Text>
      </View>
    </View>
    <View style={{ flexDirection: 'row', gap: spacing.sm }}>
      <View ref={anchor(anchors[step.id])} collapsable={false} style={{ flexGrow: 1, flexDirection: 'row' }}>
        <Btn grow label={step.action} icon={icons[step.id]} onPress={() => game.prepare(step.id)} /></View>
      {!game.teaching && <Btn tone="plain" label="나중에" onPress={() => game.postpone(step.id)} />}
    </View>
  </Animated.View>;
}

/** Back to the day's stops, or to what is around when nothing is planned. */
function StopsButton({ wide }: { wide?: boolean }) {
  const game = useGame(), { journey } = game;
  if (!journey.on || game.phase !== 'ACTIVE' || game.teaching) return null;
  const stops = journey.items.length > 0 || journey.style === 'free', press = () => stops ? useCardMode.setState({ mode: 'stop' }) : game.open({ type: 'explore' }, 'full');
  if (wide) return <Btn grow tone="mint" icon={stops ? 'itinerary' : 'search'} label={stops ? '오늘 일정' : '주변 탐험'} onPress={press} />;
  return <Press label={stops ? '오늘 일정 카드 보기' : '주변 탐험하기'} onPress={press} scaleTo={0.92}
    style={{ width: touch, height: touch, borderRadius: radius.sm + 2, backgroundColor: color.sunken, alignItems: 'center', justifyContent: 'center' }}>
    <Icon name={stops ? 'itinerary' : 'search'} size={18} color={color.text} /></Press>;
}

function QuestNow({ nearby }: { nearby: string | null }) {
  const game = useGame();
  const point = useMyPoint();
  const { data, trip } = game.ready!;
  const today = tripToday(trip);
  const rows = useMemo(() => rowsOf(data, game.me, point), [data, game.me, point]);
  const order = useMemo(() => trackerOrder(rows, game.pinned, today), [rows, game.pinned, today]);
  const lead = order.find(r => r.quest.id === game.tracked) ?? order[0];
  const progress = todayProgress(data.quests, today);
  const { track } = game;
  const swipe = useRef({ order, lead, track });
  useEffect(() => { swipe.current = { order, lead, track }; });
  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 14 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
    onPanResponderRelease: (_, g) => { if (Math.abs(g.dx) > 40) move(g.dx < 0 ? 1 : -1); },
  }), []);
  function move(by: number) {
    const now = swipe.current;
    if (now.order.length < 2 || !now.lead) return;
    now.track(now.order[(now.order.indexOf(now.lead) + by + now.order.length) % now.order.length]!.quest.id);
  }

  if (!lead) return <View accessibilityLabel="퀘스트 추적" style={{ gap: 10, minHeight: 116 }}>
    <Pressable ref={anchor('quest-first')} accessibilityRole="button" onPress={() => game.setTab('quests')} style={{ flexDirection: 'row', alignItems: 'center',
      gap: spacing.md, minHeight: 52 }}>
      <View style={{ width: 52, height: 52, borderRadius: 18, backgroundColor: color.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={data.quests.length ? 'trophy' : 'sparkle'} size={26} color={color.accentInk} active /></View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: color.text, ...type.heading, fontSize: 17 }}>{data.quests.length ? '열린 퀘스트를 모두 끝냈어요' : '지도에서 퀘스트를 시작해요'}</Text>
        <Text style={{ color: color.muted, ...type.caption }}>{data.quests.length ? `${progress.today ? '오늘' : '이번 여행'} ${progress.done}/${progress.total} 완료`
          : '가고 싶은 장소를 누르면 돼요'}</Text>
      </View>
    </Pressable>
    <View ref={anchor('quest-new')} collapsable={false} style={{ flexDirection: 'row', gap: spacing.sm }}>
      <StopsButton wide />
      <Btn grow icon="plus" label={data.quests.length ? '새 퀘스트 만들기' : '첫 퀘스트 만들기'} onPress={() => game.startPick('quest')} /></View>
  </View>;

  const { quest, place, phase, distance: away } = lead;
  const here = nearby != null && nearby === quest.saved_id;
  const eyebrow = here ? '근처에 도착했어요' : phase === 'moving' || phase === 'arrived' ? phases[phase].label : '추적 중인 퀘스트';
  return <Animated.View key={quest.id} entering={FadeIn.duration(200)} accessibilityLabel="퀘스트 추적" style={{ gap: 8, minHeight: 116 }} {...pan.panHandlers}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`퀘스트 ${quest.name} 열기`} accessibilityHint={order.length > 1 ? '좌우로 밀면 다른 퀘스트로 넘어가요' : undefined}
        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 60 }} onPress={() => game.showQuest(quest.id)}>
        <QuestThumb quest={quest} place={place} size={54} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={{ color: here ? color.primaryInk : color.secondaryInk, ...type.eyebrow }}>
            {eyebrow}</Text>
          <Text numberOfLines={1} style={{ color: color.text, fontSize: 18, lineHeight: 24, fontWeight: '800', letterSpacing: -0.4 }}>{quest.name}</Text>
          <Text numberOfLines={1} style={{ color: color.muted, ...type.caption }}>
            {[place ? place.label || place.name : '장소 없는 퀘스트', away != null ? '직선 ' + distanceLabel(away) : null].filter(Boolean).join(' · ')}</Text>
        </View>
      </Pressable>
      <NextStep quest={quest} phase={phase} here={here} />
    </View>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      <Press label={`${progress.today ? '오늘의 모험' : '이번 여행'} ${progress.done}/${progress.total}. 퀘스트 모두 보기`} onPress={() => game.setTab('quests')} scaleTo={0.98}
        style={{ flexGrow: 1, flexShrink: 1, minHeight: touch, justifyContent: 'center', gap: 5 }}>
        <Text numberOfLines={1} style={{ color: color.muted, ...type.caption }}>{progress.today ? '오늘의 모험' : '이번 여행'} {progress.done}/{progress.total}</Text>
        <View style={{ flexDirection: 'row' }}><Meter value={progress.total ? progress.done / progress.total : 0} color={color.secondary} height={6} /></View>
      </Press>
      <StopsButton />
      {order.length > 1 && <Press label="다음 퀘스트 보기" onPress={() => move(1)} scaleTo={0.92}
        style={{ width: touch, height: touch, borderRadius: radius.sm + 2, backgroundColor: color.sunken, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="chevron" size={18} color={color.text} /></Press>}
      <View ref={anchor('quest-new')} collapsable={false}><Btn small tone="mint" icon="plus" label="퀘스트 추가" onPress={() => game.startPick('quest')} /></View>
    </View>
  </Animated.View>;
}
