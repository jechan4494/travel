import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { Pressable, ScrollView, Text, TextInput, View, useWindowDimensions, type ScrollViewInstance,
  type TextInputProps, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming }
  from 'react-native-reanimated';
import { Icon } from '@/components/Icon';
import { color, motion, radius, shadow, spacing, touch, type } from '@/theme/tokens';

/** Older names kept so every panel picks up the new palette. */
export const g = {
  cream: color.bg, paper: color.surface, ink: color.text, soft: color.muted, line: color.line,
  pink: color.primary, pinkSoft: color.primarySoft, mint: color.secondary, mintSoft: color.secondarySoft,
  sky: color.gps, skySoft: '#E3EEF9', butter: color.accent, butterSoft: color.accentSoft,
  lilac: color.secondaryInk, lilacSoft: color.secondarySoft, shadow: color.lineStrong,
};
/** Rounded Korean display font (OFL, loaded in app/_layout.tsx). */
export const font = 'Jua';
export type Tone = 'pink' | 'mint' | 'sky' | 'butter' | 'lilac' | 'plain';

const tones: Record<Tone, { bg: string; fg: string; border?: string }> = {
  // Dark ink on the brand fills: 5.5:1 on coral and 6.2:1 on teal (white would be 2.6:1 and 2.3:1).
  pink: { bg: color.primary, fg: color.text },
  mint: { bg: color.secondary, fg: color.text },
  sky: { bg: color.secondarySoft, fg: color.secondaryInk },
  butter: { bg: color.accent, fg: color.text },
  lilac: { bg: color.primarySoft, fg: color.primaryInk },
  plain: { bg: color.surface, fg: color.text, border: color.lineStrong },
};

export function Btn({ label, onPress, tone = 'pink', disabled, small, grow, icon }: {
  label: string; onPress: () => void; tone?: Tone; disabled?: boolean; small?: boolean; grow?: boolean; icon?: string;
}) {
  const t = tones[tone];
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }}
      disabled={disabled} onPress={onPress} hitSlop={small ? 6 : 0}
      style={({ pressed }) => ({ flexGrow: grow ? 1 : 0, flexBasis: grow ? 0 : 'auto', opacity: disabled ? 0.42 : 1,
        transform: [{ scale: pressed ? 0.97 : 1 }] })}>
      <View style={{ backgroundColor: t.bg, borderRadius: radius.md, borderWidth: t.border ? 1 : 0, borderColor: t.border,
        minHeight: small ? 36 : touch + 4, paddingHorizontal: small ? spacing.md : spacing.lg,
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs }}>
        {icon && <Icon name={icon} color={t.fg} size={small ? 16 : 19} />}
        <Text numberOfLines={1} style={{ color: t.fg, fontSize: small ? 13 : 15, fontWeight: '800' }}>{label}</Text>
      </View>
    </Pressable>
  );
}

/** Round floating map control. */
export function MapButton({ icon, label, onPress, active, badge }: {
  icon: string; label: string; onPress: () => void; active?: boolean; badge?: string;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: !!active }}
      onPress={onPress} style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.92 : 1 }] })}>
      <View style={{ width: touch, height: touch, borderRadius: touch / 2, alignItems: 'center', justifyContent: 'center',
        backgroundColor: active ? color.secondary : color.surface, ...shadow.float }}>
        <Icon name={icon} color={color.text} size={22} active={active} />
      </View>
      {!!badge && <Text style={{ position: 'absolute', top: -6, right: -10, backgroundColor: color.text, color: '#FFF',
        fontSize: 10, fontWeight: '800', borderRadius: 8, paddingHorizontal: 5, overflow: 'hidden' }}>{badge}</Text>}
    </Pressable>
  );
}

/** Kept for older call sites; renders a MapButton. */
export function Fab({ label, onPress, active, icon = 'sparkle' }: { emoji?: string; label: string; onPress: () => void;
  active?: boolean; badge?: number; icon?: string }) {
  return <MapButton icon={icon} label={label} onPress={onPress} active={active} />;
}

export function Chip({ label, active, onPress, icon, tone }: { label: string; active?: boolean; onPress: () => void;
  icon?: string; tone?: Tone }) {
  const on = tone === 'butter' ? color.accent : color.text;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: !!active }} onPress={onPress} hitSlop={4}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 36,
        backgroundColor: active ? on : color.surface, borderColor: active ? on : color.lineStrong, borderWidth: 1,
        borderRadius: radius.pill, paddingHorizontal: spacing.md, opacity: pressed ? 0.8 : 1 })}>
      {icon && <Icon name={icon} size={15} color={active && tone !== 'butter' ? '#FFFFFF' : color.text} />}
      <Text numberOfLines={1} style={{ color: active && tone !== 'butter' ? '#FFFFFF' : color.text, fontSize: 13, fontWeight: '700' }}>
        {label}</Text>
    </Pressable>
  );
}

/** Small status label. */
export function Pill({ label, tone = 'muted', icon }: { label: string; tone?: 'muted' | 'secondary' | 'accent' | 'primary' | 'hold';
  icon?: string }) {
  const c = { muted: [color.bg, color.muted], secondary: [color.secondarySoft, color.secondaryInk],
    accent: [color.accentSoft, color.accentInk], primary: [color.primarySoft, color.primaryInk],
    hold: [color.holdSoft, color.muted] }[tone];
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: c[0], borderRadius: radius.pill,
    paddingHorizontal: 8, paddingVertical: 3, alignSelf: 'flex-start' }}>
    {icon && <Icon name={icon} size={12} color={c[1]!} active />}
    <Text style={{ color: c[1], fontSize: 11, fontWeight: '800' }}>{label}</Text>
  </View>;
}

/** Segmented control for sub-views inside a tab. */
export function Segments<T extends string>({ value, options, onChange }: {
  value: T; options: { id: T; label: string }[]; onChange: (id: T) => void;
}) {
  return <View accessibilityRole="tablist" style={{ flexDirection: 'row', backgroundColor: '#F4ECE1', borderRadius: radius.md, padding: 3 }}>
    {options.map(o => (
      <Pressable key={o.id} accessibilityRole="tab" accessibilityState={{ selected: o.id === value }} onPress={() => onChange(o.id)}
        style={{ flex: 1, minHeight: 36, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm,
          backgroundColor: o.id === value ? color.surface : 'transparent', ...(o.id === value ? shadow.card : {}) }}>
        <Text style={{ fontSize: 13, fontWeight: '800', color: o.id === value ? color.text : color.muted }}>{o.label}</Text>
      </Pressable>
    ))}
  </View>;
}

export const Row = ({ children, style }: { children: ReactNode; style?: ViewStyle }) =>
  <View style={[{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'center' }, style]}>{children}</View>;
export const H = ({ children }: { children: ReactNode }) =>
  <Text accessibilityRole="header" style={{ color: color.text, ...type.title }}>{children}</Text>;
export const P = ({ children, soft, bold }: { children: ReactNode; soft?: boolean; bold?: boolean }) =>
  <Text style={{ color: soft ? color.muted : color.text, ...(bold ? type.heading : soft ? { fontSize: 13, lineHeight: 19 } : type.body) }}>
    {children}</Text>;
/** Section heading inside a sheet, with an optional trailing control. */
export function Section({ title, right, children }: { title: string; right?: ReactNode; children?: ReactNode }) {
  return <View style={{ gap: spacing.sm }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 28 }}>
      <Text accessibilityRole="header" style={{ color: color.text, ...type.heading }}>{title}</Text>{right}
    </View>
    {children}
  </View>;
}

export function Card({ children, tone = 'plain', onPress, label }: { children: ReactNode;
  tone?: 'plain' | 'pink' | 'mint' | 'sky' | 'butter' | 'lilac'; onPress?: () => void; label?: string }) {
  const bg = { plain: color.surface, pink: color.primarySoft, mint: color.secondarySoft, sky: '#E3EEF9',
    butter: color.accentSoft, lilac: color.primarySoft }[tone];
  const style: ViewStyle = { backgroundColor: bg, borderRadius: radius.lg, padding: spacing.md + 2, gap: spacing.sm,
    ...(tone === 'plain' ? { borderWidth: 1, borderColor: color.line } : {}) };
  if (!onPress) return <View style={style}>{children}</View>;
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
    style={({ pressed }) => [style, { opacity: pressed ? 0.85 : 1 }]}>{children}</Pressable>;
}

export function Input({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={{ gap: 5 }}>
      <Text style={{ color: color.muted, ...type.label }}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor={color.faint} autoCorrect={false}
        style={{ backgroundColor: color.surface, borderColor: color.lineStrong, borderWidth: 1, borderRadius: radius.md,
          color: color.text, paddingHorizontal: spacing.md, minHeight: touch, paddingVertical: 10, fontSize: 16 }} {...props} />
    </View>
  );
}

export function Stars({ value, onChange, label }: { value: number | null; onChange?: (n: number | null) => void; label: string }) {
  const size = onChange ? 30 : 14;
  return (
    <View accessibilityLabel={`${label} ${value ?? 0}점`} style={{ flexDirection: 'row', gap: onChange ? 6 : 2, alignItems: 'center' }}>
      {onChange && <Text style={{ color: color.muted, ...type.label, marginRight: 4 }}>{label}</Text>}
      {[1, 2, 3, 4, 5].map(n => {
        const star = <Icon name="star" size={size} filled={!!value && n <= value} color={value && n <= value ? color.accent : color.lineStrong} />;
        return onChange ? <Pressable key={n} accessibilityRole="button" accessibilityLabel={`${n}점`} hitSlop={7}
          onPress={() => onChange(value === n ? null : n)}>{star}</Pressable> : <View key={n}>{star}</View>;
      })}
    </View>
  );
}

export function Meter({ value, color: fill = color.primary, height = 8 }: { value: number; color?: string; height?: number }) {
  return (
    <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }}
      style={{ height, borderRadius: height / 2, backgroundColor: '#F1E7DA', overflow: 'hidden', flexGrow: 1 }}>
      <View style={{ height, width: `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%`, backgroundColor: fill,
        borderRadius: height / 2 }} />
    </View>
  );
}

export type Snap = 'peek' | 'half' | 'full';
export const PEEK = 150;

/**
 * Bottom sheet over the map. The drag runs on the UI thread (Gesture Handler +
 * Reanimated) and only the handle/header starts it, so the map underneath and the
 * scrolling list inside never fight over the same gesture.
 */
export function Sheet({ snap, onSnap, header, children, bottom = 0, top = 0, page }: {
  snap: Snap; onSnap: (snap: Snap) => void; header?: ReactNode; children: ReactNode;
  /** Space reserved below (tab bar) and above (top bar) the sheet. */
  bottom?: number; top?: number;
  /** Changes when another page opens in the sheet, which then starts at its top. */
  page?: unknown;
}) {
  const { height } = useWindowDimensions();
  const scroller = useRef<ScrollViewInstance>(null);
  useEffect(() => { scroller.current?.scrollTo({ y: 0, animated: false }); }, [page]);
  const reduced = useReducedMotion();
  const heights = useMemo(() => {
    const room = height - bottom;
    const full = Math.max(PEEK + 80, room - top);
    return { peek: PEEK, half: Math.min(full, Math.round(room * 0.52)), full };
  }, [height, bottom, top]);
  const size = useSharedValue(heights[snap]);
  const startAt = useSharedValue(0);
  const target = heights[snap];
  useEffect(() => {
    size.set(reduced ? withTiming(target, { duration: 0 }) : withSpring(target, motion.spring));
  }, [target, reduced, size]);
  const pan = useMemo(() => Gesture.Pan().activeOffsetY([-6, 6]).onStart(() => { startAt.set(size.get()); })
    .onUpdate(e => { size.set(Math.min(heights.full, Math.max(PEEK - 40, startAt.get() - e.translationY))); })
    .onEnd(e => {
      const aim = size.get() - e.velocityY * 0.15;
      const order: Snap[] = ['peek', 'half', 'full'];
      let next: Snap = 'peek';
      for (const s of order) if (Math.abs(heights[s] - aim) < Math.abs(heights[next] - aim)) next = s;
      size.set(withSpring(heights[next], motion.spring));
      runOnJS(onSnap)(next);
    }), [heights, onSnap, size, startAt]);
  const style = useAnimatedStyle(() => ({ height: size.get() }));
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, right: 0, bottom, backgroundColor: color.bg,
      borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, maxWidth: 640, width: '100%', alignSelf: 'center',
      ...shadow.sheet }, style]}>
      <GestureDetector gesture={pan}>
        <View style={{ paddingTop: 6, paddingHorizontal: spacing.lg, paddingBottom: spacing.xs }}>
          <Pressable accessibilityRole="button" accessibilityLabel={snap === 'peek' ? '시트 펼치기' : '시트 접기'}
            onPress={() => onSnap(snap === 'peek' ? 'half' : 'peek')} hitSlop={{ top: 8, bottom: 8 }}
            style={{ alignItems: 'center', justifyContent: 'center', height: 24 }}>
            <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: color.lineStrong }} />
          </Pressable>
          {header}
        </View>
      </GestureDetector>
      <ScrollView ref={scroller} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingTop: spacing.xs, gap: spacing.lg, paddingBottom: 40 }}>
        {children}
      </ScrollView>
    </Animated.View>
  );
}
