import * as Haptics from 'expo-haptics';
import { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import Animated, { Easing, FadeIn, FadeInDown, FadeOut, ZoomIn, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence,
  withSpring, withTiming }
  from 'react-native-reanimated';
import type { Reward } from './game';
import { extras } from './sprite-assets';
import { Icon } from '@/components/Icon';
import { color, shadow, type } from '@/theme/tokens';

function Particle({ angle, icon, delay }: { angle: number; icon: number; delay: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(delay, withTiming(1, { duration: 1100, easing: Easing.out(Easing.cubic) }));
  }, [t, delay]);
  const style = useAnimatedStyle(() => ({
    opacity: 1 - t.value,
    transform: [{ translateX: Math.cos(angle) * 150 * t.value }, { translateY: Math.sin(angle) * 150 * t.value - 40 * t.value },
      { scale: 0.6 + t.value * 0.8 }],
  }));
  return <Animated.Image source={icon} style={[{ position: 'absolute', width: 30, height: 30 }, style]} />;
}

/** The XP number counts up once the stamp has landed; with reduced motion it simply appears. */
function CountUp({ to, reduced }: { to: number; reduced: boolean }) {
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
  return <Text style={{ color: color.secondaryInk, fontSize: 30, lineHeight: 36, fontWeight: '800', letterSpacing: -0.5 }}>+{value} XP</Text>;
}

/** A stamp that presses down, then bounces: the moment a quest is really done (the server already said so). */
function Stamp({ icon, gold, reduced }: { icon: string; gold: boolean; reduced: boolean }) {
  const s = useSharedValue(reduced ? 1 : 1.8);
  const r = useSharedValue(reduced ? 0 : -14);
  useEffect(() => {
    if (reduced) return;
    s.set(withSequence(withTiming(0.9, { duration: 180, easing: Easing.in(Easing.quad) }), withSpring(1, { damping: 9, stiffness: 260 })));
    r.set(withSpring(0, { damping: 12 }));
  }, [reduced, s, r]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: s.get() }, { rotate: `${r.get()}deg` }] }));
  return <Animated.View style={[{ width: 72, height: 72, borderRadius: 24, alignItems: 'center', justifyContent: 'center',
    backgroundColor: gold ? color.accent : color.primary, borderBottomWidth: 4, borderBottomColor: gold ? '#E0B24F' : color.primaryInk }, style]}>
    <Icon name={icon} size={36} color={gold ? color.accentInk : '#FFFFFF'} active />
  </Animated.View>;
}

export function RewardBurst({ reward, onClose }: { reward: Reward; onClose: () => void }) {
  const reduced = useReducedMotion();
  useEffect(() => {
    const timer = setTimeout(onClose, 3200);
    return () => clearTimeout(timer);
  }, [reward, onClose]);
  useEffect(() => {
    if (Platform.OS !== 'web') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  }, [reward]);
  const particles = useMemo(() => Array.from({ length: 14 }, (_, i) => ({
    angle: (i / 14) * Math.PI * 2 + ((i * 37) % 10) / 30,
    icon: [extras.sparkle, extras.heart, extras.exclaim2, extras.note][i % 4]!, delay: 160 + (i * 53) % 180,
  })), []);
  const gold = !!reward.levelUp || reward.kind === 'badge';
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="보상 닫기" onPress={onClose}
      style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center',
        backgroundColor: 'rgba(20,32,28,0.28)' }}>
      <View style={{ alignItems: 'center', justifyContent: 'center' }}>
        {!reduced && particles.map((p, i) => <Particle key={i} {...p} />)}
        <Animated.View entering={reduced ? FadeIn : ZoomIn.springify().damping(14)} exiting={FadeOut}
          style={{ backgroundColor: color.surface, borderRadius: 26, ...shadow.float, paddingTop: 24, paddingBottom: 20, paddingHorizontal: 28,
            alignItems: 'center', gap: 8, minWidth: 248, maxWidth: 320 }}>
          <Stamp icon={gold ? 'trophy' : reward.kind === 'arrive' ? 'pin' : 'check'} gold={gold} reduced={reduced} />
          <Text accessibilityRole="alert" style={{ color: color.text, fontSize: 20, lineHeight: 26, fontWeight: '800', letterSpacing: -0.4,
            textAlign: 'center', marginTop: 4 }}>{reward.title}</Text>
          {reward.lines.map(line => <Text key={line} style={{ color: color.muted, ...type.label, textAlign: 'center' }}>{line}</Text>)}
          {!!reward.xp && <CountUp to={reward.xp} reduced={reduced} />}
          {reward.levelUp && <Animated.View entering={reduced ? FadeIn : FadeInDown.delay(700).springify()}
            style={{ backgroundColor: color.accentSoft, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 5 }}>
            <Text style={{ color: color.accentInk, fontSize: 15, fontWeight: '800' }}>레벨 업!</Text>
          </Animated.View>}
        </Animated.View>
      </View>
    </Pressable>
  );
}
