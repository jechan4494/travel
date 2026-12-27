// The quest tracker on the map: today's progress and the one or two quests being followed, always in view, so
// nobody has to open a menu to know what is next. Tapping a quest shows it on the map with a small sheet.
import { useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, Pressable, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import { Text } from '@/components/Text';
import { Icon } from '@/components/Icon';
import { anchor } from '@/features/tutorial/anchors';
import { tripToday } from '@/features/trips/model';
import { read, remember } from '@/services/offline';
import { color, radius, shadow } from '@/theme/tokens';
import { avatarOf } from './characters';
import { useGame } from './game';
import { metres, type LngLat } from './motion';
import { Portrait } from './panels/AvatarView';
import { rowsOf, todayProgress, trackerOrder, type Row } from './quest-flow';
import { distanceLabel, needOf, questTypes, typeOf } from './quests';
import { staysWithPlaces, stayFor } from './stays';
import { StayQuestRow } from './StayQuest';
import { Meter, Press } from './ui';

/** My point on the map, re-read when it moves more than a few metres (GPS or the walking preview). */
function useMyPoint() {
  const game = useGame();
  const [point, setPoint] = useState<LngLat | null>(() => game.stage.get(game.me)?.point ?? null);
  const last = useRef(point);
  useEffect(() => game.stage.subscribe(() => {
    const now = game.stage.get(game.me)?.point ?? null;
    if (!now || (last.current && metres(last.current, now) < 5)) return;
    last.current = now;
    setPoint(now);
  }), [game.stage, game.me]);
  return point;
}

export function QuestTracker({ nearby, teaching }: { nearby: string | null; /** The tutorial points at its own 묵을곳 button. */ teaching?: boolean }) {
  const game = useGame();
  const { width } = useWindowDimensions();
  const [open, setOpenState] = useState(() => read<boolean>('tracker-open') !== false);
  const setOpen = (next: boolean) => { remember('tracker-open', next); setOpenState(next); };
  const point = useMyPoint();
  const ready = game.ready;
  const today = ready ? tripToday(ready.trip) : '';
  const rows = useMemo(() => ready ? rowsOf(ready.data, game.me, point) : [], [ready, game.me, point]);
  const order = useMemo(() => trackerOrder(rows, game.pinned, today), [rows, game.pinned, today]);
  if (!ready) return null;
  const { data } = ready;
  const progress = todayProgress(data.quests, today);
  const lead = order.find(r => r.quest.id === game.tracked) ?? order[0];
  const shown = lead ? [lead, ...order.filter(r => r !== lead)].slice(0, open && !game.interacting ? 2 : 1) : [];
  const compact = !open || game.interacting;
  const step = (by: number) => {
    if (order.length < 2 || !lead) return;
    const i = order.indexOf(lead);
    const next = order[(i + by + order.length) % order.length]!;
    game.track(next.quest.id);
  };
  const stay = game.phase === 'ACTIVE' ? staysWithPlaces(game.stays, data.places).find(s => s.stay.id === stayFor(game.stays, today)?.id)
    ?? staysWithPlaces(game.stays, data.places)[0] : undefined;
  const stayAway = stay && point && stay.place.lat != null ? metres(point, [stay.place.lng!, stay.place.lat]) : null;
  const maxWidth = Math.min(340, width - 24 - 56);
  // The row of buttons never outgrows its card: with the 묵을곳 distance, or on a small phone, some show only their icon.
  const narrow = maxWidth < 300;
  const tight = narrow || (!!stay && stayAway != null && order.length > 1);
  const required = !teaching && game.stayQuest && !game.stayQuest.done ? game.stayQuest : null;

  // Nothing to follow: no empty box, just an inviting button (or nothing at all while the map moves).
  if (!lead) {
    if (game.interacting) return null;
    return <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(120)} style={{ gap: 8, alignItems: 'flex-start' }}>
      {required && <View style={{ width: maxWidth, backgroundColor: 'rgba(255,253,248,0.97)', borderRadius: radius.lg, paddingHorizontal: 12, paddingVertical: 4, ...shadow.float }}>
        <StayQuestRow quest={required} /></View>}
      <View ref={anchor('quest-new')} collapsable={false}><Press label={data.quests.length ? '새 퀘스트 만들기 (열린 퀘스트를 모두 끝냈어요)' : '첫 퀘스트 만들기'} scaleTo={0.95}
        onPress={() => game.startPick('quest')}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 44, paddingHorizontal: 14, borderRadius: radius.md,
          backgroundColor: color.primary, ...shadow.float }}>
        <Icon name="plus" size={18} color={color.onPrimary} active />
        <Text style={{ color: color.onPrimary, fontSize: 14, fontWeight: '800' }}>
          {data.quests.length ? `오늘 ${progress.done}/${progress.total} · 새 퀘스트` : '첫 퀘스트 만들기'}</Text>
      </Press></View>
    </Animated.View>;
  }

  return (
    <Animated.View entering={FadeIn.duration(180)} layout={LinearTransition.duration(180)}
      accessibilityLabel="퀘스트 추적" style={{ width: maxWidth, backgroundColor: 'rgba(255,253,248,0.97)', borderRadius: radius.lg,
        paddingHorizontal: 12, paddingTop: 8, paddingBottom: compact ? 8 : 6, gap: 6, ...shadow.float }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`오늘의 모험 ${progress.done}/${progress.total}. 퀘스트 추적 ${open ? '접기' : '펼치기'}`}
        accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} hitSlop={8}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32 }}>
        <Text style={{ color: color.text, fontSize: 13, fontWeight: '800', letterSpacing: -0.2 }}>
          {progress.today ? '오늘의 모험' : '이번 여행'}</Text>
        <View style={{ flex: 1 }}><Meter value={progress.total ? progress.done / progress.total : 0} color={color.secondary} height={6} /></View>
        <Text style={{ color: color.muted, fontSize: 12, fontWeight: '800' }}>{progress.done}/{progress.total}</Text>
        <Icon name={open ? 'up' : 'down'} size={16} color={color.muted} />
      </Pressable>
      {required && !compact && <StayQuestRow quest={required} />}
      {shown.map((row, i) => <TrackerRow key={row.quest.id} row={row} first={i === 0} compact={compact} here={nearby === row.quest.saved_id}
        onSwipe={i === 0 ? step : undefined} count={order.length} />)}
      {!compact && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 2 }}>
        <View ref={anchor('quest-new')} collapsable={false}><SmallButton icon="plus" label="퀘스트 추가" hideLabel={narrow} onPress={() => game.startPick('quest')} /></View>
        {order.length > 1 && <>
          {!tight && <SmallButton icon="back" label="이전 퀘스트 추적" hideLabel onPress={() => step(-1)} />}
          <SmallButton icon="chevron" label="다음 퀘스트 추적" hideLabel onPress={() => step(1)} />
        </>}
        <View style={{ flex: 1 }} />
        {stay && stayAway != null && <SmallButton icon="bed" label={`묵을곳 ${distanceLabel(stayAway)}`} text={distanceLabel(stayAway)}
          onPress={() => void game.headTo({ name: stay.place.label || stay.place.name || '묵을곳', lat: stay.place.lat!, lng: stay.place.lng!,
            saved: stay.place.id })} />}
        <SmallButton icon="list" label="전체 보기" hideLabel={tight} onPress={() => game.setTab('quests')} />
      </View>}
    </Animated.View>
  );
}

function TrackerRow({ row, first, compact, here, onSwipe, count }: { row: Row; first: boolean; compact: boolean; here: boolean;
  onSwipe?: (by: number) => void; count: number }) {
  const game = useGame();
  const data = game.ready!.data;
  const { quest, place, distance } = row;
  const kind = typeOf(quest, place);
  const pinned = game.pinned === quest.id;
  const routed = game.goal?.quest === quest.id && game.goal.routed;
  const need = needOf(quest, data, game.me);
  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => !!onSwipe && Math.abs(g.dx) > 14 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
    onPanResponderRelease: (_, g) => { if (Math.abs(g.dx) > 40) onSwipe?.(g.dx < 0 ? 1 : -1); },
  }), [onSwipe]);
  const crew = quest.together ? quest.crew ?? [] : [];
  const done = quest.done_by ?? [];
  const where = distance != null ? `${routed ? '도보' : '직선'} ${distanceLabel(distance)}` : place ? '' : '장소 없음';
  // Arrived (or a quest with no place, done anywhere): the next tap finishes it right here.
  const action = row.phase === 'arrived' || here || (!place && need !== 'arrival')
    ? need === 'arrival' ? { label: '도착', icon: 'pin', run: () => void (place && game.arrive(place.id, false)) }
      : { label: '완료', icon: 'check', run: () => game.open({ type: 'quest-done', id: quest.id }, 'half') }
    : null;
  return (
    <View {...pan.panHandlers} style={{ flexDirection: 'row', alignItems: 'center', gap: 8,
      borderTopWidth: first ? 0 : 1, borderTopColor: color.line, paddingTop: first ? 0 : 6 }}>
      <Pressable accessibilityRole="button" style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 }}
        accessibilityLabel={`${first ? '추적 중' : '다음'}: ${quest.name}${where ? ', ' + where + ' 남음' : ''}, 보상 ${quest.reward} XP`
          + (first && count > 1 ? '. 좌우로 밀어 다른 퀘스트를 추적해요' : '')}
        onPress={() => game.showQuest(quest.id)}
        onLongPress={() => game.pin(pinned ? null : quest.id)}>
        <View style={{ width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center',
          backgroundColor: first ? color.secondary : color.sunken }}>
          <Icon name={first ? 'star' : questTypes[kind].icon} size={16} color={first ? color.text : color.muted} active={first} filled={first} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={{ color: color.text, fontSize: 14, lineHeight: 19, fontWeight: first ? '800' : '700',
            letterSpacing: -0.2 }}>{quest.name}</Text>
          {!compact && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {!!where && <Text numberOfLines={1} style={{ flexShrink: 1, color: here ? color.primaryInk : color.muted, fontSize: 12, fontWeight: '700' }}>
              {here ? '도착했어요' : `${where} 남음`}</Text>}
            {crew.length > 1 && <Crew ids={crew} done={done} />}
            <View style={{ flex: 1 }} />
            <Text numberOfLines={1} style={{ flexShrink: 0, color: color.secondaryInk, fontSize: 12, fontWeight: '800' }}>+{quest.reward} XP</Text>
          </View>}
        </View>
      </Pressable>
      {first && <Pressable accessibilityRole="button" accessibilityLabel={pinned ? '고정 해제' : '이 퀘스트 고정'} accessibilityState={{ selected: pinned }}
        hitSlop={6} onPress={() => game.pin(pinned ? null : quest.id)}
        style={{ width: 32, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="pin" size={16} color={pinned ? color.secondaryInk : color.faint} active={pinned} filled={pinned} />
      </Pressable>}
      {action && <Press label={`${quest.name} ${action.label}`} onPress={action.run} scaleTo={0.92}
        style={{ height: 44, minWidth: 52, paddingHorizontal: 10, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center',
          backgroundColor: color.secondary, flexDirection: 'row', gap: 4 }}>
        <Icon name={action.icon} size={15} color={color.text} active />
        <Text style={{ color: color.text, fontSize: 12, fontWeight: '800' }}>{action.label}</Text>
      </Press>}
    </View>
  );
}

/** Faces of a together quest's crew; a green ring marks who already did their part (with a ✓ for screen readers). */
function Crew({ ids, done }: { ids: string[]; done: string[] }) {
  const game = useGame();
  const data = game.ready!.data;
  return <View accessibilityLabel={`함께 완료 ${done.filter(id => ids.includes(id)).length}/${ids.length}`} style={{ flexDirection: 'row' }}>
    {ids.slice(0, 3).map((id, i) => {
      const look = avatarOf(data.members.find(m => m.user_id === id));
      const ok = done.includes(id);
      return <View key={id} style={{ width: 20, height: 20, borderRadius: 7, marginLeft: i ? -5 : 0, overflow: 'hidden',
        borderWidth: 1.5, borderColor: ok ? color.primary : color.surface, backgroundColor: color.accentSoft }}>
        <Portrait model={look.model} look={look.look} size={18} />
        {ok && <View style={{ position: 'absolute', right: 0, bottom: 0, width: 9, height: 9, borderRadius: 5, backgroundColor: color.primary,
          alignItems: 'center', justifyContent: 'center' }}><Icon name="check" size={7} color="#FFFFFF" active /></View>}
      </View>;
    })}
  </View>;
}

function SmallButton({ icon, label, text, onPress, hideLabel }: { icon: string; label: string; /** Shorter words to show. */ text?: string;
  onPress: () => void; hideLabel?: boolean }) {
  return <Press label={label} onPress={onPress} scaleTo={0.92} hitSlop={2}
    style={{ flexDirection: 'row', alignItems: 'center', gap: 4, height: 40, minWidth: 40, justifyContent: 'center',
      paddingHorizontal: hideLabel ? 0 : 10, borderRadius: radius.sm, backgroundColor: color.sunken }}>
    <Icon name={icon} size={15} color={color.text} />
    {!hideLabel && <Text style={{ color: color.text, fontSize: 12, fontWeight: '700' }}>{text ?? label}</Text>}
  </Press>;
}
