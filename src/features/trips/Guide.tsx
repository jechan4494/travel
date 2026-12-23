import { View } from 'react-native';
import { Text } from '@/components/Text';
import { Screen } from '@/components/Screen';
import { useColors } from '@/stores/appearance';

const steps = [
  ['여행의 범위 정하기', '국가와 도시, 출발일과 귀국일을 정해 보세요. 시차가 있다면 현지 도착일도 확인하세요.'],
  ['꼭 하고 싶은 일 고르기', '가고 싶은 장소와 장소에 관계없이 해 보고 싶은 일을 구분해 보세요.'],
  ['하루의 여유 남기기', '이동 시간과 쉬는 시간을 고려해 하루에 꼭 들를 곳부터 정해 보세요.'],
];

export default function Guide() {
  const c = useColors();
  return (
    <Screen modal title="여행 준비 가이드">
      {steps.map(([title, body], i) => (
        <View key={title} style={{ backgroundColor: c.surface, padding: 20, gap: 10, borderRadius: 20 }}>
          <Text style={{ color: c.accent, fontWeight: '800' }}>0{i + 1}</Text>
          <Text style={{ color: c.ink, fontSize: 19, fontWeight: '700' }}>{title}</Text>
          <Text style={{ color: c.muted, fontSize: 16, lineHeight: 24 }}>{body}</Text>
        </View>
      ))}
      <Text style={{ color: c.muted }}>탐험 탭에서 새 여행을 만들 수 있어요.</Text>
    </Screen>
  );
}
