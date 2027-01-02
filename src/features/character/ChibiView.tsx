import { useEffect, useMemo, useState } from 'react';
import { Animated, Easing, Platform, View, type ViewStyle } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { useCalm } from '@/lib/calm';
import { RUN_MS, WALK_MS, raised, stride, type Joint } from './move';
import { characterLayers, characterSvg, layerSvg, shadowSvg, type View as Side } from './svg';
import type { Look } from './look';

export type ChibiAction = 'idle' | 'walk' | 'run' | 'jump' | 'celebrate' | 'eat' | 'photo' | 'love' | 'sleep';

const CANVAS = 128;
/** In a browser a loop of one timing marked for the native driver plays once and stops, so there it is not marked. */
const native = Platform.OS !== 'web';
const moments = Array.from({ length: 17 }, (_, i) => i / 16);
const deg = { inputRange: [-720, 720], outputRange: ['-720deg', '720deg'] };
const shadow = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">${shadowSvg()}</svg>`;

/**
 * The traveller, animated. Each limb is one picture that is drawn once and then only turned by the native driver, so
 * walking is a continuous movement instead of a few frames, and one action melts into the next.
 */
export function ChibiView({ look, action = 'idle', size = 96, flip = false, shadow: grounded = true, view = 'front' }: {
  look: Look | null | undefined; action?: ChibiAction; size?: number; flip?: boolean; shadow?: boolean; view?: Side;
}) {
  const calm = useCalm();
  const moving = !calm && (action === 'walk' || action === 'run'), run = action === 'run';
  const up = action === 'jump' || action === 'celebrate' || action === 'love';
  const cheer = action === 'celebrate' || action === 'love';
  /** phase: where in the stride; beat: breathing, or one hop; going, high: how much of the walk and of the raised arms shows. */
  const [v] = useState(() => ({ phase: new Animated.Value(0), beat: new Animated.Value(0), going: new Animated.Value(0), high: new Animated.Value(0), lid: new Animated.Value(1) }));

  useEffect(() => {
    if (calm) { v.going.setValue(0); v.high.setValue(up ? 1 : 0); return; }
    const blend = Animated.parallel([[v.going, moving] as const, [v.high, up] as const].map(([value, on]) =>
      Animated.timing(value, { toValue: on ? 1 : 0, duration: 200, easing: Easing.out(Easing.quad), useNativeDriver: true })));
    blend.start();
    return () => blend.stop();
  }, [calm, moving, up, v]);
  useEffect(() => {
    if (!moving) return;
    v.phase.setValue(0);
    const loop = Animated.loop(Animated.timing(v.phase, { toValue: 1, duration: run ? RUN_MS : WALK_MS, easing: Easing.linear, useNativeDriver: native }));
    loop.start();
    return () => loop.stop();
  }, [moving, run, v]);
  useEffect(() => {
    if (calm) { v.beat.setValue(0); return; }
    const ms = up ? 320 : 1600;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(v.beat, { toValue: 1, duration: ms, easing: up ? Easing.out(Easing.quad) : Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(v.beat, { toValue: 0, duration: ms, easing: up ? Easing.in(Easing.quad) : Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [calm, up, v]);
  useEffect(() => {
    if (calm || view === 'back') return;
    let timer: ReturnType<typeof setTimeout>;
    const wait = () => { timer = setTimeout(() => {
      Animated.sequence([Animated.timing(v.lid, { toValue: 0.08, duration: 70, useNativeDriver: true }), Animated.timing(v.lid, { toValue: 1, duration: 90, useNativeDriver: true })]).start();
      wait();
    }, 2800 + Math.random() * 2800); };
    wait();
    return () => { clearTimeout(timer); v.lid.setValue(1); };
  }, [calm, view, v]);

  const layers = useMemo(() => characterLayers(look, view, { up: up && view === 'front', cheer }).map((layer, i) => ({ ...layer, key: layer.part + (layer.part === 'head' && !layer.face ? 'Fall' : '') || String(i), xml: layerSvg(layer) })),
    [look, view, up, cheer]);
  const k = size / CANVAS;
  const moves = useMemo(() => {
    const along = (joint: Joint, of: 'turn' | 'y' | 'long', from: number) => Animated.multiply(v.going, v.phase.interpolate({ inputRange: moments, outputRange: moments.map(p => stride(joint, view, p, run)[of] - from) }));
    const limb = (joint: Joint): ViewStyle['transform'] => {
      const lifted = Animated.multiply(v.high, v.beat.interpolate({ inputRange: [0, 1], outputRange: [raised(joint, view) * 0.86, raised(joint, view)] }));
      return [{ translateY: Animated.multiply(along(joint, 'y', 0), k) }, { rotate: Animated.add(along(joint, 'turn', 0), lifted).interpolate(deg) },
        { scaleY: Animated.add(along(joint, 'long', 1), 1) }] as unknown as ViewStyle['transform'];
    };
    const hop = (rest: number, top: number) => Animated.multiply(v.high, v.beat.interpolate({ inputRange: [0, 0.3, 1], outputRange: [rest, 0, top] }));
    const breath = Animated.multiply(Animated.subtract(1, v.high), v.beat.interpolate({ inputRange: [0, 1], outputRange: [0, -0.014] }));
    return { limb, all: [{ translateY: Animated.add(Animated.multiply(along('all', 'y', 0), k), Animated.multiply(hop(0, -11), k)) },
      { rotate: along('all', 'turn', 0).interpolate(deg) }, { scaleX: Animated.add(hop(0.03, -0.01), 1) },
      { scaleY: Animated.add(Animated.add(hop(-0.05, 0.015), breath), 1) }] as unknown as ViewStyle['transform'] };
  }, [v, view, run, k]);
  const origin = ([x, y]: readonly [number, number]) => [x * k, y * k, 0];
  const box = { position: 'absolute', left: 0, top: 0, width: size, height: size } as const;
  return (
    <View style={{ width: size, height: size }}>
      {grounded && <View style={box}><SvgXml xml={shadow} width={size} height={size} /></View>}
      <View style={{ width: size, height: size, transform: [{ scaleX: flip ? -1 : 1 }] }}>
        <Animated.View style={[box, { transformOrigin: origin([64, 118]), transform: moves.all }]}>
          {layers.map(layer => {
            const art = <SvgXml xml={layer.xml} width={size} height={size} />;
            if (layer.joint === 'body') return <View key={layer.key} style={box}>{art}</View>;
            return <Animated.View key={layer.key} style={[box, { transformOrigin: origin(layer.part === 'eyes' ? layer.neck : layer.pivot), transform: moves.limb(layer.joint) }]}>
              {layer.part === 'eyes' ? <Animated.View style={[box, { transformOrigin: origin(layer.pivot), transform: [{ scaleY: v.lid }] }]}>{art}</Animated.View> : art}
            </Animated.View>;
          })}
        </Animated.View>
      </View>
    </View>
  );
}

/** A still head-and-shoulders picture for lists and chips. */
export function ChibiFace({ look, size = 40 }: { look: Look | null | undefined; size?: number }) {
  const xml = useMemo(() => characterSvg(look, { shadow: false }).replace('viewBox="0 0 128 128"', 'viewBox="29 1 70 70"'), [look]);
  return <SvgXml xml={xml} width={size} height={size} />;
}
