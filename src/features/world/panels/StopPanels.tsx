// What can be done with one stop of today, where else to go, and which part of the plan the map shows.
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Icon } from '@/components/Icon';
import { Text } from '@/components/Text';
import { bandOf, bands, dayProgress, isOpen, stateOf } from '@/features/itinerary/order';
import { StopNumber } from '@/features/itinerary/Stops';
import { tripClock } from '@/features/trips/picks';
import { confirmAction } from '@/lib/dialog';
import { color, radius, spacing, type } from '@/theme/tokens';
import { member, placeName, type Item, type Style } from '@/types/adventure';
import { useGame } from '../game';
import { directions } from '../directions';
import { tripDays } from '../stays';
import { useStopView } from '../StopCard';
import { Btn, Chip, Item as Row1, P, Press, Row, Section } from '../ui';

/** One stop as a line: the same number as on the map. */
export function StopLine({ item, onPress, note }: { item: Item; onPress: () => void; note?: string }) {
  const { ready, journey } = useGame();
  const name = placeName(ready!.data, item.saved_id), state = stateOf(item);
  return <Press label={`${name}, ${state === 'done' ? '방문 완료' : state === 'skipped' ? '건너뜀' : `${journey.numbers.get(item.id)}번`}`} onPress={onPress} scaleTo={0.98}
    style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 52 }}>
    <StopNumber state={state} order={journey.numbers.get(item.id)} waiting={journey.waiting.has(item.id)} />
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text numberOfLines={2} style={{ color: state === 'open' ? color.text : color.muted, ...type.body, fontWeight: '700' }}>{name}</Text>
      <Text numberOfLines={1} style={{ color: color.muted, ...type.caption }}>{[item.starts?.slice(0, 5) ?? '시간 미정', item.fixed ? '예약' : '', note].filter(Boolean).join(' · ')}</Text>
    </View>
    <Icon name="chevron" size={16} color={color.muted} />
  </Press>;
}

export function StopPanel({ id }: { id: string }) {
  const game = useGame(), { journey } = game, data = game.ready?.data;
  const item = data?.items.find(i => i.id === id) ?? null, view = useStopView(item);
  if (!item || !view || !data) return <P soft>일정을 찾을 수 없어요. 메이트가 지웠을 수 있어요.</P>;
  const { place, name, original } = view, open = view.state === 'open', today = item.day === journey.today, on = journey.heading?.id === item.id;
  const others = journey.items.filter(i => isOpen(i) && i.id !== item.id), same = data.items.filter(i => i.saved_id === item.saved_id && i.id !== item.id);
  const mates = (item.done_by ?? []).map(m => member(data, m));
  const edit = () => game.open({ type: 'schedule', saved: item.saved_id, item: item.id }, 'full');
  return <>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
      <StopNumber state={view.state} order={view.order} waiting={view.waiting} size={40} />
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text accessibilityRole="header" style={{ color: color.text, ...type.title }}>{name}</Text>
        {!!original && <Text style={{ color: color.muted, ...type.label }}>{original}</Text>}
        <Text style={{ color: color.muted, ...type.caption }}>{[view.time ?? '시간 미정', item.minutes ? `${item.minutes}분` : '', item.fixed ? '예약' : '', view.category.label].filter(Boolean).join(' · ')}</Text>
      </View>
    </View>
    {view.late > 0 && <Notice title="예정 시간이 지났어요." text={`${view.time} 일정이에요. 늦어도 괜찮아요. 어떻게 할지 골라 주세요.`} />}
    {view.clash && <Notice title="다음 예약에 늦을 수 있어요." text={`${placeName(data, view.clash.booked.saved_id)} 예약이 ${view.clash.booked.starts!.slice(0, 5)}이에요. 머무는 시간만 더해도 ${view.clash.over}분이 겹쳐요. 이동 시간은 포함하지 않았어요.`}
      action={<Btn small tone="mint" icon="navigate" label="예약한 곳으로 먼저 가기" onPress={() => void journey.head(view.clash!.booked)} />} />}
    {open && today && <View style={{ flexDirection: 'row', gap: spacing.sm }}>
      {place?.lat != null && place.lng != null && <Btn grow tone="mint" icon="navigate" label="길찾기" onPress={() => directions(place.lat!, place.lng!, name)} />}
      <Btn grow icon="check" label="방문 완료" disabled={game.ready?.busy} onPress={() => void journey.clear(item)} />
    </View>}
    <View>
      {open && today && !(on && journey.chosen) ? <Row1 icon="flag" title="지금 방문하기" hint="목적지로 정해요. 다른 일정의 번호는 그대로예요" onPress={() => void journey.head(item)} /> : null}
      {open && today && others.length > 0 && <Row1 icon="route" title="다른 목적지 선택" hint={`남은 일정 ${others.length}곳에서 고르기`} onPress={() => game.open({ type: 'stops' }, 'half')} />}
      {open && today && on && others.length > 0 && <Row1 icon="clock" title="나중에 방문" hint={`일정에 남겨 두고 ${placeName(data, others[0]!.saved_id)}부터 가요`} onPress={() => void journey.head(others[0]!)} />}
      <Row1 icon="edit" title="일정 변경" hint="날짜, 시간, 머무는 시간, 메모" onPress={edit} />
      <Row1 icon="pin" title="상세 정보" hint="소개, 영업시간, 퀘스트" onPress={() => game.open({ type: 'place', saved: item.saved_id }, 'half')} />
      {open ? <Row1 icon="skip" title={today ? '오늘은 건너뛰기' : '건너뛰기'} hint="방문 완료로 세지 않고, 언제든 되돌릴 수 있어요" onPress={() => void journey.skip(item).then(() => game.open({ type: 'home' }, 'peek'))} />
        : <Row1 icon="undo" title={view.state === 'done' ? '방문 완료 취소' : '다시 일정에 넣기'} hint="원래 순서로 돌아가요" onPress={() => void journey.reopen(item)} />}
      <Row1 icon="trash" title="일정에서 빼기" hint={item.owner_id ? '나만 보는 일정이에요' : '모두의 일정에서 빠져요. 다녀온 기록은 남아요'} onPress={() => confirmAction('일정에서 뺄까요?', item.owner_id ? '장소는 지도에 그대로 있어요.' : '메이트의 일정에서도 빠져요. 다녀온 기록과 받은 점수는 그대로예요.',
        () => void game.ready!.act('item_delete', { id: item.id }).then(ok => { if (ok) game.open({ type: 'home' }, 'peek'); }), '빼기')} />
    </View>
    {mates.length > 0 && <P soft>{mates.join(', ')}님은 다녀왔어요. 내 일정과 점수에는 영향이 없어요.</P>}
    {same.length > 0 && <Section title="이곳의 다른 방문">{same.map(i => <StopLine key={i.id} item={i} note={`DAY ${dayNumber(game, i.day)}`} onPress={() => game.open({ type: 'stop', id: i.id }, 'half')} />)}</Section>}
  </>;
}
const dayNumber = (game: ReturnType<typeof useGame>, day: string) => tripDays(game.ready!.trip.start_date, game.ready!.trip.end_date).indexOf(day) + 1;

function Notice({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return <View accessibilityRole="alert" style={{ gap: spacing.sm, backgroundColor: '#FBE9E2', borderRadius: radius.lg, padding: spacing.md }}>
    <Text style={{ color: '#A8432A', ...type.body, fontWeight: '800' }}>{title}</Text>
    <Text style={{ color: color.text, ...type.caption }}>{text}</Text>{action}
  </View>;
}

/** Where else to go today. Choosing changes only where I am heading, never the order. */
export function StopsPanel() {
  const game = useGame(), { journey } = game, left = journey.items.filter(isOpen);
  return <>
    <P soft>목적지만 바뀌고 방문 순서와 메이트의 일정은 그대로예요.</P>
    {left.length ? <View>{left.map(i => <StopLine key={i.id} item={i} note={journey.heading?.id === i.id ? '지금 목적지' : undefined} onPress={() => void journey.head(i)} />)}</View> : <P>오늘 남은 일정이 없어요.</P>}
    {journey.chosen && left.length > 1 && <Btn small tone="plain" icon="undo" label="방문 순서대로 가기" onPress={() => void journey.head(null)} />}
    <Btn tone="mint" icon="search" label="주변에서 새로운 곳 찾기" onPress={() => game.open({ type: 'explore' }, 'full')} />
  </>;
}

/** The map's day and time of day. Only hides and shows: the numbers stay those of the whole day. */
export function PlanView() {
  const game = useGame(), { journey, ready } = game;
  if (!ready) return null;
  const days = tripDays(ready.trip.start_date, ready.trip.end_date), all = journey.shown === null && ready.data.items.length > 0, day = all ? null : journey.shown ?? journey.today;
  const list = ready.data.items.filter(i => (day === null || i.day === day) && (journey.band === 'all' || bandOf(i.starts) === journey.band));
  const now = bandOf(tripClock(ready.trip.timezone)), share = dayProgress(ready.data.items, day);
  return <>
    <Section title="날짜"><Row>
      {days.map((d, i) => <Chip key={d} label={`DAY ${i + 1}${d === journey.today ? ' · 오늘' : ''}`} active={day === d} onPress={() => journey.view(d, journey.band)} />)}
      <Chip label="전체 일정" active={all} onPress={() => journey.view('all', journey.band)} />
    </Row></Section>
    <Section title="시간대"><Row>
      {bands.map(b => <Chip key={b.id} label={b.label + (b.id === now && day === journey.today ? ' · 지금' : '')} active={journey.band === b.id} onPress={() => journey.view(journey.shown ?? 'all', b.id)} />)}
    </Row></Section>
    {day !== null && share.total > 0 && <P soft>방문 완료 {share.done}/{share.total} · 남은 방문 {share.left}곳{share.skipped ? ` · 건너뜀 ${share.skipped}곳` : ''}</P>}
    {list.length ? <View>{list.map(i => <StopLine key={i.id} item={i} note={day === null ? `DAY ${days.indexOf(i.day) + 1}` : undefined} onPress={() => game.open({ type: 'stop', id: i.id }, 'half')} />)}</View>
      : <P soft>{journey.band === 'all' ? '이날은 아직 일정이 없어요. 지도에서 장소를 눌러 추가해 보세요.' : '이 시간대에는 일정이 없어요.'}</P>}
    <StyleRow />
    <Row1 icon="itinerary" title="일정표에서 고치기" hint="끌어서 순서 바꾸기, 시간 정하기" onPress={() => router.push('/itinerary')} />
  </>;
}

export const styles: Record<Style, { icon: string; title: string; text: string; start: string }> = {
  plan: { icon: 'itinerary', title: '계획형', text: '가보고 싶은 장소와 방문 순서를 미리 계획하고, 일정에 맞춰 모험을 떠나요.', start: '계획형으로 시작' },
  free: { icon: 'sparkle', title: '자유형', text: '오늘의 기분과 주변 상황에 맞춰 새로운 장소를 발견하고 자유롭게 모험을 떠나요.', start: '자유형으로 시작' },
};
function StyleRow() {
  const game = useGame(), { style } = game.journey;
  return <Row1 icon={style ? styles[style].icon : 'sparkle'} title={`여행 방식 · ${style ? styles[style].title : '아직 고르지 않았어요'}`} hint="언제든 바꿀 수 있고 일정과 기록은 그대로예요" onPress={() => game.open({ type: 'style' }, 'half')} />;
}

/** Two ways to travel, one plan underneath: choosing changes what is shown first and nothing that is kept. */
export function StyleChoice({ value, busy, onPick }: { value: Style | null; busy?: boolean; onPick: (style: Style) => void }) {
  return <View style={{ gap: spacing.sm }}>{(Object.keys(styles) as Style[]).map(id => { const s = styles[id], on = value === id;
    return <Press key={id} label={s.start} selected={on} disabled={busy} onPress={() => onPick(id)} scaleTo={0.98} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.lg,
      backgroundColor: on ? color.primarySoft : color.surface, borderWidth: 1.5, borderColor: on ? color.primary : color.line }}>
      <Icon name={s.icon} size={24} color={color.primaryInk} active />
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={{ color: color.text, ...type.body, fontWeight: '800' }}>{on ? s.title : s.start}</Text>
        <Text style={{ color: color.muted, ...type.caption }}>{s.text}</Text></View>
      {on && <Icon name="check" size={18} color={color.primaryInk} active />}
    </Press>; })}</View>;
}
export function StylePanel() {
  const game = useGame();
  return <>
    <StyleChoice value={game.journey.style} busy={game.ready?.busy} onPick={style => void game.journey.setStyle(style).then(() => game.back())} />
    <P soft>일정, 방문 기록, 퀘스트, 경험치는 바뀌지 않아요. 메이트는 각자 고를 수 있어요.</P>
    {!game.journey.style && <Btn tone="plain" label="나중에 선택" onPress={game.back} />}
  </>;
}
