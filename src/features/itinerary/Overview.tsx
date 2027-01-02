import { useEffect, useMemo, useState } from 'react';
import { read, remember } from '@/services/offline';
import { ScrollView, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Text } from '@/components/Text';
import { Board } from '@/components/Adventure';
import { Paper } from '@/components/Paper';
import { titleOf } from '@/constants/navigation';
import { useAdventure, type Ready } from '@/features/trips/useAdventure';
import { tripToday, validDate } from '@/features/trips/model';
import { ahead, halfHours, isTime, tripClock } from '@/features/trips/picks';
import { categories } from '@/features/world/places';
import { distanceLabel } from '@/features/world/quests';
import { Btn, Chip, Clock, Empty, Input, Meter, Press, Segments } from '@/features/world/ui';
import { color, radius, shadow, spacing, type } from '@/theme/tokens';
import { usePlanDay } from '@/stores/planDay';
import { placeName } from '@/types/adventure';
import { planItem } from './api';
import { byTime, dayProgress, destination, early, isOpen, remaining, shorterOrder } from './order';
import { useStops } from './useStops';
import { Stops } from './Stops';

export default function Overview() {
  const state = useAdventure();
  return <Board title={titleOf('itinerary')} state={state}>{ready => <Paper><Plan state={ready} /></Paper>}</Board>;
}

/** Every date of the trip (at most a month), so empty days can be planned too. */
function tripDays(start: string, end: string) {
  const out: string[] = [];
  const d = new Date(start + 'T00:00:00Z');
  for (let i = 0; i < 31 && d.toISOString().slice(0, 10) <= end; i++) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

function Plan({ state }: { state: Ready }) {
  const { data, trip, busy, act } = state, plans = useStops(state);
  const client = useQueryClient();
  const days = tripDays(trip.start_date, trip.end_date);
  const today = tripToday(trip);
  const [day, setDay] = useState(() => { const seen = usePlanDay.getState(); return seen?.trip === trip.id && days.includes(seen.day) ? seen.day : days.includes(today) ? today : trip.start_date; });
  // The map numbers the day that is open here.
  useEffect(() => { usePlanDay.setState({ trip: trip.id, day }, true); }, [trip.id, day]);
  const [starts, time] = useState('');
  const [minutes, stay] = useState('');
  const [memo, note] = useState('');
  const [place, select] = useState('');
  const [timeline, toggle] = useState(false);
  const planned = data.items.filter(i => i.day === day), items = timeline ? byTime(planned) : planned;
  const next = destination(data.items, day, data.mine?.current), share = dayProgress(data.items, day), percent = share.total ? Math.round(100 * share.done / share.total) : 0;
  const clock = tripClock(trip.timezone);
  // Keeping an order that differs from the times is fine: said once, and again only after the order or the times change.
  const odd = early(planned), sign = planned.map(i => i.id + i.starts).join(), keptKey = 'order-kept-' + trip.id + day;
  const [kept, keep] = useState<Record<string, string>>({});
  const mismatch = !timeline && odd.size > 0 && (kept[day] ?? read<string>(keptKey)) !== sign;
  // Spending planned at the day's places, per currency, as the members wrote it down.
  const spend = new Map<string, number>();
  for (const item of items) {
    const p = data.places.find(x => x.id === item.saved_id);
    if (p?.cost != null) spend.set(p.cost_currency ?? 'KRW', (spend.get(p.cost_currency ?? 'KRW') ?? 0) + Number(p.cost));
  }
  function map(id?: string) {
    // The world map is the home screen; it focuses the place and opens its panel.
    router.dismissTo({ pathname: '/', params: { place: id ?? '' } });
  }
  const order = (ids: string[]) => void act('reorder', { day, before: data.items.filter(i => i.day === day).map(i => i.id), ids });
  const canPlan = data.items.some(i => i.fixed !== undefined);
  const shorter = useMemo(() => timeline ? null : shorterOrder(data.items.filter(i => i.day === day).map(i => {
    const p = data.places.find(x => x.id === i.saved_id);
    return { id: i.id, fixed: !!i.fixed || !isOpen(i), point: p?.lat != null && p.lng != null ? [p.lng, p.lat] : null };
  })), [data, day, timeline]);
  // Saved places nobody has put on any day yet come first in the form.
  const placed = new Set(data.items.map(i => i.saved_id));
  const unplaced = data.places.filter(p => !placed.has(p.id) && p.category !== 'stay');
  // What was agreed on ("여기 어때?") comes before what is only saved.
  const stops = unplaced.filter(p => p.status === 'planned'), loose = unplaced.filter(p => !stops.includes(p)), rest = data.places.filter(p => !unplaced.includes(p));
  const from = day === today ? clock : undefined;
  const valid = validDate(day) && ahead(day, today) && (starts ? isTime(starts) && halfHours(from).includes(starts) : plans.on) && day >= trip.start_date && day <= trip.end_date &&
    !!place && (minutes ? Number.isInteger(+minutes) && +minutes > 0 && +minutes <= 1440 : true);
  return <>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm, paddingVertical: 4 }}>
      {days.map((d, n) => {
        const on = d === day;
        const count = data.items.filter(i => i.day === d).length;
        return <Press key={d} label={`DAY ${n + 1} · ${d}`} role="tab" selected={on} onPress={() => setDay(d)}
          style={{ width: 64, paddingVertical: 9, borderRadius: radius.md, alignItems: 'center', gap: 1,
            backgroundColor: on ? color.primary : color.surface, ...(on ? {} : shadow.card) }}>
          <Text style={{ color: on ? 'rgba(255,255,255,0.8)' : color.muted, fontSize: 11, fontWeight: '700' }}>DAY {n + 1}</Text>
          <Text style={{ color: on ? '#FFFFFF' : color.text, fontSize: 16, fontWeight: '800' }}>{d.slice(5).replace('-', '.')}</Text>
          <View style={{ width: 5, height: 5, borderRadius: 3, marginTop: 2,
            backgroundColor: count ? (on ? color.accent : color.secondary) : 'transparent' }} />
        </Press>;
      })}
    </ScrollView>

    <View style={{ backgroundColor: color.surface, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm, ...shadow.card }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <Text style={{ color: color.text, fontSize: 18, fontWeight: '800', letterSpacing: -0.3 }}>
          {day === today ? '오늘' : `DAY ${days.indexOf(day) + 1}`} 일정 {items.length}곳</Text>
        {share.total > 0 && <Text style={{ color: color.primaryInk, ...type.label }}>방문 완료 {share.done}/{share.total}</Text>}
      </View>
      {share.total > 0 && <Meter value={percent / 100} color={color.primary} height={7} />}
      {share.total > 0 && <Text style={{ color: color.muted, ...type.caption }}>남은 방문 {share.left}곳{share.skipped ? ` · 건너뜀 ${share.skipped}곳` : ''}</Text>}
      {spend.size > 0 && <Text style={{ color: color.muted, ...type.caption }}>
        예상 경비 {[...spend].map(([c, v]) => `${v.toLocaleString('ko-KR')}${c === 'JPY' ? '엔' : '원'}`).join(' · ')}</Text>}
      {next && <Btn icon="navigate" label={`다음 목적지 ${remaining(data.items).get(next.id)}번 · ${placeName(data, next.saved_id)}`} onPress={() => map(next.saved_id)} />}
      <Segments value={timeline ? 'time' : 'order'} onChange={v => toggle(v === 'time')}
        options={[{ id: 'order', label: '우리 순서' }, { id: 'time', label: '시간순' }]} />
    </View>

    {!items.length && <Empty icon="itinerary" title="이날 등록한 일정이 없어요" hint={ahead(day, today) ? '아래에서 저장한 장소를 골라 시간을 정해요.' : undefined} />}
    {mismatch && <View accessibilityRole="alert" style={{ backgroundColor: color.accentSoft, borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm }}>
      <Text style={{ color: color.text, ...type.body, fontWeight: '700' }}>방문 순서와 예정 시간이 일치하지 않아요.</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        <Btn small tone="mint" label="현재 순서 유지" disabled={busy} onPress={() => { remember(keptKey, sign); keep(old => ({ ...old, [day]: sign })); }} />
        <Btn small tone="mint" icon="clock" label="시간순으로 정렬" disabled={busy} onPress={() => order(byTime(planned).map(i => i.id))} />
      </View>
      <Text style={{ color: color.muted, ...type.caption }}>예정 시간을 고치려면 아래에서 그 일정을 누르세요. 예약한 시간은 바뀌지 않아요.</Text>
    </View>}
    {shorter && !mismatch && <View style={{ backgroundColor: color.accentSoft, borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm }}>
      <Text style={{ color: color.text, ...type.body, fontWeight: '700' }}>직선거리로 {distanceLabel(shorter.before)} → {distanceLabel(shorter.after)}로 줄일 수 있어요</Text>
      <Text style={{ color: color.muted, ...type.caption }}>첫 장소와 예약, 끝낸 일정은 그대로 둬요. 실제 길과 이동 시간은 다를 수 있어요.</Text>
      <Btn small tone="mint" icon="route" label="이 순서로 바꾸기" disabled={busy} onPress={() => order(shorter.ids)} />
    </View>}
    <Stops key={day} items={items} data={data} days={days} today={today} from={from} day={day} timeline={timeline} busy={busy} onOrder={order} onMap={map}
      mine={plans.on} waiting={plans.waiting} clock={clock}
      onDone={item => { if (!busy) void plans.set(item, item.done ? 'open' : 'done'); }}
      onSkip={item => { if (!busy) void plans.set(item, isOpen(item) ? 'skipped' : 'open'); }}
      onShare={item => void act('item_edit', { id: item.id, revision: item.revision ?? 1, share: true })}
      onEdit={item => router.dismissTo({ pathname: '/', params: { stop: item.id, at: String(Date.now()) } })}
      onRemove={item => void act('item_delete', { id: item.id })}
      onTime={async (item, at, stayed) => !!await act('item_edit', { id: item.id, revision: item.revision ?? 1, starts: at, minutes: stayed })}
      onPlan={canPlan ? (item, change) => void planItem(client, trip.id, item, change) : undefined} />

    {!ahead(day, today) ? <Text style={{ color: color.muted, textAlign: 'center', ...type.caption }}>지난 날에는 일정을 추가할 수 없어요. 다녀온 곳은 기록으로 남겨 주세요.</Text>
      : !data.places.length ? <Btn icon="map" label="지도에서 장소 저장" onPress={() => map()} />
      : <View style={{ backgroundColor: color.surface, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md, ...shadow.card }}>
        <Text style={{ color: color.text, fontSize: 17, fontWeight: '800' }}>일정 추가</Text>
        {[{ title: '들르기로 한 곳', places: stops }, { title: '아직 일정에 없는 곳', places: loose }, { title: unplaced.length ? '다른 저장한 곳' : '저장한 곳', places: rest }].map(({ title, places }) => places.length > 0 && <View key={title} style={{ gap: 6 }}>
          <Text style={{ color: color.muted, ...type.label }}>{title} {places.length}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{places.map(p => <Chip key={p.id} label={placeName(data, p.id)}
            icon={categories[p.category].icon} active={p.id === place} onPress={() => select(p.id)} />)}</View>
        </View>)}
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <View style={{ flex: 1 }}><Clock label="방문 시간" value={starts} onChange={time} from={from} optional={plans.on} /></View>
          <View style={{ flex: 1 }}><Input label="머무는 시간 (분)" keyboardType="number-pad" value={minutes} onChangeText={stay} placeholder={plans.on ? '미정' : '60'} /></View>
        </View>
        {!!starts && !halfHours(from).includes(starts) && <Text style={{ color: color.accentInk, ...type.caption }}>이미 지난 시간이에요. 다시 골라 주세요.</Text>}
        <Input label="메모" maxLength={2000} value={memo} onChangeText={note} />
        {planned.some(i => i.saved_id === place) && <Text style={{ color: color.accentInk, ...type.caption }}>이날 이미 있는 곳이에요. 추가하면 한 번 더 들르는 일정이 돼요.</Text>}
        <Btn label="추가" icon="plus" disabled={!valid || busy} onPress={async () => {
          if (await plans.add(place, { day, starts, minutes: +minutes || (plans.on ? null : 60), memo, again: true })) {
            note(''); time(''); select('');
          }
        }} />
      </View>}
  </>;
}
