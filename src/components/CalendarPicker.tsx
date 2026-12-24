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

export function CalendarPicker({ visible, value, minimum, onSelect, onClose }: {
  visible: boolean;
  value?: string;
  minimum: string;
  onSelect: (date: string) => void;
  onClose: () => void;
}) {
  const c = useColors();
  const minimumDate = parseDate(minimum);
  const [month, setMonth] = useState(() => {
    const initial = value && value >= minimum ? parseDate(value) : minimumDate;
    return new Date(initial.getFullYear(), initial.getMonth(), 1);
  });
  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const count = new Date(year, monthIndex + 1, 0).getDate();
  const offset = new Date(year, monthIndex, 1).getDay();
  const cells: (number | null)[] = [...Array(offset).fill(null),
    ...Array.from({ length: count }, (_, i) => i + 1)];
  const previous = new Date(year, monthIndex - 1, 1);
  const canGoBack = previous.getFullYear() > minimumDate.getFullYear() ||
    (previous.getFullYear() === minimumDate.getFullYear() && previous.getMonth() >= minimumDate.getMonth());

  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
    <View style={{ flex: 1, justifyContent: 'center', padding: 20, backgroundColor: '#0008' }}>
      <View style={{ width: '100%', maxWidth: 380, alignSelf: 'center', padding: 18,
        gap: 14, borderRadius: 22, backgroundColor: c.bg }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Pressable accessibilityLabel="이전 달" disabled={!canGoBack}
            onPress={() => setMonth(previous)} style={{ padding: 10, opacity: canGoBack ? 1 : 0.3 }}>
            <Text style={{ color: c.ink, fontSize: 20 }}>‹</Text>
          </Pressable>
          <Text style={{ color: c.ink, fontSize: 18, fontWeight: '800' }}>{year}년 {monthIndex + 1}월</Text>
          <Pressable accessibilityLabel="다음 달" onPress={() => setMonth(new Date(year, monthIndex + 1, 1))}
            style={{ padding: 10 }}><Text style={{ color: c.ink, fontSize: 20 }}>›</Text></Pressable>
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
            const selected = date === value;
            return <Pressable key={date} accessibilityRole="button" accessibilityState={{ disabled, selected }}
              disabled={disabled} onPress={() => { onSelect(date); onClose(); }}
              style={{ width: '14.285%', height: 44, alignItems: 'center', justifyContent: 'center',
                borderRadius: 22, backgroundColor: selected ? c.action : 'transparent',
                opacity: disabled ? 0.3 : 1 }}>
              <Text style={{ color: selected ? c.onAction : disabled ? c.muted : c.ink }}>{day}</Text>
            </Pressable>;
          })}
        </View>
        <Pressable accessibilityRole="button" onPress={onClose} style={{ padding: 12 }}>
          <Text style={{ textAlign: 'center', color: c.accent, fontWeight: '700' }}>취소</Text>
        </Pressable>
      </View>
    </View>
  </Modal>;
}
