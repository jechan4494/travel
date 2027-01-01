import { useEffect, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { Text } from '@/components/Text';
import Animated, { Easing, FadeIn, FadeInDown, FadeOut, ZoomIn, useAnimatedStyle, useSharedValue, withDelay, withSequence,
  withSpring, withTiming }
  from 'react-native-reanimated';
import type { Reward } from './game';
import { Burst, Confetti } from './Burst';
import { CharacterSprite } from './CharacterSprite';
import { useCalm } from '@/lib/calm';
import { feel } from '@/lib/haptics';
import { useEffects } from '@/stores/effects';
import { Icon } from '@/components/Icon';
import { color, shadow, type } from '@/theme/tokens';
import { useGame } from './game';

/** The XP number counts up once the stamp has landed; with reduced motion it simply appears. */
function CountUp({ to, unit, reduced }: { to: number; unit: '점' | 'XP'; reduced: boolean }) {
  const [count, setValue] = useState(0);
  const value = reduced ? to : count;
  useEffect(() => {
    if (reduced) return;
    let frame = 0;
    const steps = 18;
    const start = setTimeout(() => {
      const timer = setInterval(() => {
        frame += 1;
        setValue(Math.round(to * (1 - Math.pow(1 - frame / steps, 3))));
        if (frame >= steps) clearInterval(timer);
      }, 32);
      cleanup = () => clearInterval(timer);
    }, 380);
    let cleanup = () => {};
    return () => { clearTimeout(start); cleanup(); };
  }, [to, reduced]);
  return <Text style={{ color: color.secondaryInk, fontSize: 30, lineHeight: 36, fontWeight: '800', letterSpacing: -0.5 }}>+{value}{unit === 'XP' ? ' XP' : unit}</Text>;
}

/** A stamp that presses down, then bounces: the moment a quest is really done (the server already said so). */
function Stamp({ icon, gold, night, reduced }: { icon: string; gold: boolean; night?: boolean; reduced: boolean }) {
  const s = useSharedValue(reduced ? 1 : 1.8);
  const r = useSharedValue(reduced ? 0 : -14);
  useEffect(() => {
    if (reduced) return;
    s.set(withSequence(withTiming(0.9, { duration: 180, easing: Easing.in(Easing.quad) }), withSpring(1, { damping: 9, stiffness: 260 })));
    r.set(withSpring(0, { damping: 12 }));
  }, [reduced, s, r]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: s.get() }, { rotate: `${r.get()}deg` }] }));
  return <Animated.View style={[{ width: 72, height: 72, borderRadius: 24, alignItems: 'center', justifyContent: 'center',
    backgroundColor: night ? '#2E3A5C' : gold ? color.accent : color.primary, borderBottomWidth: 4, borderBottomColor: night ? '#1E2740' : gold ? '#E0B24F' : color.primaryInk }, style]}>
    <Icon name={icon} size={36} color={night ? '#FFD978' : gold ? color.accentInk : '#FFFFFF'} active />
  </Animated.View>;
}

/** The XP bar fills from where it was to where it is now (a level up fills to the end). */
function XpBar({ from, to, rank, reduced }: { from: number; to: number; rank: number; reduced: boolean }) {
  const w = useSharedValue(reduced ? to : from);
  useEffect(() => { if (!reduced) w.set(withDelay(450, withTiming(to, { duration: 700, easing: Easing.out(Easing.cubic) }))); }, [w, to, reduced]);
  const style = useAnimatedStyle(() => ({ width: `${Math.round(w.get() * 100)}%` }));
  return <View accessibilityLabel={`레벨 ${rank}, 경험치 ${Math.round(to * 100)}%`} style={{ alignSelf: 'stretch', gap: 3 }}>
    <View style={{ height: 10, borderRadius: 5, backgroundColor: color.sunken, overflow: 'hidden' }}>
      <Animated.View style={[{ height: 10, borderRadius: 5, backgroundColor: color.secondary }, style]} />
    </View>
    <Text style={{ color: color.muted, fontSize: 11, fontWeight: '700', textAlign: 'right' }}>Lv.{rank}</Text>
  </View>;
}

/** The character hops once (skipped with reduced motion). */
function Hop({ reduced, children }: { reduced: boolean; children: React.ReactNode }) {
  const y = useSharedValue(0);
  useEffect(() => {
    if (!reduced) y.set(withDelay(250, withSequence(withTiming(-14, { duration: 170, easing: Easing.out(Easing.quad) }),
      withSpring(0, { damping: 8, stiffness: 240 }))));
  }, [reduced, y]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

export function RewardBurst({ reward, onClose }: { reward: Reward; onClose: () => void }) {
  const reduced = useCalm();
  const festive = useEffects(s => s.sparkle) && !reduced;
  const { width, height } = useWindowDimensions();
  const game = useGame();
  useEffect(() => {
    const timer = setTimeout(onClose, reward.show ?? (reward.next ? 4200 : 3200));
    return () => clearTimeout(timer);
  }, [reward, onClose]);
  useEffect(() => { if (reward.kind !== 'event') feel('success'); }, [reward]);
  const gold = !!reward.levelUp || reward.kind === 'badge';
  // Everyone in it celebrates side by side; more than four would not fit the card.
  const cast = (reward.who ?? []).flatMap(id => game.stage.get(id) ?? []).slice(0, 4);
  return (
    <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' }}>
      {/* The backdrop closes it (skippable at any moment); the card's own buttons sit beside it, never inside it. */}
      <Pressable accessibilityRole="button" accessibilityLabel="보상 닫기" onPress={onClose}
        style={{ position: 'absolute', inset: 0, backgroundColor: 'rgba(20,32,28,0.28)' }} />
      {festive && reward.confetti && <Confetti width={width} height={height} />}
      <View pointerEvents="box-none" style={{ alignItems: 'center', justifyContent: 'center' }}>
        {festive && <Burst />}
        <Animated.View entering={reduced ? FadeIn : ZoomIn.springify().damping(14)} exiting={FadeOut}
          style={{ backgroundColor: color.surface, borderRadius: 26, ...shadow.float, paddingTop: 24, paddingBottom: 20, paddingHorizontal: 28,
            alignItems: 'center', gap: 8, minWidth: 248, maxWidth: 320 }}>
          <Hop reduced={reduced}><Stamp icon={gold ? 'trophy' : reward.icon ?? (reward.kind === 'arrive' ? 'pin' : 'check')} gold={gold} night={reward.night} reduced={reduced} /></Hop>
          <Text accessibilityRole="alert" style={{ color: color.text, fontSize: 20, lineHeight: 26, fontWeight: '800', letterSpacing: -0.4,
            textAlign: 'center', marginTop: 4 }}>{reward.title}</Text>
          {reward.lines.map((line, i) => <Text key={i + line} style={{ color: color.muted, ...type.label, textAlign: 'center' }}>{line}</Text>)}
          {cast.length > 0 && <View testID="event-cast" style={{ flexDirection: 'row', justifyContent: 'center' }}>{cast.map(a => <CharacterSprite key={a.id} who={a.who} look={a.avatar.look}
            action={reward.night ? 'sleep' : 'celebrate'} facing="front" scale={cast.length > 2 ? 0.55 : 0.75} />)}</View>}
          {!!reward.xp && <CountUp to={reward.xp} unit={reward.unit ?? '점'} reduced={reduced} />}
          {reward.bar && <XpBar {...reward.bar} reduced={reduced} />}
          {reward.progress && reward.progress.total > 0 && <Text style={{ color: color.primaryInk, ...type.label, fontWeight: '800' }}>
            오늘의 모험 {reward.progress.done}/{reward.progress.total}</Text>}
          {reward.action && <Pressable accessibilityRole="button" accessibilityLabel={reward.action.label} onPress={() => { const go = reward.action!.run; onClose(); go(); }}
            style={{ marginTop: 4, alignSelf: 'stretch', minHeight: 44, borderRadius: 12, backgroundColor: color.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: color.primaryInk, ...type.label, fontWeight: '800' }}>{reward.action.label}</Text></Pressable>}
          {reward.next && <Pressable accessibilityRole="button" accessibilityLabel={`다음 퀘스트: ${reward.next.name}`}
            onPress={() => { const next = reward.next!.id; onClose(); game.showQuest(next); }}
            style={{ marginTop: 4, alignSelf: 'stretch', minHeight: 44, borderRadius: 12, backgroundColor: color.primarySoft,
              flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12 }}>
            <Icon name="star" size={15} color={color.primaryInk} active />
            <Text numberOfLines={1} style={{ flex: 1, color: color.primaryInk, ...type.label, fontWeight: '800' }}>다음: {reward.next.name}</Text>
            <Icon name="chevron" size={15} color={color.primaryInk} />
          </Pressable>}
          {reward.levelUp && <Animated.View entering={reduced ? FadeIn : FadeInDown.delay(700).springify()}
            style={{ backgroundColor: color.accentSoft, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 5 }}>
            <Text style={{ color: color.accentInk, fontSize: 15, fontWeight: '800' }}>레벨 업!</Text>
          </Animated.View>}
        </Animated.View>
      </View>
    </View>
  );
}
