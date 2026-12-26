// "일정에 추가": the place is already known, so only a day and a time are asked. It lands in the shared 일정표.
import { useState } from 'react';
import { View } from 'react-native';
import { color, radius, spacing } from '@/theme/tokens';
import { placeName } from '@/types/adventure';
import { useGame } from '../game';
import { tripDays } from '../stays';
import { Btn, Chip, Input, P, Row, Section } from '../ui';

const times = ['09:00', '11:00', '13:00', '15:00', '18:00', '20:00'];
export function SchedulePanel({ saved }: { saved: string }) {
  const game = useGame();
  const ready = game.ready;
  const days = ready ? tripDays(ready.trip.start_date, ready.trip.end_date) : [];
  const [day, setDay] = useState(days[0] ?? '');
  const [starts, setStarts] = useState('');
  const [memo, setMemo] = useState('');
  if (!ready || !game.savedPlace(saved)) return <P soft>장소를 찾을 수 없어요.</P>;
  const { data, act, busy } = ready;
  const taken = data.items.filter(i => i.day === day).map(i => i.starts.slice(0, 5));
  const valid = /^([01]\d|2[0-3]):[0-5]\d$/.test(starts);
  const add = async () => {
    if (!await act('schedule', { day, starts, minutes: 60, memo: memo.trim(), saved_id: saved })) return;
    game.toast(`Day ${days.indexOf(day) + 1} ${starts} 일정에 추가했어요`);
    game.open({ type: 'place', saved });
  };
  return <>
    <View style={{ backgroundColor: color.surface, borderRadius: radius.lg, padding: spacing.md }}><P bold>{placeName(data, saved)}</P></View>
    <Section title="며칠째에 갈까요?">
      <Row>{days.map((d, i) => <Chip key={d} label={`Day ${i + 1} · ${d.slice(5).replace('-', '/')}`} active={day === d} onPress={() => setDay(d)} />)}</Row>
    </Section>
    <Section title="몇 시쯤?">
      <Row>{times.map(t => <Chip key={t} label={t + (taken.includes(t) ? ' · 일정 있음' : '')} active={starts === t} onPress={() => setStarts(t)} />)}</Row>
      <Input label="직접 입력 (예: 12:30)" value={starts} maxLength={5} onChangeText={setStarts} placeholder="12:30" />
    </Section>
    <Input label="메모 (선택)" value={memo} maxLength={300} onChangeText={setMemo} placeholder="예: 오픈 시간 맞춰 가기" />
    <Row>
      <Btn grow icon="itinerary" label="일정에 추가하기" disabled={busy || !valid || !day} onPress={() => void add()} />
      <Btn tone="plain" label="취소" onPress={game.back} />
    </Row>
  </>;
}
