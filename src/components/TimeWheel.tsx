import { useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, View, type ScrollViewInstance, type ViewStyle } from 'react-native';
import { Text } from '@/components/Text';
import { halfHours, wheelStart } from '@/features/trips/picks';
import { useCalm } from '@/lib/calm';
import { feel } from '@/lib/haptics';
import { color, radius, spacing, type } from '@/theme/tokens';

const ROW = 44, SHOWN = 5;
const web = Platform.OS === 'web';
const snaps = (web ? { scrollSnapType: 'y mandatory' } : null) as ViewStyle | null;
const snap = (web ? { scrollSnapAlign: 'center' } : null) as ViewStyle | null;

/** One column that is rolled; a row can also be tapped. */
function Wheel({ name, items, value, onPick }: { name: string; items: { id: string; label: string }[]; value: string; onPick: (id: string) => void }) {
  const list = useRef<ScrollViewInstance>(null);
  const calm = useCalm();
  const index = Math.max(0, items.findIndex(i => i.id === value));
  const shown = useRef(index), target = useRef<number | null>(null);
  const [first] = useState(index);
  // Not every platform starts a list at an offset.
  useEffect(() => { const frame = requestAnimationFrame(() => list.current?.scrollTo({ y: first * ROW, animated: false })); return () => cancelAnimationFrame(frame); }, [first]);
  const settle = (i: number) => {
    if (i === shown.current) return;
    shown.current = i;
    if (!web) feel('tick');
    onPick(items[i]!.id);
  };
  const go = (i: number) => { target.current = i; settle(i); list.current?.scrollTo({ y: i * ROW, animated: !calm }); };
  return <View accessible={!web} accessibilityRole={web ? 'radiogroup' : 'adjustable'} accessibilityLabel={name} accessibilityValue={web ? undefined : { text: items[index]?.label }}
    accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
    onAccessibilityAction={e => go(Math.min(items.length - 1, Math.max(0, index + (e.nativeEvent.actionName === 'increment' ? 1 : -1))))}
    style={{ flex: 1, height: ROW * SHOWN }}>
    <ScrollView ref={list} testID={'wheel-' + name} showsVerticalScrollIndicator={false} snapToInterval={ROW} decelerationRate="fast" nestedScrollEnabled scrollEventThrottle={16} style={snaps}
      contentContainerStyle={{ paddingVertical: ROW * (SHOWN - 1) / 2 }}
      onScrollBeginDrag={() => { target.current = null; }} onMomentumScrollEnd={() => { target.current = null; }}
      onScroll={e => {
        const i = Math.min(items.length - 1, Math.max(0, Math.round(e.nativeEvent.contentOffset.y / ROW)));
        // On its way to a tapped row the ones in between are not picked.
        if (target.current != null) { if (i === target.current) target.current = null; return; }
        settle(i);
      }}>
      {items.map((item, i) => <Pressable key={item.id} accessibilityRole="radio" accessibilityLabel={item.label} aria-checked={i === index} onPress={() => go(i)}
        style={[{ height: ROW, alignItems: 'center', justifyContent: 'center' }, snap]}>
        <Text style={{ fontSize: i === index ? 22 : 18, fontWeight: i === index ? '800' : '500', color: i === index ? color.text : color.muted, opacity: Math.abs(i - index) > 1 ? 0.5 : 1 }}>{item.label}</Text>
      </Pressable>)}
    </ScrollView>
  </View>;
}

/** Hours and half hours to roll through. Opens over the page, so the page itself stays short. */
export function TimeWheel({ title, value, from, onClear, onPick, onClose }: { title: string; value: string; /** Nothing before this, HH:MM. */ from?: string;
  onClear?: () => void; onPick: (time: string) => void; onClose: () => void }) {
  const times = halfHours(from);
  const [at, setAt] = useState(() => wheelStart(value || '10:00', from));
  const hours = [...new Set(times.map(t => t.slice(0, 2)))];
  const minutes = (hour: string) => times.filter(t => t.startsWith(hour)).map(t => t.slice(3));
  const hour = at.slice(0, 2), halves = minutes(hour);
  const button = { minHeight: 48, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' } as const;
  return <Modal visible transparent animationType="fade" onRequestClose={onClose}>
    <View style={{ flex: 1, justifyContent: 'center', padding: spacing.xl }}>
      <Pressable accessibilityLabel="시간 선택 닫기" onPress={onClose} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: '#0008' }} />
      <View accessibilityViewIsModal style={{ width: '100%', maxWidth: 320, alignSelf: 'center', padding: spacing.lg, gap: spacing.md, borderRadius: radius.xl, backgroundColor: color.bg }}>
        <Text accessibilityRole="header" style={{ color: color.text, textAlign: 'center', ...type.heading }}>{title}</Text>
        <View style={{ flexDirection: 'row' }}>
          <View style={{ position: 'absolute', left: 0, right: 0, top: ROW * 2, height: ROW, borderRadius: radius.md, backgroundColor: color.primarySoft }} />
          <Wheel name="시" items={hours.map(h => ({ id: h, label: `${+h}시` }))} value={hour}
            onPick={h => setAt(now => { const left = minutes(h); return `${h}:${left.includes(now.slice(3)) ? now.slice(3) : left[0]}`; })} />
          {/* The last hours of a day may have one half left: another list, rolled from its own start. */}
          <Wheel key={halves.join()} name="분" items={halves.map(m => ({ id: m, label: `${m}분` }))} value={at.slice(3)} onPick={m => setAt(now => `${now.slice(0, 3)}${m}`)} />
        </View>
        <Pressable accessibilityRole="button" onPress={() => { onPick(at); onClose(); }} style={{ ...button, backgroundColor: color.primary }}>
          <Text style={{ color: color.onPrimary, ...type.heading }}>{`${+hour}시${at.endsWith('00') ? '로' : ' 30분으로'} 정하기`}</Text></Pressable>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          {onClear && !!value && <Pressable accessibilityRole="button" onPress={() => { onClear(); onClose(); }} style={{ ...button, flex: 1 }}>
            <Text style={{ color: color.muted, ...type.label }}>시간 지우기</Text></Pressable>}
          <Pressable accessibilityRole="button" onPress={onClose} style={{ ...button, flex: 1 }}><Text style={{ color: color.muted, ...type.label }}>취소</Text></Pressable>
        </View>
      </View>
    </View>
  </Modal>;
}
