import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import Sortable from 'react-native-sortables';
import { Icon } from '@/components/Icon';
import { useScroller } from '@/components/Screen';
import { Text } from '@/components/Text';
import { metres } from '@/features/world/motion';
import { categories } from '@/features/world/places';
import { distanceLabel, isOpen, phaseOf } from '@/features/world/quests';
import { Btn, Chip, Clock, Input, Row } from '@/features/world/ui';
import { color, radius, shadow, spacing, touch, type } from '@/theme/tokens';
import { member, placeName, type Item, type Snapshot } from '@/types/adventure';
import { early, lateBy, remaining, stateOf } from './order';

type Props = {
  items: Item[]; data: Snapshot; days: string[]; /** Where the trip is. */ today: string; /** Today's hours that are over. */ from?: string; day: string; timeline: boolean; busy: boolean;
  onOrder: (ids: string[]) => void; onMap: (saved: string) => void; onDone: (item: Item) => void; onRemove: (item: Item) => void;
  onTime: (item: Item, starts: string | null, minutes: number | null) => Promise<boolean>;
  /** Each person clears and skips on their own (202701090001): also skipping, and stops with no time. */
  mine: boolean; /** Not sent yet. */ waiting: Set<string>; clock: string;
  onSkip: (item: Item) => void; onShare: (item: Item) => void; onEdit: (item: Item) => void;
  /** Only once the database can keep them (202612290001). */
  onPlan?: (item: Item, change: { fixed?: boolean; day?: string }) => void;
};

/** A day's stops, numbered as on the map. Dragged by the grip, or moved with the arrows. */
export function Stops(props: Props) {
  const { items, timeline, busy, onOrder } = props;
  const scroller = useScroller();
  const [open, setOpen] = useState<string | null>(null);
  const late = early(items), numbers = remaining(props.data.items);
  const step = (index: number, by: number) => {
    const ids = items.map(i => i.id), other = ids[index + by];
    if (!other || busy) return;
    ids[index + by] = ids[index]!; ids[index] = other;
    onOrder(ids);
  };
  const row = (item: Item, index: number) => <Stop key={`${item.starts}${item.minutes}`} {...props} order={numbers.get(item.id)} item={item} index={index} warn={!timeline && late.has(item.id)}
    open={open === item.id} onOpen={() => setOpen(open === item.id ? null : item.id)} onStep={by => step(index, by)} />;
  const keyOf = useCallback((item: Item) => item.id, []);
  if (timeline || items.length < 2) return <View style={{ gap: spacing.sm }}>{items.map((item, i) => <View key={item.id}>{row(item, i)}</View>)}</View>;
  return <Sortable.Grid columns={1} rowGap={spacing.sm} data={items} keyExtractor={keyOf} renderItem={({ item, index }) => row(item, index)}
    customHandle sortEnabled={!busy} hapticsEnabled scrollableRef={scroller ?? undefined} activeItemScale={1.02} inactiveItemOpacity={0.75}
    onDragEnd={({ fromIndex, toIndex, indexToKey }) => { if (fromIndex !== toIndex) onOrder(indexToKey); }} />;
}

function Stop({ item, index, items, data, days, today, from, day, timeline, busy, warn, open, order, mine, waiting, clock, onOpen, onStep, onMap, onDone, onSkip, onShare, onEdit, onRemove, onTime, onPlan }: Props & {
  item: Item; /** How many I have still ahead, up to this one. */ order?: number; index: number; warn: boolean; open: boolean; onOpen: () => void; onStep: (by: number) => void }) {
  const saved = data.places.find(p => p.id === item.saved_id), before = index ? data.places.find(p => p.id === items[index - 1]?.saved_id) : undefined;
  const gap = saved?.lat != null && saved.lng != null && before?.lat != null && before.lng != null
    ? metres([before.lng, before.lat], [saved.lng, saved.lat]) : null;
  const cat = categories[saved?.category ?? 'other'], name = placeName(data, item.saved_id);
  const quests = data.quests.filter(q => q.saved_id === item.saved_id), left = quests.filter(q => isOpen(phaseOf(q, data.visits)));
  const [starts, setStarts] = useState(item.starts?.slice(0, 5) ?? ''), [minutes, setMinutes] = useState(item.minutes ? String(item.minutes) : '');
  const valid = (starts ? /^([01]\d|2[0-3]):[0-5]\d$/.test(starts) : mine && !item.fixed) && (minutes ? Number.isInteger(+minutes) && +minutes > 0 && +minutes <= 1440 : mine);
  const changed = starts !== (item.starts?.slice(0, 5) ?? '') || (+minutes || null) !== item.minutes;
  const state = stateOf(item), gone = state !== 'open', late = lateBy(item, today, clock), time = item.starts?.slice(0, 5) ?? '시간 미정';
  const mates = (item.done_by ?? []).map(id => member(data, id));
  const movable = !timeline && items.length > 1;
  return <View style={{ backgroundColor: color.surface, borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm, ...shadow.card }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
      <StopNumber state={state} order={order} waiting={waiting.has(item.id)} />
      <Pressable accessibilityRole="button" accessibilityLabel={`${name}, ${time}`} accessibilityState={{ expanded: open }}
        accessibilityHint="시간과 순서를 바꿔요" onPress={onOpen} style={{ flex: 1, minWidth: 0, minHeight: touch, justifyContent: 'center', gap: 2 }}>
        <Text numberOfLines={1} style={{ color: gone ? color.muted : color.text, fontSize: 16, fontWeight: '700',
          textDecorationLine: item.done ? 'line-through' : 'none' }}>{name}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
          <Icon name={cat.icon} size={13} color={cat.color} active />
          <Text style={{ color: warn ? color.accentInk : color.muted, ...type.caption, fontWeight: '700' }}>{time}{item.minutes ? ` · ${item.minutes}분` : ''}</Text>
          {state === 'skipped' && <Text style={{ color: color.muted, ...type.caption, fontWeight: '700' }}>건너뜀</Text>}
          {late > 0 && <Text style={{ color: '#A8432A', ...type.caption, fontWeight: '700' }}>예정 시간이 지났어요</Text>}
          {!!item.owner_id && <Text style={{ color: color.primaryInk, ...type.caption, fontWeight: '700' }}>나만 보는 일정</Text>}
          {!!item.travel && <Text style={{ color: color.muted, ...type.caption }}>{travels[item.travel]}</Text>}
          {item.fixed && <Text style={{ color: color.primaryInk, ...type.caption, fontWeight: '700' }}>예약</Text>}
          {gap != null && <Text style={{ color: color.muted, ...type.caption }}>앞에서 직선 {distanceLabel(gap)}</Text>}
        </View>
      </Pressable>
      {movable && (item.fixed ? <Sortable.Handle mode="fixed-order"><View accessibilityLabel="예약한 일정은 자리를 지켜요" style={grip}>
        <Icon name="hold" size={18} color={color.faint} /></View></Sortable.Handle>
        : <Sortable.Handle><View testID={'grip-' + (index + 1)} accessibilityLabel={`${name} 끌어서 순서 변경`} style={{ ...grip, backgroundColor: color.sunken }}>
          <Icon name="list" size={18} color={color.muted} /></View></Sortable.Handle>)}
    </View>
    {warn && <Text style={{ color: color.accentInk, ...type.caption }}>앞 일정보다 이른 시간이에요. 시간을 고치거나 순서를 바꿔 주세요.</Text>}
    {mates.length > 0 && <Text style={{ color: color.primaryInk, ...type.caption, fontWeight: '700' }}>{mates.join(', ')}님은 다녀왔어요</Text>}
    {!!item.memo && <Text style={{ color: color.muted, ...type.body }}>{item.memo}</Text>}
    {quests.length > 0 && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <Icon name={left.length ? 'flag' : 'check'} size={13} color={color.primaryInk} active />
      <Text numberOfLines={2} style={{ flex: 1, color: color.primaryInk, ...type.caption, fontWeight: '700' }}>
        {left.length ? `퀘스트 ${left.map(q => q.name).join(', ')}` : '이곳 퀘스트를 모두 끝냈어요'}</Text>
    </View>}
    {open && <View style={{ gap: spacing.md, borderTopWidth: 1, borderTopColor: color.line, paddingTop: spacing.md }}>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <View style={{ flex: 1 }}><Clock label="방문 시간" value={starts} onChange={setStarts} from={from} optional={mine && !item.fixed} /></View>
        <View style={{ flex: 1 }}><Input label="머무는 시간 (분)" keyboardType="number-pad" value={minutes} onChangeText={setMinutes} maxLength={4} placeholder={mine ? '미정' : undefined} /></View>
      </View>
      {changed && <Btn small label="시간 저장" icon="check" disabled={busy || !valid} onPress={() => void onTime(item, starts || null, +minutes || null).then(ok => { if (ok) onOpen(); })} />}
      {onPlan && !gone && days.length > 1 && <Row>{days.map((d, i) => d === day || d < today ? null
        : <Chip key={d} label={`DAY ${i + 1}로 옮기기`} onPress={() => { if (!busy) onPlan(item, { day: d }); }} />)}</Row>}
      <Row>
        <Chip icon="check" label={item.done ? '완료 취소' : '완료'} active={item.done} onPress={() => onDone(item)} />
        {mine && !item.done && <Chip icon={gone ? 'undo' : 'skip'} label={gone ? '다시 일정에 넣기' : '건너뛰기'} onPress={() => onSkip(item)} />}
        <Chip icon="map" label="지도" onPress={() => onMap(item.saved_id)} />
        {onPlan && !!item.starts && <Chip icon="hold" label={item.fixed ? '예약 해제' : '예약한 시간'} active={!!item.fixed} onPress={() => { if (!busy) onPlan(item, { fixed: !item.fixed }); }} />}
        {movable && !item.fixed && index > 0 && <Chip icon="up" label="위로" onPress={() => onStep(-1)} />}
        {movable && !item.fixed && index < items.length - 1 && <Chip icon="down" label="아래로" onPress={() => onStep(1)} />}
        {mine && !!item.owner_id && <Chip icon="share" label="메이트와 공유" onPress={() => onShare(item)} />}
        {mine && <Chip icon="edit" label="자세히 고치기" onPress={() => onEdit(item)} />}
        <Chip icon="trash" label="제거" onPress={() => { if (!busy) onRemove(item); }} />
      </Row>
    </View>}
  </View>;
}
export const travels = { walk: '걸어서', transit: '대중교통', car: '차로' } as const;
/** The same badge as on the map: how many are left up to this one, a green check, or a grey skip. */
export function StopNumber({ state, order, waiting, size = 30 }: { state: 'open' | 'done' | 'skipped'; order?: number; waiting?: boolean; size?: number }) {
  return <View accessible accessibilityLabel={(state === 'done' ? '방문 완료' : state === 'skipped' ? '건너뜀' : `남은 순서 ${order}번`) + (waiting ? ', 저장 기다리는 중' : '')} style={{ width: size, height: size, borderRadius: size / 2,
    alignItems: 'center', justifyContent: 'center', backgroundColor: stopColor[state] }}>
    {state === 'open' ? <Text style={{ color: '#FFFFFF', fontSize: size * 0.47, fontWeight: '800' }}>{order}</Text> : <Icon name={state === 'done' ? 'check' : 'skip'} size={size * 0.55} color="#FFFFFF" active />}
    {waiting && <View style={{ position: 'absolute', right: -5, bottom: -5, width: 17, height: 17, borderRadius: 9, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}>
      <Icon name="sync" size={12} color={color.text} active /></View>}
  </View>;
}
export const stopColor = { open: '#D33F3A', done: '#2F8F5B', skipped: '#7C8782' } as const;
const grip = { width: touch, height: touch, borderRadius: radius.sm + 2, alignItems: 'center', justifyContent: 'center' } as const;
