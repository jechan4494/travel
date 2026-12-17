import { useEffect, useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { Easing, FadeOut, ZoomIn, useAnimatedStyle, useSharedValue, withDelay, withTiming }
  from 'react-native-reanimated';
import type { Reward } from './game';
import { extras } from './sprite-assets';
import { g } from './ui';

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
        backgroundColor: 'rgba(78,61,85,0.25)' }}>
      <View style={{ alignItems: 'center', justifyContent: 'center' }}>
        {particles.map((p, i) => <Particle key={i} {...p} />)}
        <Animated.View entering={ZoomIn.springify().damping(11)} exiting={FadeOut}
          style={{ backgroundColor: g.paper, borderRadius: 28, paddingVertical: 22, paddingHorizontal: 30, alignItems: 'center',
            gap: 6, borderWidth: 3, borderColor: g.butter, minWidth: 240 }}>
          <Text style={{ fontSize: 40 }}>{reward.levelUp ? '🏆' : '🎉'}</Text>
          <Text accessibilityRole="alert" style={{ color: g.ink, fontSize: 22, fontWeight: '900' }}>{reward.title}</Text>
          {reward.lines.map(line => <Text key={line} style={{ color: g.soft, fontWeight: '700', textAlign: 'center' }}>{line}</Text>)}
          {!!reward.xp && <Text style={{ color: '#C98A00', fontSize: 26, fontWeight: '900' }}>+{reward.xp} XP</Text>}
          {reward.levelUp && <Text style={{ color: g.pink, fontSize: 18, fontWeight: '900' }}>레벨 업! ✨</Text>}
        </Animated.View>
      </View>
    </Pressable>
  );
}
