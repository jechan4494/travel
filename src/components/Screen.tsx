import { router } from 'expo-router';
import { Children, createContext, isValidElement, useContext, useRef, type ReactNode } from 'react';
import { FlatList, Platform, Pressable, View, type TextStyle, type ViewInstance } from 'react-native';
import Animated, { useAnimatedRef, type AnimatedRef } from 'react-native-reanimated';
import { Text } from '@/components/Text';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardRoom, useReveal } from '@/lib/keyboard';
import { useColors } from '@/stores/appearance';
import { space } from '@/theme/tokens';
import { Icon } from './Icon';

/** A long Korean title breaks between words, not inside one. */
export const wholeWords = (Platform.OS === 'web' ? { wordBreak: 'keep-all' } : null) as TextStyle | null;

/** The scroller of the screen around: a list being dragged moves it when the finger nears an edge. */
const Scroller = createContext<AnimatedRef<Animated.ScrollView> | null>(null);
export const useScroller = () => useContext(Scroller);

export function Screen({ title, modal = false, children, virtual = false, footer }: {
  title: string;
  modal?: boolean;
  virtual?: boolean;
  /** The screen's main button: stays at the bottom edge, above the keyboard. */
  footer?: ReactNode;
  children: ReactNode;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const frame = useRef<ViewInstance>(null);
  const offset = useRef(0);
  const scroller = useAnimatedRef<Animated.ScrollView>();
  const rows = useRef<FlatList>(null);
  useReveal(frame, offset, y => {
    scroller.current?.scrollTo({ y, animated: true });
    rows.current?.scrollToOffset({ offset: y, animated: true });
  });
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
            <Text accessibilityRole="header" lineBreakStrategyIOS="hangul-word" style={[{ color: c.ink, fontSize: 32, fontWeight: '800' }, wholeWords]}>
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
      <KeyboardRoom inset={modal ? insets.bottom : 0}><View ref={frame} collapsable={false} style={{ flex: 1 }}>
      {virtual ? <FlatList ref={rows} onScroll={e => { offset.current = e.nativeEvent.contentOffset.y; }} scrollEventThrottle={32} data={Children.toArray(children)} ListHeaderComponent={header}
        keyExtractor={(child, i) => isValidElement(child) && child.key != null ? String(child.key) : String(i)}
        renderItem={({ item }) => <View style={{ gap: space.md }}>{item}</View>}
        initialNumToRender={6} windowSize={5}
        keyboardShouldPersistTaps="handled" contentContainerStyle={layout} />
        : <Scroller.Provider value={scroller}><Animated.ScrollView ref={scroller} onScroll={e => { offset.current = e.nativeEvent.contentOffset.y; }} scrollEventThrottle={32} keyboardShouldPersistTaps="handled"
          contentContainerStyle={layout}>{header}{children}</Animated.ScrollView></Scroller.Provider>}
      </View>
      {footer && <View style={{ width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: space.lg, paddingVertical: space.sm + 2, borderTopWidth: 1,
        borderColor: c.line, backgroundColor: c.bg }}>{footer}</View>}
      </KeyboardRoom>
    </SafeAreaView>
  );
}
