import { useEffect, useMemo, useState } from 'react';
import { Animated, Easing, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { characterSvg, walkCycle, type Pose } from './svg';
import type { Look } from './look';

export type ChibiAction = 'idle' | 'walk' | 'run' | 'jump' | 'celebrate' | 'eat' | 'photo' | 'love' | 'sleep';

/**
 * The layered character, animated: breathing while idle, a four-frame walk cycle with a bob while moving,
 * a hop on jump and raised arms on celebrate. Frames swap on a timer, so only this view re-renders.
 */
export function ChibiView({ look, action = 'idle', size = 96, flip = false, shadow = true }: {
  look: Look | null | undefined; action?: ChibiAction; size?: number; flip?: boolean; shadow?: boolean;
}) {
  const moving = action === 'walk' || action === 'run';
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    if (!moving) return;
    const timer = setInterval(() => setFrame(f => (f + 1) % walkCycle.length), action === 'run' ? 110 : 170);
    return () => clearInterval(timer);
  }, [moving, action]);
  const pose: Pose = moving ? walkCycle[frame]! : action === 'jump' ? 'jump' : action === 'celebrate' || action === 'love' ? 'cheer' : 'stand';
  const xml = useMemo(() => characterSvg(look, { pose, shadow }), [look, pose, shadow]);
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const ms = action === 'jump' ? 260 : moving ? 170 : action === 'celebrate' ? 300 : 1200;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(t, { toValue: 1, duration: ms, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(t, { toValue: 0, duration: ms, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [action, moving, t]);
  const lift = action === 'jump' || action === 'celebrate' ? -size * 0.08 : moving ? -size * 0.02 : 0;
  const transform = [
    { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, lift] }) },
    ...(moving || lift ? [] : [{ scaleY: t.interpolate({ inputRange: [0, 1], outputRange: [1, 0.985] }) }]),
    { scaleX: flip ? -1 : 1 },
  ];
  return (
    <View style={{ width: size, height: size }}>
      <Animated.View style={{ width: size, height: size, transform }}>
        <SvgXml xml={xml} width={size} height={size} />
      </Animated.View>
    </View>
  );
}

/** A still head-and-shoulders picture for lists and chips. */
export function ChibiFace({ look, size = 40 }: { look: Look | null | undefined; size?: number }) {
  const xml = useMemo(() => characterSvg(look, { shadow: false }).replace('viewBox="0 0 128 128"', 'viewBox="24 2 80 80"'), [look]);
  return <SvgXml xml={xml} width={size} height={size} />;
}
