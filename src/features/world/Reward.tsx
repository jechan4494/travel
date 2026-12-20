import { useEffect, useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeOut, ZoomIn, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming }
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

export function RewardBurst({ reward, onClose }: { reward: Reward; onClose: () => void }) {
  const reduced = useReducedMotion();
  useEffect(() => {
    const timer = setTimeout(onClose, 3000);
    return () => clearTimeout(timer);
  }, [reward, onClose]);
  const particles = useMemo(() => Array.from({ length: 14 }, (_, i) => ({
    angle: (i / 14) * Math.PI * 2 + ((i * 37) % 10) / 30,
    icon: [extras.sparkle, extras.heart, extras.exclaim2, extras.note][i % 4]!, delay: (i * 53) % 180,
  })), []);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="보상 닫기" onPress={onClose}
      style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center',
        backgroundColor: 'rgba(41,43,53,0.22)' }}>
      <View style={{ alignItems: 'center', justifyContent: 'center' }}>
        {!reduced && particles.map((p, i) => <Particle key={i} {...p} />)}
        <Animated.View entering={reduced ? FadeIn : ZoomIn.springify().damping(11)} exiting={FadeOut}
          style={{ backgroundColor: color.surface, borderRadius: 28, ...shadow.float, paddingVertical: 22, paddingHorizontal: 30, alignItems: 'center',
            gap: 6, borderWidth: 3, borderColor: color.accent, minWidth: 240, maxWidth: 320 }}>
          <View style={{ width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center',
            backgroundColor: reward.levelUp || reward.kind === 'badge' ? color.accent : color.primarySoft }}>
            <Icon name={reward.levelUp || reward.kind === 'badge' ? 'trophy' : reward.kind === 'arrive' ? 'pin' : 'check'} size={30}
              color={reward.levelUp || reward.kind === 'badge' ? color.text : color.primaryInk} active />
          </View>
          <Text accessibilityRole="alert" style={{ color: color.text, ...type.title, textAlign: 'center' }}>{reward.title}</Text>
          {reward.lines.map(line => <Text key={line} style={{ color: color.muted, ...type.label, textAlign: 'center' }}>{line}</Text>)}
          {!!reward.xp && <Text style={{ color: color.accentInk, fontSize: 26, fontWeight: '900' }}>+{reward.xp} XP</Text>}
          {reward.levelUp && <Text style={{ color: color.primaryInk, fontSize: 18, fontWeight: '900' }}>커플 레벨 업!</Text>}
        </Animated.View>
      </View>
    </Pressable>
  );
}
