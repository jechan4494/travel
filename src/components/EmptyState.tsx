import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { tabs } from '@/constants/navigation';
import { useColors } from '@/stores/appearance';
import { space } from '@/theme/tokens';
import { Screen } from './Screen';
import { Landscape } from './Landscape';
import { Icon } from './Icon';

export function EmptyState({ tab, title, detail, label }: {
  tab: (typeof tabs)[number];
  title: string;
  detail: string;
  label: string;
}) {
  const c = useColors();
  const [name, heading] = tab;
  return (
    <Screen title={heading}>
      {name === 'index' ? (
        <View style={{ flexGrow: 1, minHeight: 208, maxHeight: 360, borderRadius: 28,
          overflow: 'hidden' }}>
          <View style={{ position: 'absolute', inset: 0 }}>
            <Landscape />
          </View>
        </View>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: c.tint,
          gap: space.md, padding: space.lg, borderRadius: 22 }}>
          <Icon name={name} color={c.ink} />
          <Text style={{ flex: 1, color: c.ink, fontSize: 17, fontWeight: '700' }}>{label}</Text>
        </View>
      )}
      <Animated.View entering={FadeInDown.duration(280)} style={{ gap: 12, flexGrow: 1,
        justifyContent: 'center', alignItems: 'center', paddingVertical: space.md }}>
        {name === 'index' && (
          <Text style={{ color: c.accent, fontWeight: '700' }}>{label}</Text>
        )}
        <Text style={{ color: c.ink, fontSize: 23, textAlign: 'center', fontWeight: '800' }}>
          {title}
        </Text>
        <Text style={{ color: c.muted, textAlign: 'center', lineHeight: 25, fontSize: 16 }}>
          {detail}
        </Text>
      </Animated.View>
      <Pressable accessibilityRole="button" onPress={() => router.push('/trip')}
        style={({ pressed }) => ({ backgroundColor: c.action, padding: 18, borderRadius: 18,
          opacity: pressed ? 0.75 : 1 })}>
        <Text style={{ color: c.onAction, textAlign: 'center', fontWeight: '700', fontSize: 17 }}>
          여행 준비 가이드
        </Text>
      </Pressable>
    </Screen>
  );
}
