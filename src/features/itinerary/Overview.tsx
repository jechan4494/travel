import { useState } from 'react';
import { Animated as RNAnimated, PanResponder, ScrollView, View } from 'react-native';
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated';
import { router } from 'expo-router';
import { Text } from '@/components/Text';
import { Icon } from '@/components/Icon';
import { Board } from '@/components/Adventure';
import { Paper } from '@/components/Paper';
import { titleOf } from '@/constants/navigation';
import { useAdventure, type Ready } from '@/features/trips/useAdventure';
import { tripToday, validDate } from '@/features/trips/model';
import { progress } from '@/features/gamification/rules';
import { metres } from '@/features/world/motion';
import { categories } from '@/features/world/places';
import { distanceLabel } from '@/features/world/quests';
import { Btn, Chip, Empty, Input, Meter, Press, Segments } from '@/features/world/ui';
import { color, radius, shadow, spacing, type } from '@/theme/tokens';
import { placeName } from '@/types/adventure';
import { move } from './order';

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

function Plan({ state: { data, trip, busy, act } }: { state: Ready }) {
  const days = tripDays(trip.start_date, trip.end_date);
  const today = tripToday(trip);
  const [day, setDay] = useState(days.includes(today) ? today : trip.start_date);
  const [starts, time] = useState('');
  const [minutes, stay] = useState('60');
  const [memo, note] = useState('');
  const [place, select] = useState('');
  const [timeline, toggle] = useState(false);
  const items = data.items.filter(i => i.day === day);
  if (timeline) items.sort((a, b) => a.starts.localeCompare(b.starts));
  const next = items.find(i => !i.done);
  const share = progress(items);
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
  function reorder(index: number, delta: number) {
    const before = items.map(i => i.id);
    const ids = move(before, index, index + delta);
    if (!timeline && !busy && ids[index] !== before[index]) void act('reorder', { day, before, ids });
  }
  const valid = validDate(day) && day >= trip.start_date && day <= trip.end_date &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(starts) && !!place && Number.isInteger(+minutes) && +minutes > 0 && +minutes <= 1440;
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
        <Text style={{ color: color.primaryInk, ...type.label }}>{share.percent}%</Text>
      </View>
      <Meter value={share.percent / 100} color={color.primary} height={7} />
      {spend.size > 0 && <Text style={{ color: color.muted, ...type.caption }}>
        예상 경비 {[...spend].map(([c, v]) => `${v.toLocaleString('ko-KR')}${c === 'JPY' ? '엔' : '원'}`).join(' · ')}</Text>}
      {next && <Btn icon="navigate" label={'다음 목적지 · ' + placeName(data, next.saved_id)} onPress={() => map(next.saved_id)} />}
      <Segments value={timeline ? 'time' : 'order'} onChange={v => toggle(v === 'time')}
        options={[{ id: 'order', label: '우리 순서' }, { id: 'time', label: '시간순' }]} />
    </View>

    {!items.length && <Empty icon="itinerary" title="이날 등록한 일정이 없어요" hint="아래에서 저장한 장소를 골라 시간을 정해요." />}
    <View>
      {items.map((item, i) => {
        const saved = data.places.find(p => p.id === item.saved_id);
        const prev = i ? data.places.find(p => p.id === items[i - 1]!.saved_id) : undefined;
        const gap = saved?.lat != null && saved.lng != null && prev?.lat != null && prev.lng != null
          ? metres([prev.lng, prev.lat], [saved.lng, saved.lat]) : null;
        const cat = categories[saved?.category ?? 'other'];
        return <Animated.View key={item.id} entering={FadeInDown.delay(i * 40).duration(220)} layout={LinearTransition.springify().damping(20)}>
          {gap != null && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 82, paddingVertical: 2 }}>
            <Icon name="route" size={13} color={color.faint} />
            <Text style={{ color: color.muted, ...type.caption }}>직선 {distanceLabel(gap)}</Text>
          </View>}
          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <View style={{ width: 48, alignItems: 'flex-end', paddingTop: 16 }}>
              <Text style={{ color: item.done ? color.muted : color.text, fontSize: 15, fontWeight: '800' }}>{item.starts.slice(0, 5)}</Text>
              <Text style={{ color: color.muted, ...type.caption }}>{item.minutes}분</Text>
            </View>
            <View style={{ alignItems: 'center', width: 14 }}>
              <View style={{ width: 2, height: 18, backgroundColor: i ? color.lineStrong : 'transparent' }} />
              <View style={{ width: 14, height: 14, borderRadius: 7, borderWidth: 3,
                borderColor: item.done ? color.primary : cat.color, backgroundColor: item.done ? color.primary : color.surface }} />
              <View style={{ flex: 1, width: 2, backgroundColor: i < items.length - 1 ? color.lineStrong : 'transparent' }} />
            </View>
            <View style={{ flex: 1, backgroundColor: color.surface, borderRadius: radius.lg, padding: spacing.md, gap: 8, marginVertical: 4,
              opacity: item.done ? 0.75 : 1, ...shadow.card }}>
              {!timeline && <Handle onMove={delta => reorder(i, delta)} />}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: timeline ? 0 : 34 }}>
                <Icon name={cat.icon} size={15} color={cat.color} active />
                <Text numberOfLines={1} style={{ flex: 1, color: color.text, fontSize: 16, fontWeight: '700',
                  textDecorationLine: item.done ? 'line-through' : 'none' }}>{placeName(data, item.saved_id)}</Text>
              </View>
              {!!item.memo && <Text style={{ color: color.muted, ...type.body }}>{item.memo}</Text>}
              <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                <Chip icon="check" label={item.done ? '완료 취소' : '완료'} active={item.done}
                  onPress={() => { if (!busy) void act('item_done', { id: item.id, done: !item.done }); }} />
                <Chip icon="map" label="지도" onPress={() => map(item.saved_id)} />
                {!timeline && items.length > 1 && <>
                  <Chip icon="up" label="위로" onPress={() => { if (i) reorder(i, -1); }} />
                  <Chip icon="down" label="아래로" onPress={() => { if (i < items.length - 1) reorder(i, 1); }} />
                </>}
                <Chip icon="trash" label="제거" onPress={() => { if (!busy) void act('item_delete', { id: item.id }); }} />
              </View>
            </View>
          </View>
        </Animated.View>;
      })}
    </View>

    {!data.places.length ? <Btn icon="map" label="지도에서 장소 저장" onPress={() => map()} />
      : <View style={{ backgroundColor: color.surface, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md, ...shadow.card }}>
        <Text style={{ color: color.text, fontSize: 17, fontWeight: '800' }}>일정 추가</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{data.places.map(p => <Chip key={p.id} label={placeName(data, p.id)}
          icon={categories[p.category].icon} active={p.id === place} onPress={() => select(p.id)} />)}</View>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <View style={{ flex: 1 }}><Input label="방문 시간 · HH:mm" value={starts} onChangeText={time} maxLength={5} placeholder="10:30" /></View>
          <View style={{ flex: 1 }}><Input label="머무는 시간 (분)" keyboardType="number-pad" value={minutes} onChangeText={stay} /></View>
        </View>
        <Input label="메모" maxLength={2000} value={memo} onChangeText={note} />
        <Btn label="추가" icon="plus" disabled={!valid || busy} onPress={async () => {
          if (await act('schedule', { day, starts, minutes: +minutes, memo, saved_id: place })) {
            note(''); time(''); select('');
          }
        }} />
      </View>}
  </>;
}

/** Drag the grip up or down to move a stop; the arrows do the same for those who prefer tapping. */
function Handle({ onMove }: { onMove: (delta: number) => void }) {
  const [y] = useState(() => new RNAnimated.Value(0));
  const drag = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderMove: (_, g) => y.setValue(g.dy),
    onPanResponderRelease: (_, g) => {
      y.setValue(0);
      if (Math.abs(g.dy) >= 36) onMove(Math.sign(g.dy) * Math.max(1, Math.round(Math.abs(g.dy) / 150)));
    },
    onPanResponderTerminate: () => y.setValue(0),
  });
  return <RNAnimated.View {...drag.panHandlers} accessibilityLabel="끌어서 순서 변경"
    style={{ position: 'absolute', right: 6, top: 6, zIndex: 2, width: 34, height: 34, borderRadius: 10, alignItems: 'center',
      justifyContent: 'center', backgroundColor: color.sunken, transform: [{ translateY: y }] }}>
    <Icon name="list" size={16} color={color.muted} />
  </RNAnimated.View>;
}
