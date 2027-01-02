import { router } from 'expo-router';
import { Pressable } from 'react-native';
import { Action } from '@/components/Controls';
import { Text } from '@/components/Text';
import { Screen } from '@/components/Screen';
import { Account } from '@/features/auth/Account';
import { TutorialAgain } from '@/features/tutorial/Again';
import { EffectSettings } from '@/features/events/EffectSettings';
import { LangSettings } from '@/features/places/LangSettings';
import { Icon } from '@/components/Icon';
import { useAppearance, useColors } from '@/stores/appearance';
import { modes } from '@/theme/tokens';

export default function Settings() {
  const c = useColors();
  const { mode, select } = useAppearance();
  return (
    <Screen title="설정" modal>
      <Account />
      <Text style={{ color: c.ink, fontSize: 20, fontWeight: '800' }}>화면 모드</Text>
      {modes.map((option) => (
        <Pressable key={option} accessibilityRole="radio"
          accessibilityState={{ checked: mode === option }}
          onPress={() => select(option)}
          style={{ padding: 18, borderRadius: 16, flexDirection: 'row',
            backgroundColor: mode === option ? c.tint : c.surface }}>
          <Text style={{ color: c.ink, flex: 1, fontWeight: '600', fontSize: 17 }}>{option}</Text>
          {mode === option && <Icon name="check" color={c.ink} />}
        </Pressable>
      ))}
      <Text style={{ color: c.muted }}>앱을 다시 시작하면 기기 설정을 따릅니다.</Text>
      <LangSettings />
      <EffectSettings />
      <TutorialAgain />
      {__DEV__ && <Action secondary title="진단 (개발용)" onPress={() => router.push('/dev/status')} />}
      {__DEV__ && <Action secondary title="이벤트 실험실 (개발용)" onPress={() => router.push('/dev/events')} />}
    </Screen>
  );
}
