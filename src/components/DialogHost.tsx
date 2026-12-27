import { useEffect } from 'react';
import { Modal, Platform, Pressable, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { Text } from '@/components/Text';
import { useDialogs } from '@/lib/dialog';
import { color, radius, shadow, spacing, type } from '@/theme/tokens';

/** The app's own notice and confirmation popup on the web. Mounted once, above every screen. */
export function DialogHost() {
  const dialog = useDialogs(s => s.queue[0]);
  const close = useDialogs(s => s.close);
  const reduced = useReducedMotion();
  useEffect(() => {
    if (!dialog || Platform.OS !== 'web') return;
    // Before the map's own Escape handling: only the popup on top closes.
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(dialog.id); } };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [dialog, close]);
  if (!dialog || Platform.OS !== 'web') return null;
  const done = (yes: boolean) => { close(dialog.id); if (yes) dialog.ok?.(); };
  return <Modal visible transparent animationType="none" onRequestClose={() => done(false)}>
    <View key={dialog.id} testID="app-dialog" style={{ flex: 1, justifyContent: 'flex-end', alignItems: 'center', padding: spacing.md }}>
      <Animated.View entering={FadeIn.duration(160)} style={{ position: 'absolute', inset: 0 }}>
        <Pressable accessibilityLabel="팝업 닫기" onPress={() => done(false)} style={{ flex: 1, backgroundColor: color.scrim }} />
      </Animated.View>
      <Animated.View entering={reduced ? FadeIn : FadeInDown.springify().damping(18)} accessibilityRole="alert"
        style={{ width: '100%', maxWidth: 460, backgroundColor: color.surface, borderRadius: radius.xl, padding: spacing.xl, gap: spacing.md,
          marginBottom: spacing.sm, ...shadow.sheet }}>
        <Text style={{ color: color.text, ...type.title }}>{dialog.title}</Text>
        {!!dialog.body && <Text style={{ color: color.muted, ...type.body }}>{dialog.body}</Text>}
        <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs }}>
          {!!dialog.ok && <Choice label="취소" onPress={() => done(false)} />}
          <Choice primary label={dialog.label} onPress={() => done(true)} />
        </View>
      </Animated.View>
    </View>
  </Modal>;
}

function Choice({ label, onPress, primary }: { label: string; onPress: () => void; primary?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} testID={primary ? 'app-dialog-ok' : undefined} onPress={onPress}
    style={({ pressed }) => ({ flex: primary ? 1.4 : 1, minHeight: 50, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center',
      paddingHorizontal: spacing.md, backgroundColor: primary ? color.primary : color.sunken, opacity: pressed ? 0.85 : 1 })}>
    <Text style={{ color: primary ? color.onPrimary : color.text, fontSize: 15, fontWeight: '700' }}>{label}</Text>
  </Pressable>;
}
