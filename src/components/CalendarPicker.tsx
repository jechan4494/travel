import { useState } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import { useColors } from '@/stores/appearance';

function parseDate(value: string) {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year!, month! - 1, day!);
}

function asDate(value: Date) {
  return [value.getFullYear(), String(value.getMonth() + 1).padStart(2, '0'),
    String(value.getDate()).padStart(2, '0')].join('-');
}

/** First tap: the day we leave. Second tap: the day we come back. One calendar for the whole trip. */
export function CalendarPicker({ start, end, minimum, onSelect, onClose }: {
  start?: string; end?: string; minimum: string; onSelect: (start: string, end: string) => void; onClose: () => void;
}) {
  const c = useColors();
  const minimumDate = parseDate(minimum);
  const [first, setFirst] = useState('');
  const [month, setMonth] = useState(() => {
    const initial = start && start >= minimum ? parseDate(start) : minimumDate;
    return new Date(initial.getFullYear(), initial.getMonth(), 1);
  });
  const press = (date: string) => {
    if (!first || date < first) setFirst(date);
    else { onSelect(first, date); onClose(); }
  };
  const from = first || start || '', to = first ? first : end || '';
  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const count = new Date(year, monthIndex + 1, 0).getDate();
  const offset = new Date(year, monthIndex, 1).getDay();
  const cells: (number | null)[] = [...Array(offset).fill(null),
    ...Array.from({ length: count }, (_, i) => i + 1)];
  const previous = new Date(year, monthIndex - 1, 1);
  const canGoBack = previous.getFullYear() > minimumDate.getFullYear() ||
    (previous.getFullYear() === minimumDate.getFullYear() && previous.getMonth() >= minimumDate.getMonth());

  return <Modal visible transparent animationType="fade" onRequestClose={onClose}>
    <View style={{ flex: 1, justifyContent: 'center', padding: 20, backgroundColor: '#0008' }}>
      <View style={{ width: '100%', maxWidth: 380, alignSelf: 'center', padding: 18,
        gap: 14, borderRadius: 22, backgroundColor: c.bg }}>
        <Text accessibilityLiveRegion="polite" style={{ color: c.ink, fontSize: 17, fontWeight: '800', textAlign: 'center' }}>
          {first ? '돌아오는 날을 눌러 주세요' : '떠나는 날을 눌러 주세요'}</Text>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Pressable accessibilityLabel="이전 달" disabled={!canGoBack}
            onPress={() => setMonth(previous)} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: canGoBack ? 1 : 0.3 }}>
            <Text style={{ color: c.ink, fontSize: 20 }}>‹</Text>
          </Pressable>
          <Text style={{ color: c.ink, fontSize: 18, fontWeight: '800' }}>{year}년 {monthIndex + 1}월</Text>
          <Pressable testID="다음 달" accessibilityLabel="다음 달" onPress={() => setMonth(new Date(year, monthIndex + 1, 1))}
            style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: c.ink, fontSize: 20 }}>›</Text></Pressable>
        </View>
        <View style={{ flexDirection: 'row' }}>
          {['일', '월', '화', '수', '목', '금', '토'].map((day, index) =>
            <Text key={day} style={{ width: '14.285%', textAlign: 'center', color: index === 0 ? c.accent : c.muted }}>
              {day}
            </Text>)}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {cells.map((day, index) => {
            if (!day) return <View key={`empty-${index}`} style={{ width: '14.285%', height: 44 }} />;
            const date = asDate(new Date(year, monthIndex, day));
            const disabled = date < minimum;
            const selected = date === from || date === to;
            const between = date > from && date < to;
            return <Pressable key={date} accessibilityRole="button" accessibilityState={{ disabled, selected }}
              disabled={disabled} onPress={() => press(date)}
              style={{ width: '14.285%', height: 44, alignItems: 'center', justifyContent: 'center',
                borderRadius: between ? 0 : 22, backgroundColor: selected ? c.action : between ? c.tint : 'transparent',
                opacity: disabled ? 0.3 : 1 }}>
              <Text style={{ color: selected ? c.onAction : disabled ? c.muted : c.ink }}>{day}</Text>
            </Pressable>;
          })}
        </View>
        {!!first && <Pressable accessibilityRole="button" onPress={() => press(first)} style={{ minHeight: 44, justifyContent: 'center', borderRadius: 14, backgroundColor: c.tint }}>
          <Text style={{ textAlign: 'center', color: c.ink, fontWeight: '700' }}>당일치기로 정하기</Text></Pressable>}
        <Pressable accessibilityRole="button" onPress={onClose} style={{ padding: 12 }}>
          <Text style={{ textAlign: 'center', color: c.accent, fontWeight: '700' }}>취소</Text>
        </Pressable>
      </View>
    </View>
  </Modal>;
}
