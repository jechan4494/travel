// The trip at a glance on the home sheet: getting ready, on the way, or what came of it.
import { router } from 'expo-router';
import { View } from 'react-native';
import { Icon } from '@/components/Icon';
import { Text } from '@/components/Text';
import { dayProgress } from '@/features/itinerary/order';
import { color, radius, shadow, spacing, type } from '@/theme/tokens';
import { member, placeName } from '@/types/adventure';
import { useExpedition, useTraveler } from '@/features/traveler/api';
import { useGame } from '../game';
import { tripDays } from '../stays';
import { Btn, Item, P } from '../ui';
import { styles } from './StopPanels';
import { wishesOf } from './WishPanel';

const dday = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86400_000);
const box = { backgroundColor: color.surface, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md, ...shadow.card } as const;
const Fact = ({ label, value }: { label: string; value: string }) => <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
  <Text numberOfLines={1} style={{ color: color.text, fontSize: 16, fontWeight: '800' }}>{value}</Text><Text style={{ color: color.muted, ...type.caption }}>{label}</Text></View>;

export function TripNow() {
  const game = useGame(), { journey, phase } = game, { data, trip } = game.ready!;
  const expedition = useExpedition(trip.id, data).data, level = useTraveler().data?.level;
  if (!journey.on || game.teaching) return null;
  const open = journey.items.length, share = dayProgress(journey.items, journey.today), day = tripDays(trip.start_date, trip.end_date).indexOf(journey.today) + 1;
  const quests = `${data.quests.filter(q => q.status === 'COMPLETED').length}/${data.quests.length}`;
  const head = (small: string) => <View style={{ gap: 2 }}>
    <Text style={{ color: color.primaryInk, ...type.label, fontWeight: '800' }}>{small}</Text>
    <Text accessibilityRole="header" style={{ color: color.text, ...type.title }}>{trip.name}</Text>
    <Text style={{ color: color.muted, ...type.caption }}>{trip.country} {trip.city} · {trip.start_date.replaceAll('-', '.')} – {trip.end_date.slice(5).replace('-', '.')}</Text></View>;
  const style = <Item icon={journey.style ? styles[journey.style].icon : 'sparkle'} title={`여행 방식 · ${journey.style ? styles[journey.style].title : '고르기'}`} hint="언제든 바꿀 수 있어요" onPress={() => game.open({ type: 'style' }, 'half')} />;

  if (phase === 'PLANNING') {
    const left = dday(journey.today, trip.start_date);
    return <View testID="trip-now" style={box}>
      {head(left > 0 ? `출발까지 ${left}일` : '오늘 출발해요')}
      <View style={{ flexDirection: 'row' }}><Fact label="메이트" value={`${data.members.length}명`} /><Fact label="일정" value={`${data.items.length}곳`} /><Fact label="가고 싶은 곳" value={`${wishesOf(data.places).length}곳`} /></View>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Btn grow small tone="mint" icon="itinerary" label="일정 만들기" onPress={() => router.push('/itinerary')} />
        <Btn grow small tone="mint" icon="search" label="지도에서 장소 찾기" onPress={() => game.open({ type: 'search' }, 'half')} /></View>
      <View>{style}<Item icon="users" title="여행 메이트 확인" hint={data.members.map(m => member(data, m.user_id)).join(', ')} onPress={() => game.setTab('trip')} /></View>
    </View>;
  }
  if (phase === 'ACTIVE') {
    const goals = [['오늘의 여행 시작', journey.marks.started], ['첫 장소 클리어', share.done > 0], ['오늘의 여행 마무리', journey.marks.ended]] as const;
    return <View testID="trip-now" style={box}>
      {head(day > 0 ? `DAY ${day} 여행 중` : '여행 중')}
      <View style={{ flexDirection: 'row' }}>
        <Fact label="방문 완료" value={share.total ? `${share.done}/${share.total}` : '자유 탐험'} /><Fact label="퀘스트" value={quests} />
        {level != null && <Fact label="레벨" value={`Lv.${level}`} />}{expedition && <Fact label="이번 여행 경험치" value={`${expedition.earned}`} />}</View>
      {share.total > 0 && <P soft>남은 방문 {share.left}곳{share.skipped ? ` · 건너뜀 ${share.skipped}곳` : ''}{journey.heading ? ` · 다음 목적지 ${placeName(data, journey.heading.saved_id)}` : ''}</P>}
      <View accessibilityLabel="오늘의 메인 퀘스트" style={{ gap: 6 }}>{goals.map(([name, done]) => <View key={name} accessible accessibilityLabel={`${name}, ${done ? '완료' : '아직'}`} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Icon name={done ? 'check' : 'flag'} size={16} color={done ? '#2F8F5B' : color.muted} active /><Text style={{ color: done ? color.muted : color.text, ...type.body }}>{name}</Text></View>)}</View>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Btn grow small icon="map" label="지도 열기" onPress={() => game.open({ type: 'home' }, 'peek')} />
        <Btn grow small tone="mint" icon="search" label="새로운 장소 탐험" onPress={() => game.open({ type: 'explore' }, 'full')} /></View>
      <View>{style}
        <Item icon="sun" title="오늘의 브리핑 다시 보기" onPress={() => game.open({ type: 'briefing' }, 'full')} />
        {(journey.marks.started || open > 0) && <Item icon="moon" title="오늘의 여행 마무리" onPress={() => game.open({ type: 'day-end' }, 'full')} />}</View>
    </View>;
  }
  if (phase !== 'COMPLETED') return null;
  const visited = new Set(data.visits.filter(v => v.user_id === game.me && !v.simulated).map(v => v.saved_id)), mine = data.items.filter(i => i.state !== undefined), unvisited = mine.filter(i => i.state === 'open').length;
  return <View testID="trip-now" style={box}>
    {head('다녀온 여행')}
    <View style={{ flexDirection: 'row' }}><Fact label="다녀온 곳" value={`${visited.size}곳`} /><Fact label="퀘스트" value={quests} /><Fact label="사진" value={`${data.photos.length}장`} />
      {expedition && <Fact label="받은 경험치" value={`${expedition.earned}`} />}</View>
    {visited.size > 0 && <P soft>{data.places.filter(p => visited.has(p.id)).map(p => p.label || p.name).join(', ')}</P>}
    {unvisited > 0 && <P soft>가지 못한 일정 {unvisited}곳은 그대로 남아 있어요. 경험치는 줄지 않아요.</P>}
    <View style={{ flexDirection: 'row', gap: spacing.sm }}>
      <Btn grow small icon="map" label="다녀온 지도 보기" onPress={() => { journey.view('all', 'all'); game.open({ type: 'home' }, 'peek'); }} />
      <Btn grow small tone="mint" icon="memory" label="사진과 기록" onPress={() => game.open({ type: 'memories' }, 'full')} /></View>
    {expedition && <Item icon="trophy" title="여행 결과와 레벨 보기" hint="출발지 기준 거리와 성장은 나에게만 보여요" onPress={() => router.push({ pathname: '/expedition', params: { trip: trip.id } })} />}
  </View>;
}
