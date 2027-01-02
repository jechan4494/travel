import { router } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, View, useWindowDimensions, type ScrollViewInstance, type TextInputProps, type ViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '@/components/Icon';
import { Landscape } from '@/components/Landscape';
import { Text, TextInput } from '@/components/Text';
import { needsOnboarding, useProfile } from '@/features/social/api';
import { pendingInvite } from '@/features/trips/invite';
import { KeyboardRoom, useReveal } from '@/lib/keyboard';
import { useColors } from '@/stores/appearance';
import { radius, shadow, type } from '@/theme/tokens';
import { useUser } from './user';

/**
 * Signed in: the new session remounts the app, which drops this screen's state. A signed-in person has nothing to do
 * here, so go on: straight to where they belong, in one move. Going to the map first and being sent to onboarding from
 * there changed screens twice while the navigator was still remounting.
 */
export function useGoIn() {
  const signedIn = !!useUser();
  const profile = useProfile();
  const next = profile.isPending ? null : needsOnboarding(profile) ? '/onboarding' as const : '/' as const;
  useEffect(() => {
    if (!signedIn) return;
    // A sleeping server is not waited for: the onboarding gate takes over from the map.
    const timer = setTimeout(() => router.replace(next ?? '/'), next ? 50 : 4000);
    return () => clearTimeout(timer);
  }, [signedIn, next]);
}

/** The door to the app: a view of the trip above, one short form below. */
export function Entrance({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  const c = useColors(), insets = useSafeAreaInsets(), { height } = useWindowDimensions();
  const frame = useRef<ViewInstance>(null), scroller = useRef<ScrollViewInstance>(null), offset = useRef(0);
  useReveal(frame, offset, y => scroller.current?.scrollTo({ y, animated: true }));
  const invited = !!pendingInvite();
  return <View style={{ flex: 1, backgroundColor: c.bg }}><KeyboardRoom inset={0}><View ref={frame} collapsable={false} style={{ flex: 1 }}>
    <ScrollView ref={scroller} keyboardShouldPersistTaps="handled" onScroll={e => { offset.current = e.nativeEvent.contentOffset.y; }} scrollEventThrottle={32}
      contentContainerStyle={{ flexGrow: 1, width: '100%', maxWidth: 480, alignSelf: 'center', paddingBottom: insets.bottom + 20 }}>
      <View style={{ height: (height < 620 ? 112 : Math.round(Math.min(290, height * 0.3))) + insets.top, overflow: 'hidden' }}><Landscape /></View>
      <View style={{ marginTop: -36, marginHorizontal: 16, padding: 20, gap: 14, borderRadius: radius.xl, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, ...shadow.float }}>
        <View style={{ gap: 4 }}>
          <Text style={{ color: c.accent, ...type.eyebrow, letterSpacing: 1.6 }}>TRIPQUEST</Text>
          <Text accessibilityRole="header" style={{ color: c.ink, ...type.display }}>{title}</Text>
          <Text style={{ color: c.muted, ...type.body }}>{invited ? '여행에 초대받았어요. 들어오면 함께하는 여행으로 바로 이어져요.' : hint}</Text>
        </View>
        {children}
      </View>
    </ScrollView>
    <Pressable accessibilityRole="button" accessibilityLabel="닫기" onPress={() => router.canGoBack() ? router.back() : router.replace('/')}
      style={({ pressed }) => ({ position: 'absolute', top: insets.top + 10, right: 14, width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center',
        backgroundColor: c.surface, opacity: pressed ? 0.7 : 1, ...shadow.float })}><Icon name="close" size={19} color={c.ink} /></Pressable>
  </View></KeyboardRoom></View>;
}

/** A field with its sign, a clear ring while it is being filled in, and for a password a way to see it. */
export function EntryField({ label, icon, hint, secret, ...props }: TextInputProps & { label: string; icon: 'mail' | 'lock'; secret?: boolean;
  /** Said under the field; only when there is something to put right. */ hint?: string }) {
  const c = useColors();
  const [on, setOn] = useState(false), [seen, setSeen] = useState(false);
  return <View style={{ gap: 6 }}>
    <Text style={{ color: c.ink, ...type.label }}>{label}</Text>
    <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 52, borderRadius: radius.md, borderWidth: 1.5, paddingLeft: 14, paddingRight: secret ? 2 : 14, gap: 10,
      borderColor: on ? c.action : c.line, backgroundColor: c.bg }}>
      <Icon name={icon} size={19} color={on ? c.action : c.muted} />
      <TextInput testID={'field-' + label} accessibilityLabel={label} autoCapitalize="none" autoCorrect={false} secureTextEntry={secret && !seen} placeholderTextColor={c.muted}
        {...props} onFocus={e => { setOn(true); props.onFocus?.(e); }} onBlur={e => { setOn(false); props.onBlur?.(e); }}
        style={[{ flex: 1, minWidth: 0, color: c.ink, fontSize: 16, paddingVertical: 13 }, Platform.OS === 'web' && { outlineStyle: 'none' } as object]} />
      {secret && <Pressable accessibilityRole="button" accessibilityLabel={seen ? '비밀번호 가리기' : '비밀번호 보기'} onPress={() => setSeen(v => !v)}
        style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name={seen ? 'eyeOff' : 'eye'} size={20} color={c.muted} /></Pressable>}
    </View>
    {!!hint && <Text style={{ color: c.muted, ...type.caption }}>{hint}</Text>}
  </View>;
}

/** "처음이에요? 회원가입": the way to the other door. */
export function OtherDoor({ say, label, to }: { say: string; label: string; to: '/login' | '/account/signup' | '/account/forgot' }) {
  const c = useColors();
  return <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2 }}>
    <Text style={{ color: c.muted, ...type.body }}>{say}</Text>
    <Pressable accessibilityRole="link" accessibilityLabel={label} onPress={() => router.replace(to)} style={{ minHeight: 44, paddingHorizontal: 8, justifyContent: 'center' }}>
      <Text style={{ color: c.accent, ...type.body, fontWeight: '800' }}>{label}</Text></Pressable>
  </View>;
}

export function Said({ children }: { children: string }) {
  const c = useColors();
  return children ? <View style={{ backgroundColor: c.tint, borderRadius: radius.md, padding: 12 }}>
    <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ color: c.ink, ...type.body }}>{children}</Text></View> : null;
}
