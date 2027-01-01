import { useEffect, useId, useMemo, useState } from 'react';
import { Animated, Easing, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { useCalm } from '@/lib/calm';
import { characterSvg, walkCycle, type Pose, type View as Side } from './svg';
import type { Look } from './look';

export type ChibiAction = 'idle' | 'walk' | 'run' | 'jump' | 'celebrate' | 'eat' | 'photo' | 'love' | 'sleep';

/** Starts the gradient ids of one picture: two characters on a page must not share them. */
export function usePictureId() { return 'p' + useId().replace(/[^a-zA-Z0-9]/g, ''); }

const poseOf = (action: ChibiAction): Pose => action === 'jump' ? 'jump' : action === 'celebrate' || action === 'love' ? 'cheer' : 'stand';

/**
 * The soft-toy character, animated: it breathes and blinks while idle, waddles while moving, hops with a squash and a
 * stretch, and throws its arms up to celebrate. Every frame of an action is drawn once and then only shown or hidden,
 * so a phone does not read the picture again on each step.
 */
export function ChibiView({ look, action = 'idle', size = 96, flip = false, shadow = true, view = 'front' }: {
  look: Look | null | undefined; action?: ChibiAction; size?: number; flip?: boolean; shadow?: boolean; view?: Side;
}) {
  const calm = useCalm();
  const id = usePictureId();
  const moving = (action === 'walk' || action === 'run') && !calm;
  const blinks = !moving && !calm && view !== 'back' && poseOf(action) === 'stand';
  const [frame, setFrame] = useState(0);
  const [blink, setBlink] = useState(false);
  useEffect(() => {
    if (!moving) return;
    const timer = setInterval(() => setFrame(f => (f + 1) % walkCycle.length), action === 'run' ? 110 : 170);
    return () => clearInterval(timer);
  }, [moving, action]);
  useEffect(() => {
    if (!blinks) return;
    let timer: ReturnType<typeof setTimeout>;
    const wait = () => { timer = setTimeout(() => { setBlink(true); timer = setTimeout(() => { setBlink(false); wait(); }, 130); }, 2600 + Math.random() * 2600); };
    wait();
    return () => { clearTimeout(timer); setBlink(false); };
  }, [blinks]);
  const pose: Pose = moving ? walkCycle[frame]! : poseOf(action);
  const still = poseOf(action);
  const frames = useMemo(() => {
    const draw = (p: Pose, closed = false) => ({ key: p + (closed ? 'x' : ''), xml: characterSvg(look, { pose: p, view, shadow, blink: closed, id: id + p + (closed ? 'x' : '') }) });
    return moving ? [draw('stepA'), draw('stand'), draw('stepB')] : blinks ? [draw('stand'), draw('stand', true)] : [draw(still)];
  }, [look, view, shadow, id, moving, blinks, still]);
  const shown = moving ? pose : blinks && blink ? 'standx' : still;
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (calm) { t.setValue(0); return; }
    const ms = action === 'jump' ? 280 : moving ? (action === 'run' ? 110 : 170) : action === 'celebrate' ? 300 : 1300;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(t, { toValue: 1, duration: ms, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(t, { toValue: 0, duration: ms, easing: Easing.in(Easing.quad), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [action, moving, calm, t]);
  const hop = action === 'jump' || action === 'celebrate';
  const lift = hop ? -size * 0.1 : moving ? -size * 0.02 : 0;
  const at = (...outputRange: number[]) => t.interpolate({ inputRange: outputRange.length === 3 ? [0, 0.35, 1] : [0, 1], outputRange });
  return (
    <View style={{ width: size, height: size }}>
      <Animated.View style={{ width: size, height: size, transformOrigin: '50% 92%', transform: [
        { translateY: at(0, lift) },
        // Wide on the ground, tall in the air.
        { scaleX: hop ? at(1.06, 0.97, 1) : at(1, moving ? 1 : 1.012) }, { scaleY: hop ? at(0.92, 1.05, 1) : at(1, moving ? 1 : 0.98) },
        { scaleX: flip ? -1 : 1 },
      ] }}>
        {frames.map(f => <View key={f.key} style={{ position: 'absolute', opacity: f.key === shown ? 1 : 0 }}>
          <SvgXml xml={f.xml} width={size} height={size} />
        </View>)}
      </Animated.View>
    </View>
  );
}

/** A still head-and-shoulders picture for lists and chips. */
export function ChibiFace({ look, size = 40 }: { look: Look | null | undefined; size?: number }) {
  const id = usePictureId();
  const xml = useMemo(() => characterSvg(look, { shadow: false, id }).replace('viewBox="0 0 128 128"', 'viewBox="19 -2 90 90"'), [look, id]);
  return <SvgXml xml={xml} width={size} height={size} />;
}
