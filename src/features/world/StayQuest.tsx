import { View } from 'react-native';
import { Icon } from '@/components/Icon';
import { Text } from '@/components/Text';
import { color, radius, shadow, spacing } from '@/theme/tokens';
import { useGame } from './game';
import type { StayQuest } from './required';
import { Press } from './ui';

/** The required 묵을곳 quest: a row in the map's tracker (card: a card in the quest book). */
export function StayQuestRow({ quest, card }: { quest: StayQuest; card?: boolean }) {
  const game = useGame();
  const go = () => quest.settled || quest.done ? game.open({ type: 'stay' }, 'full') : game.startPick('stay');
  return <Press label={quest.done ? '묵을곳 보기' : '묵을곳 정하기'} onPress={go} scaleTo={0.97}
    style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, ...(card ? { backgroundColor: color.surface, borderRadius: radius.lg,
      padding: spacing.md, opacity: quest.done ? 0.78 : 1, ...shadow.card } : {}) }}>
    <View style={{ width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center',
      backgroundColor: quest.done ? color.primary : '#D9694A' }}>
      <Icon name={quest.done ? 'check' : 'bed'} size={16} color="#FFFFFF" active />
    </View>
    <View style={{ flex: 1, minWidth: 0 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Text style={{ color: '#A8432A', backgroundColor: '#FBE6DF', fontSize: 11, lineHeight: 16, fontWeight: '800', paddingHorizontal: 6,
          borderRadius: 6, overflow: 'hidden' }}>필수</Text>
        <Text numberOfLines={1} style={{ flexShrink: 1, color: color.text, fontSize: 14, lineHeight: 19, fontWeight: '800', letterSpacing: -0.2 }}>{quest.name}</Text>
      </View>
      <Text numberOfLines={1} style={{ color: color.muted, fontSize: 12, fontWeight: '700' }}>{quest.hint}</Text>
    </View>
    <Text style={{ color: color.muted, fontSize: 12, fontWeight: '800' }}>{quest.settled}/{quest.nights}박</Text>
    <Icon name="chevron" size={14} color={color.muted} />
  </Press>;
}
