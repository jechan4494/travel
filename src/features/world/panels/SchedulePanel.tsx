// The details of a stop, only when they are wanted: "일정에 추가" alone puts it at the end of the day with nothing asked.
// Also where a place that is on that day already is asked about: go to it, or visit twice.
import { useState } from 'react';
import { View } from 'react-native';
import { color, radius, spacing } from '@/theme/tokens';
import { placeName, type Item } from '@/types/adventure';
import { useGame } from '../game';
import { tripToday } from '@/features/trips/model';
import { planItem } from '@/features/itinerary/api';
import { useQueryClient } from '@tanstack/react-query';
import { travels } from '@/features/itinerary/Stops';
import { ahead, halfHours, isTime, tripClock } from '@/features/trips/picks';
import { tripDays } from '../stays';
import { Btn, Chip, Clock, DayChips, Footer, Input, P, Row, Section } from '../ui';
import { StopLine } from './StopPanels';

export function SchedulePanel({ saved, item: id }: { saved: string; item?: string }) {
  const game = useGame(), client = useQueryClient();
  const { ready, journey } = game;
  const item = ready?.data.items.find(i => i.id === id);
  const days = ready ? tripDays(ready.trip.start_date, ready.trip.end_date) : [];
  const today = ready ? tripToday(ready.trip) : '';
  const [day, setDay] = useState(item?.day ?? journey.addDay ?? days.find(d => ahead(d, today)) ?? '');
  const [starts, setStarts] = useState(item?.starts?.slice(0, 5) ?? '');
  const [minutes, setMinutes] = useState(item?.minutes ? String(item.minutes) : '');
  const [memo, setMemo] = useState(item?.memo ?? '');
  const [travel, setTravel] = useState<Item['travel']>(item?.travel ?? null);
  const [at, setAt] = useState('last');
  const [alone, setAlone] = useState(false);
  const [saving, setSaving] = useState(false);
  if (!ready || !game.savedPlace(saved) || (id && !item)) return <P soft>일정을 찾을 수 없어요.</P>;
  const { data, act, busy } = ready, { on } = journey, mate = data.members.length > 1;
  const there = data.items.filter(i => i.day === day && i.id !== id), same = id ? [] : there.filter(i => i.saved_id === saved);
  const from = day === today ? tripClock(ready.trip.timezone) : undefined;
  // A time picked for another day may be over today. One that was there before stays as it is.
  const kept = !!item && starts === (item.starts?.slice(0, 5) ?? '') && day === item.day;
  const timeOk = kept || (starts ? isTime(starts) && halfHours(from).includes(starts) : on && !item?.fixed), lengthOk = !minutes || Number.isInteger(+minutes) && +minutes > 0 && +minutes <= 1440;
  const open = there.filter(i => journey.numbers.has(i.id));
  const save = async () => {
    setSaving(true);
    try {
      if (!item) {
        await journey.add(saved, { day, again: same.length > 0, starts: starts || null, minutes: +minutes || (on ? null : 60), memo: memo.trim(), ...(on && { ...(travel && { travel }),
          ...(at === 'next' ? { at: 'next' as const } : at !== 'last' && there.some(i => i.id === at) ? { after: at } : {}), ...(alone && { private: true }) }) });
        return;
      }
      // Moving to another day is its own request and raises the stop's revision by one.
      let revision = item.revision ?? 1;
      if (day !== item.day) { if (!await planItem(client, ready.trip.id, item, { day })) return; revision++; }
      const changed = starts !== (item.starts?.slice(0, 5) ?? '') || (+minutes || null) !== item.minutes || memo.trim() !== item.memo || travel !== (item.travel ?? null);
      if (changed && !await act('item_edit', { id: item.id, revision, starts: starts || null, minutes: +minutes || null, memo: memo.trim(), ...(on && { travel: travel ?? null }) })) return;
      game.toast('일정을 고쳤어요');
      game.open({ type: 'home' }, 'peek');
    } finally { setSaving(false); }
  };
  return <>
    <View style={{ backgroundColor: color.surface, borderRadius: radius.lg, padding: spacing.md }}><P bold>{placeName(data, saved)}</P></View>
    {same.length > 0 && <Section title="이미 일정에 있는 곳이에요">
      <View>{same.map(i => <StopLine key={i.id} item={i} onPress={() => game.open({ type: 'stop', id: i.id }, 'half')} />)}</View>
      <P soft>위를 누르면 그 일정으로 가요. 한 번 더 들르려면 아래에서 따로 추가하세요. 각각 따로 완료할 수 있어요.</P>
    </Section>}
    <Section title="며칠째에 갈까요?">
      <DayChips days={days} today={today} value={day} onPick={d => { setDay(d); setAt('last'); }} />
      {!day && <P soft>여행이 끝나서 고를 수 있는 날이 없어요.</P>}
    </Section>
    <View style={{ flexDirection: 'row', gap: spacing.sm }}>
      <View style={{ flex: 1 }}><Clock label="시간" value={starts} onChange={setStarts} from={from} optional={on && !item?.fixed} /></View>
      <View style={{ flex: 1 }}><Input label="머무는 시간 (분)" keyboardType="number-pad" maxLength={4} value={minutes} onChangeText={setMinutes} placeholder="미정" /></View>
    </View>
    {!timeOk && !!starts && <P soft>이미 지난 시간이에요. 다시 골라 주세요.</P>}
    {!kept && !!starts && there.some(i => i.starts?.slice(0, 5) === starts) && <P soft>이 시간에 다른 일정이 있어요.</P>}
    {!item && on && open.length > 0 && <Section title="몇 번째로 갈까요?"><Row>
      <Chip label="마지막 일정으로" active={at === 'last'} onPress={() => setAt('last')} />
      <Chip label="다음 목적지로" active={at === 'next'} onPress={() => setAt('next')} />
      {open.slice(0, -1).map(i => <Chip key={i.id} label={`${journey.numbers.get(i.id)}번 ${placeName(data, i.saved_id)} 다음`} active={at === i.id} onPress={() => setAt(i.id)} />)}
    </Row></Section>}
    {on && <Section title="이동 수단 (선택)"><Row>{(Object.keys(travels) as (keyof typeof travels)[]).map(t => <Chip key={t} label={travels[t]} active={travel === t} onPress={() => setTravel(travel === t ? null : t)} />)}</Row></Section>}
    <Input label="메모 (선택)" value={memo} maxLength={300} onChangeText={setMemo} placeholder="예: 오픈 시간 맞춰 가기" />
    {!item && on && mate && <Section title="누구의 일정인가요?"><Row>
      <Chip label="함께 가는 일정" active={!alone} onPress={() => setAlone(false)} /><Chip label="나만 보는 일정" active={alone} onPress={() => setAlone(true)} /></Row>
      {alone && <P soft>일정은 나에게만 보여요. 저장한 장소 자체는 여행 지도에 함께 보여요.</P>}</Section>}
    <Footer>
      <Btn grow icon={item ? 'check' : 'itinerary'} label={item ? '저장' : same.length ? '한 번 더 방문으로 추가' : '일정에 추가하기'} disabled={busy || saving || !timeOk || !lengthOk || !day} onPress={() => void save()} />
      <Btn tone="plain" label="취소" onPress={game.back} />
    </Footer>
  </>;
}
