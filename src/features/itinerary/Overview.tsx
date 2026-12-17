import { useState } from 'react';
import { Animated, PanResponder, View } from 'react-native';
import { router } from 'expo-router';
import { Action, Field } from '@/components/Controls';
import { Board, Card, Copy, Row } from '@/components/Adventure';
import { titleOf } from '@/constants/navigation';
import { useAdventure, type Ready } from '@/features/trips/useAdventure';
import { validDate } from '@/features/trips/model';
import { progress } from '@/features/gamification/rules';
import { placeName } from '@/types/adventure';
import { move } from './order';

export default function Overview() {
  const state = useAdventure();
  return <Board title={titleOf('itinerary')} state={state}>{ready => <Plan state={ready} />}</Board>;
}

function Plan({ state: { data, trip, busy, act } }: { state: Ready }) {
  const [day, setDay] = useState(trip.start_date);
  const [starts, time] = useState('');
  const [minutes, stay] = useState('60');
  const [memo, note] = useState('');
  const [place, select] = useState('');
  const [timeline, toggle] = useState(false);
  const days = [...new Set<string>(data.items.map(i => i.day))];
  const items = data.items.filter(i => i.day === day);
  if (timeline) items.sort((a, b) => a.starts.localeCompare(b.starts));
  const next = items.find(i => !i.done);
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
    <Card>
      <Copy gold>{trip.start_date} — {trip.end_date}</Copy>
      <Row>{days.map(d => <Action key={d} title={d.slice(5)} secondary={d !== day} onPress={() => setDay(d)} />)}</Row>
      <Field label="여행 날짜 · YYYY-MM-DD" value={day} onChangeText={setDay} />
      <Copy title>이날 일정 · {progress(items).percent}%</Copy>
      {next && <Action title={'다음 목적지 · ' + placeName(data, next.saved_id)} onPress={() => map(next.saved_id)} />}
      <Action secondary title={timeline ? '목록 순서로 보기' : '시간표로 보기'} onPress={() => toggle(!timeline)} />
    </Card>
    {!items.length && <Copy>이날 등록한 일정이 없어요.</Copy>}
    {items.map((item, i) => <Card key={item.id}>
      {!timeline && <Handle onMove={delta => reorder(i, delta)} />}
      <Copy gold>{item.starts.slice(0, 5)} · {item.minutes}분 · {item.done ? '완료' : '예정'}</Copy>
      <Copy title>{placeName(data, item.saved_id)}</Copy>
      {!!item.memo && <Copy>{item.memo}</Copy>}
      <Row>
        <Action title={item.done ? '완료 취소' : '완료'} disabled={busy}
          onPress={() => act('item_done', { id: item.id, done: !item.done })} />
        <Action secondary title="지도" onPress={() => map(item.saved_id)} />
        {!timeline && <>
          <Action secondary title="↑" disabled={busy || !i} onPress={() => reorder(i, -1)} />
          <Action secondary title="↓" disabled={busy || i === items.length - 1} onPress={() => reorder(i, 1)} />
        </>}
        <Action secondary title="제거" disabled={busy} onPress={() => act('item_delete', { id: item.id })} />
      </Row>
    </Card>)}
    {!data.places.length ? <Action title="지도에서 장소 저장" onPress={() => map()} /> : <Card>
      <Copy title>일정 추가</Copy>
      <Row>{data.places.map(p => <Action key={p.id} title={placeName(data, p.id)}
        secondary={p.id !== place} onPress={() => select(p.id)} />)}</Row>
      <Field label="방문 시간 · HH:mm" value={starts} onChangeText={time} maxLength={5} />
      <Field label="체류 시간 (분)" keyboardType="number-pad" value={minutes} onChangeText={stay} />
      <Field label="메모" maxLength={2000} value={memo} onChangeText={note} />
      <Action title="추가" disabled={!valid || busy} onPress={async () => {
        if (await act('schedule', { day, starts, minutes: +minutes, memo, saved_id: place })) {
          note(''); time(''); select('');
        }
      }} />
    </Card>}
  </>;
}

function Handle({ onMove }: { onMove: (delta: number) => void }) {
  const [y] = useState(() => new Animated.Value(0));
  const drag = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderMove: (_, g) => y.setValue(g.dy),
    onPanResponderRelease: (_, g) => {
      y.setValue(0);
      if (Math.abs(g.dy) >= 36) onMove(Math.sign(g.dy) * Math.max(1, Math.round(Math.abs(g.dy) / 210)));
    },
    onPanResponderTerminate: () => y.setValue(0),
  });
  return <View><Animated.View {...drag.panHandlers} style={{ padding: 10, transform: [{ translateY: y }] }}>
    <Copy>☰  끌어서 순서 변경</Copy>
  </Animated.View></View>;
}
