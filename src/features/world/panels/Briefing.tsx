// 오늘의 여행 브리핑: once a day for each person, the first time the app is open on a travel day.
import { useEffect, useRef } from 'react';
import { View } from 'react-native';
import { Icon } from '@/components/Icon';
import { Text } from '@/components/Text';
import { bandOf, bands, dayProgress, isOpen } from '@/features/itinerary/order';
import { tripClock } from '@/features/trips/picks';
import { color, radius, spacing, type } from '@/theme/tokens';
import { useGame } from '../game';
import { useNow } from '../LocationChip';
import { tripDays } from '../stays';
import { useStopView } from '../StopCard';
import { useWeather } from '../weather';
import { rowsOf } from '../quest-flow';
import { Btn, Footer, P, Row, Section } from '../ui';
import { StopLine, StyleChoice, styles } from './StopPanels';

const order = bands.map(b => b.id).filter(b => b !== 'all');

export function BriefingPanel() {
  const game = useGame(), { journey, ready } = game, now = useNow(30_000), view = useStopView(journey.heading);
  const weather = useWeather(game.center ?? game.stage.here(), journey.today);
  // Seen once it is open, however it is closed.
  const told = useRef(false);
  useEffect(() => { if (!told.current && !journey.marks.briefed) { told.current = true; void journey.mark('briefed'); } }, [journey]);
  if (!ready) return null;
  const { trip, data } = ready, day = tripDays(trip.start_date, trip.end_date).indexOf(journey.today) + 1, clock = tripClock(trip.timezone, new Date(now)), band = bandOf(clock);
  const share = dayProgress(journey.items, journey.today), quests = rowsOf(data, game.me, null), finished = data.quests.filter(q => q.status === 'COMPLETED').length;
  const left = journey.items.filter(isOpen), shown = order.filter(b => b === 'none' || order.indexOf(b) >= order.indexOf(band)), past = left.filter(i => !shown.includes(bandOf(i.starts)));
  const free = journey.style === 'free' || !journey.items.length;
  const [year, month, date] = journey.today.split('-');
  return <>
    <View style={{ backgroundColor: color.primarySoft, borderRadius: radius.xl, padding: spacing.lg, gap: spacing.sm }}>
      <Text style={{ color: color.primaryInk, ...type.label, fontWeight: '800' }}>DAY {day} · {trip.city}</Text>
      <Text accessibilityRole="header" style={{ color: color.text, ...type.display }}>{band === 'morning' ? '오늘의 모험을 시작해요' : '오늘의 모험을 이어가요'}</Text>
      <Text style={{ color: color.text, ...type.body }}>{`${year}년 ${+month!}월 ${+date!}일 · 현지 시각 ${clock}`}</Text>
      {weather && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Icon name={weather.icon} size={18} color={color.primaryInk} />
        <Text style={{ color: color.text, ...type.label }}>{`${weather.label} ${weather.now}°${weather.high != null && weather.low != null ? ` (${Math.round(weather.low)}°~${Math.round(weather.high)}°)` : ''}${weather.rain != null ? ` · 비 올 확률 ${weather.rain}%` : ''}`}</Text>
        <Text style={{ color: color.muted, ...type.caption }}>Open-Meteo</Text></View>}
    </View>
    <View style={{ flexDirection: 'row', gap: spacing.sm }}>{[['방문 예정', share.total ? `${share.left}곳` : '자유 탐험'], ['퀘스트', `${finished}/${data.quests.length}`], ['여행 방식', journey.style ? styles[journey.style].title : '미정']].map(([label, value]) =>
      <View key={label} style={{ flex: 1, backgroundColor: color.surface, borderRadius: radius.md, padding: 10, alignItems: 'center', gap: 2 }}>
        <Text numberOfLines={1} style={{ color: color.text, fontSize: 16, fontWeight: '800' }}>{value}</Text><Text style={{ color: color.muted, ...type.caption }}>{label}</Text></View>)}</View>
    {!journey.style && <Section title="이번 여행은 어떻게 다닐까요?"><StyleChoice value={null} busy={ready.busy} onPick={style => void journey.setStyle(style)} /></Section>}
    {view && <Section title={share.done ? '다음 목적지' : '첫 번째 목적지'}><StopLine item={view.item} note={view.late > 0 ? '예정 시간이 지났어요' : undefined} onPress={() => game.open({ type: 'stop', id: view.item.id }, 'half')} /></Section>}
    {left.length > 1 && <Section title="남은 일정 미리보기">
      {shown.map(b => { const list = left.filter(i => bandOf(i.starts) === b); return list.length > 0 && <View key={b}><P soft>{bands.find(x => x.id === b)!.label}</P>
        {list.map(i => <StopLine key={i.id} item={i} onPress={() => game.open({ type: 'stop', id: i.id }, 'half')} />)}</View>; })}
      {past.length > 0 && <P soft>예정 시간이 지난 일정이 {past.length}곳 있어요. 서두르지 말고 일정에서 정리해 보세요.</P>}
    </Section>}
    {!journey.items.length && <P>정해진 일정이 없어도 괜찮아요. 마음 가는 곳부터 시작해 보세요.</P>}
    {quests.length > 0 && !free && <P soft>열린 퀘스트 {quests.filter(r => r.phase !== 'done').length}개가 기다리고 있어요.</P>}
    <Row>
      <Btn small tone="mint" icon="search" label="주변 탐험하기" onPress={() => game.open({ type: 'explore' }, 'full')} />
      <Btn small tone="plain" label="건너뛰기" onPress={() => game.open({ type: 'home' }, 'peek')} />
    </Row>
    <Footer>
      <Btn grow icon="play" label={journey.marks.started ? '지도로 가기' : '오늘의 여행 시작'} onPress={() => { if (!journey.marks.started) void journey.mark('started'); if (free && !left.length) game.open({ type: 'explore' }, 'full'); else game.open({ type: 'home' }, 'peek'); }} />
      <Btn tone="plain" label="일정 확인" onPress={() => game.open({ type: 'plan-view' }, 'full')} />
    </Footer>
  </>;
}
