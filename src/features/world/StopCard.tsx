// A travel day at a glance, at the bottom of the map: where to go next, the way there, and the button that clears it.
import { View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { create } from 'zustand';
import { Icon } from '@/components/Icon';
import { Text } from '@/components/Text';
import { clash, dayProgress, lateBy, stateOf } from '@/features/itinerary/order';
import { StopNumber } from '@/features/itinerary/Stops';
import { usePlaceNames } from '@/features/places/usePlace';
import { tripClock } from '@/features/trips/picks';
import { color, radius, spacing, touch, type } from '@/theme/tokens';
import { placeName, type Item } from '@/types/adventure';
import { useGame } from './game';
import { useNow } from './LocationChip';
import { directions } from './directions';
import { categories } from './places';
import { Btn, Press } from './ui';

/** Which card is at the bottom when a day has both stops and quests. */
export const useCardMode = create<{ mode: 'stop' | 'quest' | null }>()(() => ({ mode: null }));

/** Everything a stop is called and how it stands now, for the card, its sheet and the briefing. */
export function useStopView(item: Item | null) {
  const game = useGame(), now = useNow(30_000), ready = game.ready;
  const place = item ? game.savedPlace(item.saved_id) : undefined;
  const found = usePlaceNames([place?.osm_ref ?? null]);
  if (!item || !ready) return null;
  const clock = tripClock(ready.trip.timezone, new Date(now)), name = placeName(ready.data, item.saved_id), names = place?.osm_ref ? found?.[place.osm_ref] : undefined;
  const original = names?.original ?? (names && names.shown !== name ? names.shown : null);
  return { item, place, name, original, category: categories[place?.category ?? 'other'], clock, time: item.starts?.slice(0, 5) ?? null, state: stateOf(item),
    order: game.journey.numbers.get(item.id), waiting: game.journey.waiting.has(item.id), late: lateBy(item, game.journey.today, clock),
    clash: clash(ready.data.items, game.journey.today, clock, item) };
}

const IconButton = ({ icon, label, onPress }: { icon: string; label: string; onPress: () => void }) => <Press label={label} onPress={onPress} scaleTo={0.92}
  style={{ width: touch, height: touch, borderRadius: radius.sm + 2, backgroundColor: color.sunken, alignItems: 'center', justifyContent: 'center' }}>
  <Icon name={icon} size={18} color={color.text} active /></Press>;

export function StopCard({ nearby }: { nearby: string | null }) {
  const game = useGame(), { journey } = game;
  const view = useStopView(journey.heading);
  const share = dayProgress(journey.items, journey.today);
  const quests = <IconButton icon="flag" label="퀘스트 카드 보기" onPress={() => useCardMode.setState({ mode: 'quest' })} />;
  if (!view) {
    const cleared = share.done > 0, ended = journey.marks.ended;
    return <Animated.View entering={FadeIn.duration(200)} accessibilityLabel="오늘의 목적지" style={{ gap: 10, minHeight: 116 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 52 }}>
        <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: color.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={ended ? 'moon' : cleared ? 'trophy' : 'flag'} size={24} color={color.accentInk} active /></View>
        <View style={{ flex: 1, minWidth: 0 }} accessibilityLiveRegion="polite">
          <Text style={{ color: color.text, fontSize: 16, lineHeight: 22, fontWeight: '800' }}>{ended ? '오늘의 여행을 마무리했어요' : cleared ? '오늘의 여행 일정을 클리어했어요!' : '오늘 남은 일정이 없어요'}</Text>
          <Text numberOfLines={1} style={{ color: color.muted, ...type.caption }}>방문 완료 {share.done}/{share.total}{share.skipped ? ` · 건너뜀 ${share.skipped}곳` : ''}</Text>
        </View>
        {quests}
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Btn grow tone={ended ? 'pink' : 'mint'} icon="search" label="주변 탐험" onPress={() => game.open({ type: 'explore' }, 'full')} />
        {!ended && <Btn grow icon="moon" label="하루 마무리" onPress={() => game.open({ type: 'day-end' }, 'full')} />}
      </View>
    </Animated.View>;
  }
  const { item, place, name, original } = view, here = nearby != null && nearby === item.saved_id, warn = view.late > 0 || !!view.clash;
  // The map goes to it as well, so it is clear which place this is about.
  const menu = () => { if (place?.lat != null && place.lng != null) game.focus([place.lng, place.lat], 16); game.open({ type: 'stop', id: item.id }, 'half'); };
  return <Animated.View key={item.id} entering={FadeIn.duration(200)} accessibilityLabel="오늘의 목적지" style={{ gap: 8, minHeight: 116 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      <Press label={`${view.order}번 ${name}. 다른 선택 보기`} onPress={menu} scaleTo={0.98}
        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 60 }}>
        <StopNumber state="open" order={view.order} waiting={view.waiting} size={44} />
        <View style={{ flex: 1, minWidth: 0 }} accessibilityLiveRegion="polite">
          <Text numberOfLines={1} style={{ color: here ? color.primaryInk : color.secondaryInk, ...type.eyebrow }}>
            방문 완료 {share.done}/{share.total} · {here ? '근처에 도착했어요' : journey.chosen ? '현재 목적지' : '다음 목적지'}</Text>
          <Text numberOfLines={1} style={{ color: color.text, fontSize: 18, lineHeight: 24, fontWeight: '800', letterSpacing: -0.4 }}>{name}</Text>
          <Text numberOfLines={1} style={{ color: warn ? '#A8432A' : color.muted, ...type.caption, fontWeight: warn ? '700' : '500' }}>
            {view.late > 0 ? `${view.time} · 예정 시간이 지났어요` : view.clash ? '다음 예약에 늦을 수 있어요' : [view.time ?? '시간 미정', view.category.label, original].filter(Boolean).join(' · ')}</Text>
        </View>
      </Press>
      {quests}
      <IconButton icon="more" label="목적지 메뉴" onPress={menu} />
    </View>
    <View style={{ flexDirection: 'row', gap: spacing.sm }}>
      {place?.lat != null && place.lng != null && <Btn grow tone="mint" icon="navigate" label="길찾기" onPress={() => directions(place.lat!, place.lng!, name)} />}
      <Btn grow icon="check" label="방문 완료" tone={here ? 'butter' : 'pink'} disabled={game.ready?.busy} onPress={() => void journey.clear(item)} />
    </View>
  </Animated.View>;
}

/** A free day with nothing planned is not a failure: it starts from what is around. */
export function FreeCard() {
  const game = useGame();
  return <Animated.View entering={FadeIn.duration(200)} accessibilityLabel="오늘의 목적지" style={{ gap: 10, minHeight: 116 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 52 }}>
      <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: color.accentSoft, alignItems: 'center', justifyContent: 'center' }}><Icon name="sparkle" size={24} color={color.accentInk} active /></View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ color: color.text, fontSize: 17, lineHeight: 23, fontWeight: '800' }}>오늘은 어디로 가 볼까요?</Text>
        <Text numberOfLines={1} style={{ color: color.muted, ...type.caption }}>지금 가기 좋은 주변 장소를 찾아드려요</Text>
      </View>
      <IconButton icon="flag" label="퀘스트 카드 보기" onPress={() => useCardMode.setState({ mode: 'quest' })} />
    </View>
    <View style={{ flexDirection: 'row', gap: spacing.sm }}>
      <Btn grow icon="search" label="주변 탐험하기" onPress={() => game.open({ type: 'explore' }, 'full')} />
      <Btn grow tone="mint" icon="itinerary" label="일정 만들기" onPress={() => game.open({ type: 'search' }, 'half')} />
    </View>
  </Animated.View>;
}

/** The day on the map and how far along I am; opens the day and time filter. */
export function DayChip() {
  const { journey, ready, phase } = useGame();
  const game = useGame();
  if (!ready || !journey.on || (!ready.data.items.length && phase !== 'ACTIVE') || phase === 'COMPLETED' || phase === 'CANCELLED') return null;
  const all = journey.shown === null && ready.data.items.length > 0, day = journey.shown ?? journey.today, share = dayProgress(ready.data.items, day);
  const label = all ? '전체 일정' : journey.dayName(day), band = bandsLabel(journey.band);
  const words = [label + (band ? ` ${band}` : ''), !all && share.total ? `${share.done}/${share.total}` : ''].filter(Boolean).join(' · ');
  return <Press label={`${words}. 날짜와 시간대 고르기`} onPress={() => game.open({ type: 'plan-view' }, 'half')} scaleTo={0.97}
    style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 12, borderRadius: radius.md, backgroundColor: 'rgba(255,253,248,0.97)' }}>
    <Icon name="itinerary" size={16} color={color.primaryInk} active />
    <Text numberOfLines={1} style={{ color: color.text, fontSize: 13, fontWeight: '800' }}>{words}</Text>
    <Icon name="down" size={14} color={color.muted} />
  </Press>;
}
const bandsLabel = (band: string) => ({ morning: '오전', lunch: '점심', afternoon: '오후', evening: '저녁', none: '시간 미정' } as Record<string, string>)[band] ?? '';
