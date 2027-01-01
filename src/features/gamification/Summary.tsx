import { View } from 'react-native';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { Copy } from '@/components/Adventure';
import { useColors } from '@/stores/appearance';
import type { Snapshot } from '@/types/adventure';
import { progress } from './rules';

export function Summary({ data }: { data: Snapshot }) {
  const c = useColors();
  const quests = data.quests.map(q => ({ done: q.status === 'COMPLETED' }));
  const overall = progress([...quests, ...data.items]);
  const bar = useAnimatedStyle(() => ({
    width: withTiming(`${overall.percent}%` as `${number}%`, { duration: 450 }),
  }));
  return <>
    <Copy gold>원정 점수 {data.xp}점</Copy>
    <View style={{ height: 8, backgroundColor: c.tint, borderRadius: 4, overflow: 'hidden' }}>
      <Animated.View style={[{ height: 8, backgroundColor: c.accent }, bar]} />
    </View>
    <Copy>여행 {overall.percent}% · 퀘스트 {progress(quests).done}/{quests.length} · 방문 {new Set(data.visits.map(v => v.saved_id)).size}곳</Copy>
  </>;
}
