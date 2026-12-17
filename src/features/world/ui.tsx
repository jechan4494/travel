import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Animated, PanResponder, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions,
  type TextInputProps, type ViewStyle } from 'react-native';

export const g = {
  cream: '#FFF8EC', paper: '#FFFFFF', ink: '#4E3D55', soft: '#6E5C73', line: '#EBDCC9',
  pink: '#FF8FAB', pinkSoft: '#FFE3EB', mint: '#5DBB94', mintSoft: '#DDF3E8', sky: '#6FA8D0', skySoft: '#E1F0FA',
  butter: '#FFC94D', butterSoft: '#FFF3CC', lilac: '#9D8DF1', lilacSoft: '#ECE8FD', shadow: '#E3CDB3',
};
/** Rounded Korean display font (OFL, loaded in app/_layout.tsx). */
export const font = 'Jua';
export type Tone = 'pink' | 'mint' | 'sky' | 'butter' | 'lilac' | 'plain';
const tones: Record<Tone, { bg: string; edge: string; fg: string }> = {
  pink: { bg: '#FF9DB6', edge: '#E57393', fg: '#FFFFFF' },
  mint: { bg: '#7ACFAB', edge: '#4FA883', fg: '#FFFFFF' },
  sky: { bg: '#8DC1E5', edge: '#5F97C0', fg: '#FFFFFF' },
  butter: { bg: '#FFD670', edge: '#E3AE33', fg: '#4E3D55' },
  lilac: { bg: '#B3A6F5', edge: '#8676D9', fg: '#FFFFFF' },
  plain: { bg: '#FFFFFF', edge: '#E3CDB3', fg: '#4E3D55' },
};

export function Btn({ label, onPress, tone = 'pink', disabled, small, grow }: {
  label: string; onPress: () => void; tone?: Tone; disabled?: boolean; small?: boolean; grow?: boolean;
}) {
  const t = tones[tone];
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
      style={({ pressed }) => ({ flexGrow: grow ? 1 : 0, opacity: disabled ? 0.45 : 1,
        transform: [{ translateY: pressed ? 3 : 0 }] })}>
      {({ pressed }) => (
        <View style={{ backgroundColor: t.bg, borderRadius: 16, borderBottomWidth: pressed ? 1 : 4,
          borderColor: t.edge, borderWidth: tone === 'plain' ? 1.5 : 0, paddingVertical: small ? 8 : 12,
          paddingHorizontal: small ? 12 : 16, alignItems: 'center' }}>
          <Text style={{ color: t.fg, fontFamily: font, fontSize: small ? 14 : 16 }}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function Fab({ emoji, label, onPress, active, badge }: {
  emoji: string; label: string; onPress: () => void; active?: boolean; badge?: number;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => ({ alignItems: 'center', transform: [{ scale: pressed ? 0.92 : 1 }] })}>
      <View style={{ width: 50, height: 50, borderRadius: 25, backgroundColor: active ? g.butter : g.paper,
        borderWidth: 2, borderColor: active ? '#E3AE33' : g.line, alignItems: 'center', justifyContent: 'center',
        shadowColor: '#5B4A5E', shadowOpacity: 0.18, shadowRadius: 6, shadowOffset: { width: 0, height: 3 }, elevation: 4 }}>
        <Text style={{ fontSize: 22 }}>{emoji}</Text>
        {!!badge && <View style={{ position: 'absolute', top: -4, right: -4, backgroundColor: g.pink, borderRadius: 10,
          minWidth: 20, height: 20, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
          <Text style={{ color: '#FFF', fontSize: 11, fontWeight: '900' }}>{badge}</Text>
        </View>}
      </View>
      <Text style={{ fontSize: 11, fontFamily: font, color: g.ink, marginTop: 2, backgroundColor: 'rgba(255,248,236,0.85)',
        borderRadius: 6, paddingHorizontal: 4, overflow: 'hidden' }}>{label}</Text>
    </Pressable>
  );
}

export function Chip({ label, active, onPress, tone = 'lilac' }: { label: string; active?: boolean; onPress: () => void; tone?: Tone }) {
  const t = tones[tone];
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: !!active }} onPress={onPress}
      style={{ backgroundColor: active ? t.bg : g.paper, borderColor: active ? t.edge : g.line, borderWidth: 1.5,
        borderRadius: 14, paddingHorizontal: 12, paddingVertical: 7 }}>
      <Text style={{ color: active ? t.fg : g.ink, fontFamily: font, fontSize: 14 }}>{label}</Text>
    </Pressable>
  );
}

export const Row = ({ children, style }: { children: ReactNode; style?: ViewStyle }) =>
  <View style={[{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }, style]}>{children}</View>;
export const H = ({ children }: { children: ReactNode }) =>
  <Text accessibilityRole="header" style={{ color: g.ink, fontSize: 22, fontFamily: font }}>{children}</Text>;
export const P = ({ children, soft, bold }: { children: ReactNode; soft?: boolean; bold?: boolean }) =>
  <Text style={{ color: soft ? g.soft : g.ink, fontSize: bold ? 15 : 14, lineHeight: 21,
    ...(bold ? { fontFamily: font } : { fontWeight: '500' as const }) }}>{children}</Text>;

export function Card({ children, tone = 'plain' }: { children: ReactNode; tone?: 'plain' | 'pink' | 'mint' | 'sky' | 'butter' | 'lilac' }) {
  const bg = { plain: g.paper, pink: g.pinkSoft, mint: g.mintSoft, sky: g.skySoft, butter: g.butterSoft, lilac: g.lilacSoft }[tone];
  return <View style={{ backgroundColor: bg, borderRadius: 18, padding: 14, gap: 8, borderWidth: 1.5, borderColor: g.line }}>{children}</View>;
}

export function Input({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={{ gap: 4 }}>
      <Text style={{ color: g.soft, fontWeight: '700', fontSize: 12 }}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor="#B9A9B5" autoCorrect={false}
        style={{ backgroundColor: g.paper, borderColor: g.line, borderWidth: 1.5, borderRadius: 14, color: g.ink,
          paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 }} {...props} />
    </View>
  );
}

export function Stars({ value, onChange, label }: { value: number | null; onChange?: (n: number | null) => void; label: string }) {
  return (
    <View accessibilityLabel={`${label} ${value ?? 0}점`} style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}>
      <Text style={{ color: g.soft, fontWeight: '700', fontSize: 12, marginRight: 4 }}>{label}</Text>
      {[1, 2, 3, 4, 5].map(n => (
        <Pressable key={n} disabled={!onChange} accessibilityRole="button" accessibilityLabel={`${n}점`}
          onPress={() => onChange?.(value === n ? null : n)}>
          <Text style={{ fontSize: onChange ? 26 : 15, color: value && n <= value ? '#FFC94D' : '#E5D9CC' }}>★</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Meter({ value, color = g.pink }: { value: number; color?: string }) {
  return (
    <View style={{ height: 8, borderRadius: 4, backgroundColor: '#F1E5D6', overflow: 'hidden', flexGrow: 1 }}>
      <View style={{ height: 8, width: `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%`, backgroundColor: color }} />
    </View>
  );
}

export type Snap = 'peek' | 'half' | 'full';
const sheetHeights = (height: number): Record<Snap, number> =>
  ({ peek: 132, half: Math.round(height * 0.5), full: Math.round(height * 0.86) });

/** Draggable bottom sheet that leaves as much of the map visible as possible. */
export function Sheet({ snap, onSnap, header, children }: {
  snap: Snap; onSnap: (snap: Snap) => void; header?: ReactNode; children: ReactNode;
}) {
  const { height } = useWindowDimensions();
  const heights = sheetHeights(height);
  const [size] = useState(() => new Animated.Value(heights[snap]));
  const target = heights[snap];
  useEffect(() => {
    Animated.spring(size, { toValue: target, useNativeDriver: false, bounciness: 6 }).start();
  }, [target, size]);
  const pan = useMemo(() => {
    const h = sheetHeights(height);
    // The drag start lives in the Animated value's offset, so no mutable JS state is needed.
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, gs) => Math.abs(gs.dy) > 6,
      onPanResponderGrant: () => { size.stopAnimation(); size.extractOffset(); },
      onPanResponderMove: (_, gs) => size.setValue(-gs.dy),
      onPanResponderRelease: (_, gs) => {
        size.flattenOffset();
        size.stopAnimation(current => {
          const aim = current - gs.vy * 120;
          const order: Snap[] = ['peek', 'half', 'full'];
          const next = order.reduce((best, s) => Math.abs(h[s] - aim) < Math.abs(h[best] - aim) ? s : best, 'peek' as Snap);
          Animated.spring(size, { toValue: h[next], useNativeDriver: false, bounciness: 6 }).start();
          onSnap(next);
        });
      },
    });
  }, [size, height, onSnap]);
  return (
    <Animated.View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: size, backgroundColor: g.cream,
      borderTopLeftRadius: 26, borderTopRightRadius: 26, borderWidth: 2, borderBottomWidth: 0, borderColor: g.line,
      shadowColor: '#5B4A5E', shadowOpacity: 0.15, shadowRadius: 12, shadowOffset: { width: 0, height: -3 }, elevation: 10,
      maxWidth: 640, width: '100%', alignSelf: 'center' }}>
      <View {...pan.panHandlers} style={{ paddingTop: 8, paddingHorizontal: 16, paddingBottom: 4 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={snap === 'peek' ? '패널 펼치기' : '패널 접기'}
          onPress={() => onSnap(snap === 'peek' ? 'half' : 'peek')} style={{ alignItems: 'center', paddingBottom: 6 }}>
          <View style={{ width: 46, height: 5, borderRadius: 3, backgroundColor: '#D9C6B3' }} />
        </Pressable>
        {header}
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets
        contentContainerStyle={{ padding: 16, paddingTop: 6, gap: 12, paddingBottom: 48 }}>
        {children}
      </ScrollView>
    </Animated.View>
  );
}
