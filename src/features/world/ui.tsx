import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, Keyboard, StyleSheet, View, type ScrollViewInstance, type ViewInstance, type TextInputProps,
  type ViewStyle } from 'react-native';
import { create } from 'zustand';
import { Text, TextInput } from '@/components/Text';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, runOnJS, useAnimatedStyle, useSharedValue, withRepeat, withSpring, withTiming }
  from 'react-native-reanimated';
import { Icon } from '@/components/Icon';
import { TimeWheel } from '@/components/TimeWheel';
import { anchor, sheetScroll } from '@/features/tutorial/anchors';
import { useCalm } from '@/lib/calm';
import { feel } from '@/lib/haptics';
import { useAppHeight, useKeyboard, useReveal, withKeyboard } from '@/lib/keyboard';
import { sheetHeights } from '@/lib/keyboard-math';
import { color, motion, radius, shadow, spacing, touch, type } from '@/theme/tokens';

/** Older names kept so every panel picks up the new palette. */
export const g = {
  cream: color.bg, paper: color.surface, ink: color.text, soft: color.muted, line: color.line,
  pink: color.primary, pinkSoft: color.primarySoft, mint: color.primary, mintSoft: color.primarySoft,
  sky: color.gps, skySoft: '#E3EEF9', butter: color.accent, butterSoft: color.accentSoft,
  lilac: color.secondaryInk, lilacSoft: color.secondarySoft, shadow: color.lineStrong,
};
/** Rounded Korean game font (OFL, loaded in app/_layout.tsx): only for levels, XP and rewards. */
export const font = 'Jua';
export type Tone = 'pink' | 'mint' | 'sky' | 'butter' | 'lilac' | 'plain';

// One filled button per screen (pink = primary green, white text 5.3:1); everything else is a soft fill without borders.
const tones: Record<Tone, { bg: string; fg: string; edge?: string }> = {
  pink: { bg: color.primary, fg: color.onPrimary, edge: color.primaryInk },
  mint: { bg: color.primarySoft, fg: color.primaryInk },
  sky: { bg: color.sunken, fg: color.text },
  butter: { bg: color.accent, fg: color.text, edge: '#E9B949' },
  lilac: { bg: color.secondarySoft, fg: color.secondaryInk },
  plain: { bg: color.sunken, fg: color.text },
};

/** A light tick on touch for native builds (the web has no haptics). */
export const tick = () => { if (Platform.OS !== 'web') feel('tick'); };

/** Squeezes a little while pressed and springs back: the one press feel shared by buttons, chips and cards. */
export function Press({ children, onPress, disabled, style, label, role = 'button', selected, haptic = true, hitSlop, scaleTo = 0.96 }: {
  children: ReactNode; onPress?: () => void; disabled?: boolean; style?: ViewStyle | ViewStyle[]; label?: string;
  role?: 'button' | 'tab' | 'link'; selected?: boolean; haptic?: boolean; hitSlop?: number; scaleTo?: number;
}) {
  const reduced = useCalm();
  const scale = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  // Flex sizing belongs to the pressable box itself, or a shrinking button would overflow its row.
  const flat = StyleSheet.flatten(style) ?? {};
  const outer: ViewStyle = { flex: flat.flex, flexGrow: flat.flexGrow, flexShrink: flat.flexShrink, flexBasis: flat.flexBasis,
    alignSelf: flat.alignSelf, minWidth: flat.flexShrink ? 0 : undefined };
  return (
    <Pressable testID={label && (role === 'tab' ? 'tab-' : 'btn-') + label} accessibilityRole={role} accessibilityLabel={label} accessibilityState={{ disabled: !!disabled, selected }}
      disabled={disabled} hitSlop={hitSlop} style={outer}
      onPressIn={() => { if (!reduced) scale.set(withSpring(scaleTo, motion.press)); }}
      onPressOut={() => { scale.set(reduced ? 1 : withSpring(1, motion.press)); }}
      onPress={() => { if (haptic) tick(); onPress?.(); }}>
      <Animated.View style={[style as ViewStyle, anim]}>{children}</Animated.View>
    </Pressable>
  );
}

export function Btn({ label, onPress, tone = 'pink', disabled, small, grow, icon }: {
  label: string; onPress: () => void; tone?: Tone; disabled?: boolean; small?: boolean; grow?: boolean; icon?: string;
}) {
  const t = tones[tone];
  return (
    <View style={{ flexGrow: grow ? 1 : 0, flexBasis: grow ? 0 : 'auto', opacity: disabled ? 0.42 : 1 }}>
      <Press label={label} disabled={disabled} onPress={onPress}
        style={{ backgroundColor: t.bg, borderRadius: small ? radius.sm + 2 : radius.md,
          minHeight: small ? touch : touch + 8, paddingHorizontal: small ? spacing.md : spacing.lg,
          // A low "lip" under the filled buttons makes them read as pressable game buttons without a shadow.
          borderBottomWidth: t.edge && !small ? 3 : 0, borderBottomColor: t.edge,
          flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs }}>
        {icon && <Icon name={icon} color={t.fg} size={small ? 17 : 19} />}
        <Text numberOfLines={1} style={{ flexShrink: 1, color: t.fg, fontSize: small ? 14 : 16, fontWeight: '700', letterSpacing: -0.2 }}>{label}</Text>
      </Press>
    </View>
  );
}

/** Rounded-square floating map control. */
export function MapButton({ icon, label, onPress, active, badge }: {
  icon: string; label: string; onPress: () => void; active?: boolean; badge?: string;
}) {
  return (
    <View>
      <Press label={label} selected={!!active} onPress={onPress} scaleTo={0.9}
        style={{ width: touch + 4, height: touch + 4, borderRadius: radius.md + 2, alignItems: 'center', justifyContent: 'center',
          backgroundColor: active ? color.primary : color.surface, ...shadow.float }}>
        <Icon name={icon} color={active ? color.onPrimary : color.text} size={22} active={active} />
      </Press>
      {!!badge && <Text pointerEvents="none" style={{ position: 'absolute', top: -7, right: -8, backgroundColor: color.text, color: '#FFF',
        fontSize: 10, fontWeight: '800', borderRadius: 8, paddingHorizontal: 5, paddingVertical: 1, overflow: 'hidden' }}>{badge}</Text>}
    </View>
  );
}

export function Chip({ label, active, onPress, icon, tone, disabled }: { label: string; active?: boolean; onPress: () => void;
  icon?: string; tone?: Tone; disabled?: boolean }) {
  const on = tone === 'butter' ? color.accent : color.text;
  const fg = active && tone !== 'butter' ? '#FFFFFF' : active ? color.text : color.muted;
  return (
    <Press label={label} selected={!!active} disabled={disabled} onPress={onPress} hitSlop={4} scaleTo={0.94}
      style={{ opacity: disabled ? 0.38 : 1, flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: touch - 2,
        backgroundColor: active ? on : color.sunken, borderRadius: radius.sm + 2, paddingHorizontal: spacing.md }}>
      {icon && <Icon name={icon} size={15} color={active ? fg : color.text} />}
      <Text numberOfLines={1} style={{ color: active ? fg : color.text, fontSize: 14, fontWeight: active ? '700' : '600' }}>
        {label}</Text>
    </Press>
  );
}

/** Small status label. */
export function Pill({ label, tone = 'muted', icon }: { label: string; tone?: 'muted' | 'secondary' | 'accent' | 'primary' | 'hold';
  icon?: string }) {
  const c = { muted: [color.sunken, color.muted], secondary: [color.secondarySoft, color.secondaryInk],
    accent: [color.accentSoft, color.accentInk], primary: [color.primarySoft, color.primaryInk],
    hold: [color.holdSoft, color.muted] }[tone];
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: c[0], borderRadius: 8,
    paddingHorizontal: 7, paddingVertical: 3, alignSelf: 'flex-start' }}>
    {icon && <Icon name={icon} size={12} color={c[1]!} active />}
    <Text style={{ color: c[1], fontSize: 11, fontWeight: '700' }}>{label}</Text>
  </View>;
}

/** Experience reward tag: the one place the game face appears inside lists. */
export function Xp({ value }: { value: number }) {
  return <View style={{ backgroundColor: color.accentSoft, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2, alignSelf: 'flex-start' }}>
    <Text style={{ color: color.accentInk, fontSize: 12, fontWeight: '800' }}>+{value}점</Text>
  </View>;
}

/** Segmented control for sub-views inside a tab; the selected pill slides between options. */
export function Segments<T extends string>({ value, options, onChange }: {
  value: T; options: { id: T; label: string }[]; onChange: (id: T) => void;
}) {
  const [width, setWidth] = useState(0);
  const reduced = useCalm();
  const index = Math.max(0, options.findIndex(o => o.id === value));
  const x = useSharedValue(0);
  const each = width ? (width - 6) / options.length : 0;
  useEffect(() => { x.set(reduced || !each ? index * each : withSpring(index * each, motion.spring)); }, [index, each, reduced, x]);
  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  return <View accessibilityRole="tablist" onLayout={e => setWidth(e.nativeEvent.layout.width)}
    style={{ flexDirection: 'row', backgroundColor: color.sunken, borderRadius: radius.md, padding: 3 }}>
    {each > 0 && <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 3, bottom: 3, left: 3, width: each,
      borderRadius: radius.sm, backgroundColor: color.surface, ...shadow.card }, thumb]} />}
    {options.map(o => (
      <Pressable key={o.id} testID={'tab-' + o.label} accessibilityRole="tab" accessibilityState={{ selected: o.id === value }} onPress={() => { tick(); onChange(o.id); }}
        style={{ flex: 1, minHeight: touch - 2, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm,
          backgroundColor: each ? 'transparent' : o.id === value ? color.surface : 'transparent' }}>
        <Text style={{ fontSize: 14, fontWeight: o.id === value ? '700' : '600', color: o.id === value ? color.text : color.muted }}>{o.label}</Text>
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
  const bg = { plain: color.surface, pink: color.primarySoft, mint: color.primarySoft, sky: '#E8F1FA',
    butter: color.accentSoft, lilac: color.secondarySoft }[tone];
  const style: ViewStyle = { backgroundColor: bg, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm,
    ...(tone === 'plain' ? shadow.card : {}) };
  if (!onPress) return <View style={style}>{children}</View>;
  return <Press label={label} onPress={onPress} scaleTo={0.98} style={style}>{children}</Press>;
}

export function Input({ label, ...props }: TextInputProps & { label: string }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: color.muted, ...type.label }}>{label}</Text>
      <TextInput testID={'field-' + label} accessibilityLabel={label} placeholderTextColor={color.faint} autoCorrect={false}
        style={{ backgroundColor: color.surface, borderColor: focused ? color.primary : color.line, borderWidth: 1.5, borderRadius: radius.md,
          color: color.text, paddingHorizontal: spacing.md + 2, minHeight: touch + 4, paddingVertical: 11, fontSize: 16 }} {...props}
        onFocus={e => { setFocused(true); props.onFocus?.(e); }} onBlur={e => { setFocused(false); props.onBlur?.(e); }} />
    </View>
  );
}

export function Stars({ value, onChange, label }: { value: number | null; onChange?: (n: number | null) => void; label: string }) {
  const size = onChange ? 30 : 14;
  return (
    <View accessibilityLabel={`${label} ${value ?? 0}점`} style={{ flexDirection: 'row', gap: onChange ? 6 : 2, alignItems: 'center' }}>
      {onChange && <Text style={{ color: color.muted, ...type.label, marginRight: 4 }}>{label}</Text>}
      {[1, 2, 3, 4, 5].map(n => {
        const star = <Icon name="star" size={size} filled={!!value && n <= value} color={value && n <= value ? '#F2B53A' : color.lineStrong} />;
        return onChange ? <Pressable key={n} accessibilityRole="button" accessibilityLabel={`${n}점`} hitSlop={7}
          onPress={() => { tick(); onChange(value === n ? null : n); }}>{star}</Pressable> : <View key={n}>{star}</View>;
      })}
    </View>
  );
}

/** Progress bar whose fill grows to its value (instantly with reduced motion). */
export function Meter({ value, color: fill = color.primary, height = 8 }: { value: number; color?: string; height?: number }) {
  const reduced = useCalm();
  const target = Math.min(1, Math.max(0, value));
  const w = useSharedValue(reduced ? target : 0);
  useEffect(() => { w.set(reduced ? target : withTiming(target, { duration: motion.slow * 2 })); }, [target, reduced, w]);
  const bar = useAnimatedStyle(() => ({ width: `${w.get() * 100}%` }));
  return (
    <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(target * 100) }}
      style={{ height, borderRadius: height / 2, backgroundColor: color.sunken, overflow: 'hidden', flexGrow: 1 }}>
      <Animated.View style={[{ height, backgroundColor: fill, borderRadius: height / 2 }, bar]} />
    </View>
  );
}

/** Placeholder block that gently pulses while content loads. */
export function Skeleton({ height = 16, width = '100%', round = radius.sm }: { height?: number; width?: number | `${number}%`; round?: number }) {
  const reduced = useCalm();
  const o = useSharedValue(0.55);
  useEffect(() => {
    if (reduced) return;
    o.set(withRepeat(withTiming(1, { duration: 700 }), -1, true));
    return () => cancelAnimation(o);
  }, [reduced, o]);
  const s = useAnimatedStyle(() => ({ opacity: o.get() }));
  return <Animated.View style={[{ height, width, borderRadius: round, backgroundColor: color.sunken }, s]} />;
}

/** The shape of the rows to come while they load, so nothing jumps when they arrive. */
export function Loading({ rows = 3 }: { rows?: number }) {
  return <View accessible accessibilityRole="progressbar" accessibilityLabel="불러오는 중" style={{ gap: spacing.md }}>
    {Array.from({ length: rows }, (_, i) => <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56 }}>
      <Skeleton width={44} height={44} round={radius.md} />
      <View style={{ flex: 1, gap: spacing.sm }}><Skeleton width="60%" /><Skeleton width="85%" height={12} /></View>
    </View>)}
  </View>;
}

/** Called while the sheet is scrolled near its end. */
const nearEnd = new Set<() => void>();
/** A long list in the sheet, drawn a dozen rows at a time as they are scrolled to. Give it a `key` that changes with the filter. */
export function Rows<T>({ items, row, step = 12 }: { items: T[]; row: (item: T, index: number) => ReactNode; step?: number }) {
  const [count, setCount] = useState(step);
  const more = count < items.length;
  useEffect(() => {
    if (!more) return;
    const grow = () => setCount(c => c + step);
    nearEnd.add(grow);
    return () => { nearEnd.delete(grow); };
  }, [more, step]);
  return <>{items.slice(0, count).map(row)}</>;
}

/** Something could not be loaded: what, why, and a way to try again. */
export function Failed({ title, hint = '연결을 확인하고 다시 시도해 주세요.', busy, onRetry }: { title: string; hint?: string; busy?: boolean; onRetry: () => void }) {
  return <View accessibilityRole="alert" style={{ gap: spacing.sm, backgroundColor: color.sunken, borderRadius: radius.lg, padding: spacing.md }}>
    <Text style={{ color: color.text, ...type.body, fontWeight: '700' }}>{title}</Text>
    <Text style={{ color: color.muted, ...type.caption }}>{hint}</Text>
    <Btn small tone="mint" label={busy ? '다시 불러오는 중' : '다시 시도'} disabled={busy} onPress={onRetry} />
  </View>;
}

/** Friendly empty state: a picture, one line saying what is missing and one action. */
export function Empty({ icon = 'sparkle', title, hint, action }: { icon?: string; title: string; hint?: string; action?: ReactNode }) {
  return <View style={{ alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xl, paddingHorizontal: spacing.lg }}>
    <View style={{ width: 64, height: 64, borderRadius: 22, backgroundColor: color.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={30} color={color.primaryInk} />
    </View>
    <Text style={{ color: color.text, ...type.heading, textAlign: 'center' }}>{title}</Text>
    {!!hint && <Text style={{ color: color.muted, ...type.caption, textAlign: 'center' }}>{hint}</Text>}
    {action}
  </View>;
}

/** Options that are rarely needed stay folded, one tap away: the same row everywhere. */
export function Fold({ title, hint, open: initial = false, children }: { title: string; hint?: string; open?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(initial);
  return <View style={{ gap: spacing.md }}>
    <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ expanded: open }} onPress={() => { tick(); setOpen(!open); }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: touch + 4 }}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: color.text, ...type.heading, fontSize: 15 }}>{title}</Text>
        {!!hint && !open && <Text numberOfLines={1} style={{ color: color.muted, ...type.caption }}>{hint}</Text>}
      </View>
      <Icon name={open ? 'up' : 'down'} size={18} color={color.muted} />
    </Pressable>
    {open && children}
  </View>;
}

/** A time, picked on a wheel in half-hour steps. Looks like the other fields and takes no more room than they do. */
export function Clock({ label, value, onChange, from, optional }: { label: string; value: string; onChange: (time: string) => void;
  /** Nothing before this, HH:MM: today's hours that are over. */ from?: string; optional?: boolean }) {
  const [open, setOpen] = useState(false);
  return <View style={{ gap: 6 }}>
    <Text style={{ color: color.muted, ...type.label }}>{label}</Text>
    <Pressable testID={'field-' + label} accessibilityRole="button" accessibilityLabel={`${label}, ${value || '고르지 않음'}`} onPress={() => { tick(); Keyboard.dismiss(); setOpen(true); }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: color.surface, borderColor: open ? color.primary : color.line, borderWidth: 1.5, borderRadius: radius.md,
        paddingHorizontal: spacing.md + 2, minHeight: touch + 4 }}>
      <Text numberOfLines={1} style={{ flex: 1, color: value ? color.text : color.faint, fontSize: 16 }}>{value || '시간 고르기'}</Text>
      <Icon name="down" size={16} color={color.muted} />
    </Pressable>
    {open && <TimeWheel title={label.replace(' (선택)', '')} value={value} from={from} onPick={onChange} onClear={optional ? () => onChange('') : undefined} onClose={() => setOpen(false)} />}
  </View>;
}

/** The trip's days to plan for. Days that are over stay in the row, greyed, and cannot be picked; one that was picked before stays as it is. */
export function DayChips(props: Parameters<typeof DayRow>[0]) {
  return <View style={{ gap: spacing.sm }}>
    {!!props.none && <Row><Chip label={props.none} active={!props.value} onPress={() => props.onPick('')} /></Row>}
    <DayRow {...props} />
  </View>;
}
function DayRow({ days, today, value, onPick, name = (i, d) => `Day ${i + 1} · ${d.slice(5).replace('-', '/')}` }: {
  days: string[]; /** Where the trip is. */ today: string; value: string; none?: string; onPick: (day: string) => void; name?: (index: number, day: string) => string }) {
  const row = useRef<ScrollViewInstance>(null);
  // One line that starts at the picked day, or at the first one left: days that are over lie to the left.
  const [start] = useState(() => value || days.find(d => d >= today) || '');
  return <ScrollView ref={row} horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: spacing.sm }}>
    {days.map((d, i) => <View key={d} onLayout={d === start && i > 0 ? e => row.current?.scrollTo({ x: Math.max(0, e.nativeEvent.layout.x - 40), animated: false }) : undefined}>
      <Chip label={name(i, d)} active={value === d} disabled={d < today && value !== d} onPress={() => onPick(d)} /></View>)}
  </ScrollView>;
}

/** A row that leads somewhere: icon, words, and what it holds. */
export function Item({ icon, title, hint, onPress, tint = color.primarySoft, ink = color.primaryInk, right }: { icon: string; title: string; hint?: string;
  onPress: () => void; tint?: string; ink?: string; right?: ReactNode }) {
  return <Press label={title} onPress={onPress} scaleTo={0.98} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56 }}>
    <View style={{ width: 38, height: 38, borderRadius: 13, backgroundColor: tint, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={20} color={ink} active /></View>
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text numberOfLines={1} style={{ color: color.text, ...type.body, fontWeight: '700' }}>{title}</Text>
      {!!hint && <Text numberOfLines={1} style={{ color: color.muted, ...type.caption }}>{hint}</Text>}
    </View>
    {right ?? <Icon name="chevron" size={16} color={color.muted} />}
  </Press>;
}

export type Snap = 'peek' | 'half' | 'full';
export const PEEK = 164;

const FooterSlot = createContext<(node: ReactNode) => void>(() => {});
/** How much of the sheet's bottom its fixed button takes, so notices appear above it. */
export const useFooterHeight = create<{ height: number }>()(() => ({ height: 0 }));
/** A panel's main button, fixed at the sheet's bottom edge and above the keyboard: never below the fold. */
export function Footer({ children }: { children: ReactNode }) {
  const put = useContext(FooterSlot);
  useLayoutEffect(() => { put(children); });
  useLayoutEffect(() => () => put(null), [put]);
  return null;
}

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
  // Not the window's height: in a browser that shrinks with the keyboard, which used to push the sheet down behind it.
  const height = useAppHeight();
  const overlap = useKeyboard(s => s.overlap);
  const moving = useKeyboard(s => s.duration);
  /** How far the sheet's bottom edge rises to stand on the keyboard. The map and the tab bar stay where they are. */
  const lift = Math.max(0, overlap - bottom);
  const scroller = useRef<ScrollViewInstance>(null);
  const area = useRef<ViewInstance>(null);
  useEffect(() => { scroller.current?.scrollTo({ y: 0, animated: false }); }, [page]);
  // The tutorial may bring something further down into view.
  const offset = useRef(0);
  useEffect(() => {
    const by = (points: number) => scroller.current?.scrollTo({ y: Math.max(0, offset.current + points), animated: true });
    sheetScroll.by = by;
    return () => { if (sheetScroll.by === by) sheetScroll.by = null; };
  }, []);
  const [footer, setFooter] = useState<ReactNode>(null);
  const fixed = snap === 'peek' ? null : footer;
  useEffect(() => { if (!fixed) useFooterHeight.setState({ height: 0 }); }, [fixed]);
  const reduced = useCalm();
  const heights = useMemo(() => {
    return sheetHeights(height - bottom, top, lift, PEEK);
  }, [height, bottom, top, lift]);
  useReveal(area, offset, y => scroller.current?.scrollTo({ y, animated: true }));
  const size = useSharedValue(heights[snap]);
  const startAt = useSharedValue(0);
  const target = heights[snap];
  const base = useSharedValue(bottom);
  const lifted = useRef(0);
  useEffect(() => {
    const keyboard = lifted.current !== lift;
    lifted.current = lift;
    // With the keyboard both edges move on its clock; otherwise the sheet springs to its stop.
    size.set(reduced ? withTiming(target, { duration: 0 }) : keyboard ? withKeyboard(target, moving) : withSpring(target, motion.spring));
    base.set(reduced || !keyboard ? bottom + lift : withKeyboard(bottom + lift, moving));
  }, [target, reduced, size, base, bottom, lift, moving]);
  const pan = useMemo(() => Gesture.Pan().activeOffsetY([-6, 6]).onStart(() => { startAt.set(size.get()); runOnJS(Keyboard.dismiss)(); })
    .onUpdate(e => { size.set(Math.min(heights.full, Math.max(PEEK - 40, startAt.get() - e.translationY))); })
    .onEnd(e => {
      const aim = size.get() - e.velocityY * 0.15;
      const order: Snap[] = ['peek', 'half', 'full'];
      let next: Snap = 'peek';
      for (const s of order) if (Math.abs(heights[s] - aim) < Math.abs(heights[next] - aim)) next = s;
      size.set(withSpring(heights[next], motion.spring));
      runOnJS(onSnap)(next);
    }), [heights, onSnap, size, startAt]);
  const style = useAnimatedStyle(() => ({ height: size.get(), bottom: base.get() }));
  return (
    <Animated.View testID="sheet" style={[{ position: 'absolute', left: 0, right: 0, backgroundColor: color.bg,
      borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, maxWidth: 640, width: '100%', alignSelf: 'center',
      ...shadow.sheet }, style]}>
      <GestureDetector gesture={pan}>
        <View style={{ paddingTop: 6, paddingHorizontal: spacing.lg, paddingBottom: spacing.xs }}>
          <Pressable accessibilityRole="button" accessibilityLabel={snap === 'peek' ? '시트 펼치기' : '시트 접기'}
            onPress={() => onSnap(snap === 'peek' ? 'half' : 'peek')} hitSlop={{ top: 8, bottom: 8 }}
            style={{ alignItems: 'center', justifyContent: 'center', height: 24 }}>
            <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: color.lineStrong }} />
          </Pressable>
          {/* On a small phone the keyboard leaves room for the field and its button, not for a title as well. */}
          {lift > 0 && target < 300 ? null : header}
        </View>
      </GestureDetector>
      <View ref={anchor('sheet')} collapsable={false} style={{ flex: 1 }}><View ref={area} collapsable={false} style={{ flex: 1 }}>
      <ScrollView ref={scroller} onScroll={({ nativeEvent: { contentOffset, contentSize, layoutMeasurement } }) => {
        offset.current = contentOffset.y;
        if (contentSize.height - contentOffset.y - layoutMeasurement.height < 1000) nearEnd.forEach(grow => grow());
      }} scrollEventThrottle={32} keyboardShouldPersistTaps="handled" // In a browser "on-drag" means any scroll, also the one that brings the field into view: it closed the keyboard mid-word.
        keyboardDismissMode={Platform.OS === 'web' ? 'none' : 'on-drag'}
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingTop: spacing.xs, gap: spacing.lg, paddingBottom: fixed ? spacing.lg : 40 }}>
        <FooterSlot.Provider value={setFooter}>{children}</FooterSlot.Provider>
      </ScrollView>
      </View>
      {fixed && <View testID="sheet-footer" onLayout={e => useFooterHeight.setState({ height: e.nativeEvent.layout.height })}
        style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.sm + 2, borderTopWidth: 1, borderTopColor: color.line,
          backgroundColor: color.bg, flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>{fixed}</View>}
      </View>
    </Animated.View>
  );
}
