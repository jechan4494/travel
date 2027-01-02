// Sparkles and confetti: a handful of views driven by one clock on the UI thread, gone when it ends.
import { useEffect } from 'react';
import { Platform, View } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import { extras } from './sprite-assets';

const icons = [extras.sparkle, extras.heart, extras.exclaim2, extras.note];
const paper = ['#FF7F5C', '#FFD15C', '#1B66C9', '#F28CA8', '#7FB3D5'];

/** 0 → 1 once, then nothing moves any more. */
function useClock(ms: number, delay = 0) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.set(withDelay(delay, withTiming(1, { duration: ms, easing: Easing.linear })));
    return () => cancelAnimation(t);
  }, [t, ms, delay]);
  return t;
}

/** Flies out from the middle of whatever it is laid in. */
export function Burst({ count = 14, radius = 150, size = 30, only }: { count?: number; radius?: number; size?: number; only?: 'sparkle' }) {
  const t = useClock(1300);
  return <View pointerEvents="none" style={{ position: 'absolute', width: size, height: size }}>
    {Array.from({ length: count }, (_, i) => <Spark key={i} t={t} i={i} count={count} radius={radius} size={size} icon={only ? icons[0]! : icons[i % 4]!} />)}
  </View>;
}
function Spark({ t, i, count, radius, size, icon }: { t: SharedValue<number>; i: number; count: number; radius: number; size: number; icon: number }) {
  const angle = i / count * Math.PI * 2 + (i * 37 % 10) / 30, start = (i * 53 % 14) / 100;
  const style = useAnimatedStyle(() => {
    const p = Math.max(0, Math.min(1, (t.get() - start) / (0.86 - start))), out = 1 - Math.pow(1 - p, 3);
    return { opacity: p === 0 ? 0 : 1 - out, transform: [{ translateX: Math.cos(angle) * radius * out }, { translateY: (Math.sin(angle) * radius - radius * 0.27) * out }, { scale: 0.6 + out * 0.8 }] };
  });
  return <Animated.Image source={icon} style={[{ position: 'absolute', width: size, height: size }, style]} />;
}

/** Two handfuls of paper thrown up from the lower corners: only for the biggest moments. */
export function Confetti({ width, height, count = Platform.OS === 'web' ? 24 : 36 }: { width: number; height: number; count?: number }) {
  const t = useClock(2800, 120);
  return <View pointerEvents="none" style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
    {Array.from({ length: count }, (_, i) => <Paper key={i} t={t} i={i} width={width} height={height} />)}
  </View>;
}
function Paper({ t, i, width, height }: { t: SharedValue<number>; i: number; width: number; height: number }) {
  // Spread by index, not by chance: the same throw every time, nothing to compute while it flies.
  const left = i % 2 === 0, a = (i * 0.618) % 1, b = (i * 0.382 + 0.2) % 1;
  const reach = width * (0.15 + a * 0.75), up = height * (0.55 + b * 0.35), turn = 360 * (1 + a * 2) * (left ? 1 : -1);
  const style = useAnimatedStyle(() => {
    const p = t.get(), rise = Math.sin(Math.min(1, p * 2.2) * Math.PI / 2), fall = Math.max(0, p - 0.3);
    return { opacity: p === 0 ? 0 : p > 0.75 ? (1 - p) * 4 : 1,
      transform: [{ translateX: (left ? 1 : -1) * reach * (1 - Math.pow(1 - p, 2.4)) }, { translateY: -up * rise + height * 1.15 * fall * fall }, { rotate: `${turn * p}deg` }, { rotateX: `${turn * 1.4 * p}deg` }] };
  });
  return <Animated.View style={[{ position: 'absolute', bottom: 40, [left ? 'left' : 'right']: -6, width: 8 + a * 5, height: 12 + b * 5, borderRadius: 2, backgroundColor: paper[i % paper.length] }, style]} />;
}
