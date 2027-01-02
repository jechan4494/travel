// "일정에 추가": the place is already known, so only a day and a time are asked. It lands in the shared 일정표.
import { useState } from 'react';
import { View } from 'react-native';
import { color, radius, spacing } from '@/theme/tokens';
import { placeName } from '@/types/adventure';
import { useGame } from '../game';
import { tripToday } from '@/features/trips/model';
import { ahead, halfHours, isTime, tripClock } from '@/features/trips/picks';
import { tripDays } from '../stays';
import { Btn, Clock, DayChips, Footer, Input, P, Section } from '../ui';

export function SchedulePanel({ saved }: { saved: string }) {
  const game = useGame();
  const ready = game.ready;
  const days = ready ? tripDays(ready.trip.start_date, ready.trip.end_date) : [];
  const today = ready ? tripToday(ready.trip) : '';
  const [day, setDay] = useState(days.find(d => ahead(d, today)) ?? '');
  const [starts, setStarts] = useState('');
  const [memo, setMemo] = useState('');
  if (!ready || !game.savedPlace(saved)) return <P soft>장소를 찾을 수 없어요.</P>;
  const { data, act, busy } = ready;
  const taken = data.items.filter(i => i.day === day).map(i => i.starts.slice(0, 5));
  const from = day === today ? tripClock(ready.trip.timezone) : undefined;
  // A time picked for another day may be over today.
  const valid = isTime(starts) && halfHours(from).includes(starts);
  const add = async () => {
    if (!await act('schedule', { day, starts, minutes: 60, memo: memo.trim(), saved_id: saved })) return;
    game.toast(`Day ${days.indexOf(day) + 1} ${starts} 일정에 추가했어요`);
    game.open({ type: 'place', saved });
  };
  return <>
    <View style={{ backgroundColor: color.surface, borderRadius: radius.lg, padding: spacing.md }}><P bold>{placeName(data, saved)}</P></View>
    <Section title="며칠째에 갈까요?">
      <DayChips days={days} today={today} value={day} onPick={setDay} />
      {!day && <P soft>여행이 끝나서 고를 수 있는 날이 없어요.</P>}
    </Section>
    <Section title="몇 시쯤?">
      <Clock label="시간" value={starts} onChange={setStarts} from={from} />
      {!!starts && !valid && <P soft>이미 지난 시간이에요. 다시 골라 주세요.</P>}
      {taken.includes(starts) && <P soft>이 시간에 다른 일정이 있어요.</P>}
    </Section>
    <Input label="메모 (선택)" value={memo} maxLength={300} onChangeText={setMemo} placeholder="예: 오픈 시간 맞춰 가기" />
    <Footer>
      <Btn grow icon="itinerary" label="일정에 추가하기" disabled={busy || !valid || !day} onPress={() => void add()} />
      <Btn tone="plain" label="취소" onPress={game.back} />
    </Footer>
  </>;
}
