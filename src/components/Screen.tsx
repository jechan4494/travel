import { router } from 'expo-router';
import { Children, isValidElement, type ReactNode } from 'react';
import { FlatList, Pressable, ScrollView, View } from 'react-native';
import { Text } from '@/components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useColors } from '@/stores/appearance';
import { space } from '@/theme/tokens';
import { Icon } from './Icon';

export function Screen({ title, modal = false, children, virtual = false }: {
  title: string;
  modal?: boolean;
  virtual?: boolean;
  children: ReactNode;
}) {
  const c = useColors();
  function navigate() {
    if (!modal) router.push('/settings');
    else if (router.canGoBack()) router.back();
    else router.replace('/');
  }
  const header = (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <View style={{ flex: 1, gap: 5 }}>
            <Text style={{ color: c.accent, letterSpacing: 3, fontSize: 12, fontWeight: '800' }}>
              TRIPQUEST
            </Text>
            <Text accessibilityRole="header" style={{ color: c.ink, fontSize: 32, fontWeight: '800' }}>
              {title}
            </Text>
          </View>
          <Pressable accessibilityLabel={modal ? '닫기' : '화면 설정'} accessibilityRole="button"
            onPress={navigate} style={({ pressed }) => ({ backgroundColor: c.tint, borderRadius: 24,
              padding: 12, opacity: pressed ? 0.6 : 1 })}>
            <Icon name={modal ? 'close' : 'settings'} color={c.ink} />
          </Pressable>
        </View>
  );
  const layout = { flexGrow: 1, padding: space.lg, gap: space.lg,
    width: '100%', maxWidth: 600, alignSelf: 'center' } as const;
  return (
    <SafeAreaView edges={modal ? ['top', 'left', 'right', 'bottom'] : ['top', 'left', 'right']}
      style={{ flex: 1, backgroundColor: c.bg }}>
      {virtual ? <FlatList data={Children.toArray(children)} ListHeaderComponent={header}
        keyExtractor={(child, i) => isValidElement(child) && child.key != null ? String(child.key) : String(i)}
        renderItem={({ item }) => <View style={{ gap: space.md }}>{item}</View>}
        initialNumToRender={6} windowSize={5} automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled" contentContainerStyle={layout} />
        : <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled"
          contentContainerStyle={layout}>{header}{children}</ScrollView>}
    </SafeAreaView>
  );
}
