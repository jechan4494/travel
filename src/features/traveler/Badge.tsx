import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { Icon } from '@/components/Icon';
import { Text } from '@/components/Text';
import { Face } from '@/features/social/Friends';
import { useProfile } from '@/features/social/api';
import { Meter } from '@/features/world/ui';
import { useCalm } from '@/lib/calm';
import { color, radius, spacing, type } from '@/theme/tokens';
import type { Traveler } from './api';
import { cards, emblemOf, frames, icons, type StampCard } from './collection';

/** A shield with a sign: the rank's own, or one that was earned. */
export function Emblem({ id, level, size = 40, off }: { id?: string; level: number; size?: number; off?: boolean }) {
  const { icon, tint } = emblemOf(id, level);
  return <View style={{ width: size, height: size * 1.12, alignItems: 'center', justifyContent: 'center', opacity: off ? 0.35 : 1 }}>
    <Svg width={size} height={size * 1.12} viewBox="0 0 50 56" style={StyleSheet.absoluteFill}>
      <Path d="M25 2 46 9v20c0 13-9 20-21 25C13 49 4 42 4 29V9z" fill={tint} stroke="#FFD978" strokeWidth={3} strokeLinejoin="round" /></Svg>
    {/* In a view of its own: on the web the shield would cover it. */}
    <View><Icon name={icon} size={size * 0.48} color="#FFFFFF" active /></View>
  </View>;
}

/** The ring around the character. */
export function Ring({ id = '', size }: { id?: string; size: number }) {
  const f = frames[id] ?? frames['']!;
  return <Svg width={size} height={size} viewBox="0 0 100 100" style={StyleSheet.absoluteFill}>
    <Circle cx={50} cy={50} r={46} fill="none" stroke={f.ring} strokeWidth={7} strokeDasharray={f.dash} />
    {id === 'frame-wander' && <Circle cx={50} cy={50} r={46} fill="none" stroke="#FFD978" strokeWidth={2.5} strokeDasharray="2 8" strokeLinecap="round" />}
  </Svg>;
}

/** The picture behind a card: big quiet shapes, so that the words stay readable. */
export function CardArt({ id = '' }: { id?: string }) {
  const c = cards[id] ?? cards['']!;
  const d = { 'bg-dawn': 'M0 110Q100 70 200 100T400 90V200H0z M310 62a34 34 0 1 0 0-.1z', 'bg-forest': 'M0 200 40 90 80 200zM60 200l50-140 50 140zM250 200l45-120 45 120zM320 200l40-100 40 100z',
    'bg-world': 'M30 60q50-40 100 0t-20 60-50 10zM220 40q70-30 130 20t-40 70-60-20zM180 130q30-10 30 30t-30 20z', 'bg-aurora': 'M0 70Q100 0 200 60T400 30V90Q300 70 200 120T0 130z',
    'bg-legend': 'M200 0 400 200H330L200 60 70 200H0z' }[id] ?? 'M0 150q100-50 200-10t200-20v80H0z';
  return <Svg pointerEvents="none" width="100%" height="100%" viewBox="0 0 400 200" preserveAspectRatio="xMidYMid slice" style={StyleSheet.absoluteFill}><Path d={d} fill={c.art} /></Svg>;
}

function Sparkles({ size }: { size: number }) {
  const calm = useCalm(), glow = useSharedValue(1);
  useEffect(() => { glow.set(calm ? 1 : withRepeat(withTiming(0.35, { duration: 1400 }), -1, true)); }, [calm, glow]);
  const style = useAnimatedStyle(() => ({ opacity: glow.get() }));
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
    {([[-2, 4, 16], [size - 12, -2, 14], [size - 10, size - 22, 18]] as const).map(([left, top, s]) => <View key={left + ':' + top} style={{ position: 'absolute', left, top }}><Icon name="star" size={s} color="#E0A21B" filled /></View>)}
  </Animated.View>;
}

/** Who I am as a traveller, in what I chose to wear. Only I see it. */
export function Banner({ t }: { t: Traveler }) {
  const look = useProfile().data?.look ?? null;
  const style = t.style ?? {}, c = cards[style.background?.id ?? ''] ?? cards['']!, size = 68;
  const into = t.xp - t.floor, span = t.next - t.floor;
  return <View testID="traveler-banner" style={{ borderRadius: radius.lg, overflow: 'hidden', backgroundColor: c.bg }}>
    <CardArt id={style.background?.id} />
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg }}>
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <Face person={{ look }} size={size - 10} /><Ring id={style.frame?.id} size={size} />{!!style.effect && <Sparkles size={size} />}</View>
      <View style={{ flex: 1, gap: 4, minWidth: 0 }}>
        {!!style.title && <Text style={{ color: c.ink, ...type.label, fontWeight: '800' }}>{style.title.name}</Text>}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text accessibilityRole="header" style={{ flexShrink: 1, color: c.ink, ...type.title }}>{`Lv.${t.level} ${t.rank}`}</Text>
          {!!style.icon && <Icon name={icons[style.icon.id] ?? 'sparkle'} size={18} color={c.ink} active />}
        </View>
        <View style={{ flexDirection: 'row' }}><Meter value={into / span} color={c.bar} /></View>
        <Text style={{ color: c.soft, ...type.caption }}>{`다음 레벨까지 ${(span - into).toLocaleString('ko-KR')} XP`}</Text>
      </View>
      <Emblem id={style.emblem?.id} level={t.level} size={34} />
    </View>
  </View>;
}

const day = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`; };
/** A solid ring for an arrival checked by GPS, a dashed one for my own record: never by colour alone. */
export function Stamp({ stamp: s, gold }: { stamp: StampCard; gold?: boolean }) {
  const ink = gold ? color.accentInk : color.primaryInk;
  return <View accessible accessibilityLabel={[s.name, s.verified ? 'GPS 인증' : '내 기록', s.visits && s.visits > 1 ? `${s.visits}번 방문` : ''].filter(Boolean).join(', ')}
    style={{ alignItems: 'center', justifyContent: 'center', width: 96, height: 96, borderRadius: 48, borderWidth: 3, borderStyle: s.verified ? 'solid' : 'dashed', borderColor: gold ? '#D9A21B' : color.primary,
      backgroundColor: gold ? color.accentSoft : color.surface, paddingHorizontal: 6 }}>
    <Icon name={s.kind === 'country' ? 'flag' : 'pin'} size={18} color={ink} active />
    <Text numberOfLines={1} style={{ color: ink, ...type.label, fontWeight: '800' }}>{s.name}</Text>
    <Text numberOfLines={1} style={{ color: color.muted, fontSize: 11, lineHeight: 14, fontWeight: '600' }}>{s.at ? day(s.at) : s.verified ? 'GPS 인증' : '내 기록'}</Text>
    {!!s.visits && <Text numberOfLines={1} style={{ color: color.muted, fontSize: 11, lineHeight: 14, fontWeight: '600' }}>{s.visits > 1 ? `${s.visits}번 방문` : s.verified ? 'GPS 인증' : '내 기록'}</Text>}
  </View>;
}
