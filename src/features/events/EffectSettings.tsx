import { Pressable, Switch, View } from 'react-native';
import { Text } from '@/components/Text';
import { feel } from '@/lib/haptics';
import { useColors } from '@/stores/appearance';
import { setEffect, useEffects, type Effects } from '@/stores/effects';

const rows: { id: keyof Effects; label: string; hint: string }[] = [
  { id: 'surprise', label: '돌발 퀘스트', hint: '여행 중 지금 있는 곳에서 할 수 있는 일을 가끔 제안해요' },
  { id: 'haptics', label: '진동', hint: '중요한 순간과 버튼에서 살짝 울려요' },
  { id: 'sparkle', label: '화려한 효과', hint: '색종이, 반짝임, 지도 효과를 보여 줘요' },
  { id: 'calm', label: '움직임 줄이기', hint: '카드와 축하 화면이 부드럽게 나타나기만 해요. 휴대폰의 동작 줄이기 설정도 따라요' },
];

/** Settings: how loud the travel events are, on this device. */
export function EffectSettings() {
  const c = useColors(), effects = useEffects();
  const flip = (id: keyof Effects) => { setEffect(id, !effects[id]); feel('tick'); };
  return <>
    <Text style={{ color: c.ink, fontSize: 20, fontWeight: '800' }}>여행 이벤트</Text>
    <View style={{ borderRadius: 16, backgroundColor: c.surface, paddingHorizontal: 18, paddingVertical: 6 }}>
      {rows.map(r => <Pressable key={r.id} accessibilityRole="switch" accessibilityLabel={r.label} accessibilityState={{ checked: effects[r.id] }} onPress={() => flip(r.id)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, minHeight: 56 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: c.ink, fontWeight: '600', fontSize: 17 }}>{r.label}</Text>
          <Text style={{ color: c.muted, fontSize: 13 }}>{r.hint}</Text>
        </View>
        <View pointerEvents="none" importantForAccessibility="no-hide-descendants" aria-hidden><Switch value={effects[r.id]} /></View>
      </Pressable>)}
    </View>
  </>;
}
