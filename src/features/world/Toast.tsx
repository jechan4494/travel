// Short notices, within reach of the thumb: above the card on the map, above a sheet's fixed button, above the keyboard.
// Something that can be taken back or carried on has its button right there, and then the notice stays a little longer.
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { FadeInDown, FadeIn, FadeOut } from 'react-native-reanimated';
import { Text } from '@/components/Text';
import { useCalm } from '@/lib/calm';
import { useKeyboard } from '@/lib/keyboard';
import { color, radius, shadow, type } from '@/theme/tokens';
import { useToast } from './game';
import { useFooterHeight } from './ui';

export function Toast({ bottom, sheet, top, place }: { /** What the sheet shows: a notice about the screen before does not cover the next one. */ place: string; /** Above the closed sheet or, with `sheet`, above the tab bar. */ bottom: number; sheet: boolean;
  /** The place below is taken: show it under the top bar. */ top: number | null }) {
  const { message, at, action, more, clear } = useToast();
  const footer = useFooterHeight(s => s.height);
  const keyboard = useKeyboard(s => s.overlap);
  const reduced = useCalm();
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(clear, more ? 9000 : action ? 6500 : Math.max(3200, message.length * 90));
    return () => clearTimeout(timer);
  }, [message, at, action, more, clear]);
  useEffect(() => {
    const now = useToast.getState();
    // An undo stays until its time is over; a notice sent together with the change of screen belongs to the new one.
    if (now.message && now.action?.label !== '되돌리기' && Date.now() - now.at > 600) now.clear();
  }, [place]);
  if (!message) return null;
  return <View pointerEvents="box-none" style={{ position: 'absolute', left: 12, right: sheet || top != null ? 12 : 72, alignItems: sheet || top != null ? 'center' : 'flex-start',
    ...(top != null ? { top } : { bottom: Math.max(bottom, keyboard) + (sheet ? footer : 0) + 12 }) }}>
    <Animated.View key={at} entering={reduced ? FadeIn : FadeInDown.duration(200)} exiting={FadeOut.duration(120)} testID="toast" pointerEvents={action ? 'auto' : 'none'}
      style={{ flexDirection: more ? 'column' : 'row', alignItems: more ? 'flex-start' : 'center', backgroundColor: 'rgba(37,51,46,0.96)', borderRadius: radius.md, minHeight: 46, maxWidth: 520,
        paddingLeft: 14, paddingRight: action && !more ? 4 : 14, ...shadow.float }}>
      <Text accessibilityLiveRegion="polite" accessibilityRole="alert" style={{ flexShrink: 1, color: '#FFFFFF', ...type.label, paddingTop: 10, paddingBottom: more ? 0 : 10 }}>{message}</Text>
      {action && <View style={more && { flexDirection: 'row', flexWrap: 'wrap', marginLeft: -12 }}>{[action, ...more ?? []].map(a => <Pressable key={a.label} accessibilityRole="button"
        accessibilityLabel={a.label} onPress={() => { clear(); a.run(); }} style={{ minHeight: 44, minWidth: 44, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: color.accent, ...type.label, fontWeight: '800' }}>{a.label}</Text></Pressable>)}</View>}
    </Animated.View>
  </View>;
}
