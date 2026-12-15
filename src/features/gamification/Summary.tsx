import { View } from 'react-native';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { Copy } from '@/components/Adventure';
import { useColors } from '@/stores/appearance';
import type { Snapshot } from '@/types/adventure';
import { level, progress } from './rules';

export function Summary({ data }: { data: Snapshot }) {
  const c = useColors();
  const { rank, points, fraction } = level(data.xp);
  const bar = useAnimatedStyle(() => ({
    width: withTiming(`${fraction * 100}%` as `${number}%`, { duration: 450 }),
  }));
  const quests = data.quests.map(q => ({ done: q.status === 'COMPLETED' }));
  const overall = progress([...quests, ...data.items]);
  return <>
    <Copy gold>LV. {rank}    ·    {points} / 500 XP    ·    누적 {data.xp} XP</Copy>
    <View style={{ height: 8, backgroundColor: c.tint, borderRadius: 4, overflow: 'hidden' }}>
      <Animated.View style={[{ height: 8, backgroundColor: c.accent }, bar]} />
    </View>
    <Copy>여행 {overall.percent}% · 퀘스트 {progress(quests).done}/{quests.length} · 방문 {new Set(data.visits.map(v => v.saved_id)).size}곳</Copy>
  </>;
}
