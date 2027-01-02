import { useEffect, useMemo, useState } from 'react';
import { Animated, Easing, Image, Pressable, View } from 'react-native';
import { ChibiView } from '@/features/character/ChibiView';
import type { Look } from '@/features/character/look';
import { TravelSprite } from '@/features/character/travel/TravelSprite';
import { appearanceOf } from '@/features/character/travel/appearance';
import { RUN_PACE, TRAVEL_CELL, directionFor, frameSize, groundAnchor, motionFor } from '@/features/character/travel/motions';
import { clip, rowOf, type Action, type Facing } from './character-anim';
import { sheets, extras } from './sprite-assets';
import { BASELINE, CELL, atlas, type Who } from './sprite-frames';

/** How the soft character is drawn for a direction; left is right mirrored. */
export const viewOf = (facing: Facing) => facing === 'back' ? 'back' as const : facing === 'front' ? 'front' as const : 'side' as const;

const fxIcon = { hearts: extras.heart, zzz: extras.zzz, sparkles: extras.sparkle } as const;

/** Moving offset/scale for the auxiliary motions that stand in for missing frames. */
function useAux(aux: string) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (aux === 'none') { t.setValue(0); return; }
    const ms = aux === 'bob-fast' ? 220 : aux === 'bob' ? 320 : aux === 'hop' ? 380 : 1100;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(t, { toValue: 1, duration: ms, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(t, { toValue: 0, duration: ms, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [aux, t]);
  if (aux === 'bob' || aux === 'bob-fast' || aux === 'hop') {
    const lift = aux === 'hop' ? -10 : aux === 'bob-fast' ? -4 : -3;
    return [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, lift] }) }];
  }
  if (aux === 'float') return [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }) }];
  if (aux === 'breathe') return [{ scaleY: t.interpolate({ inputRange: [0, 1], outputRange: [1, 0.975] }) }];
  return [];
}

function Floater({ icon, delay, scale }: { icon: number; delay: number; scale: number }) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.delay(delay),
      Animated.timing(t, { toValue: 1, duration: 1300, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(t, { toValue: 0, duration: 0, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [t, delay]);
  return <Animated.Image source={icon} style={{ position: 'absolute', width: 22 * scale, height: 22 * scale,
    left: (delay ? 18 : 62) * scale, top: 22 * scale,
    opacity: t.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 0] }),
    transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, -26 * scale] }) }] }} />;
}

/**
 * One character frame cut from the atlas. Frames advance on a timer, so only this small
 * view re-renders; the map underneath never does.
 */
export function CharacterSprite({ look, ...props }: {
  who: Who; action: Action; facing: Facing; scale?: number; onPress?: () => void; shadow?: boolean;
  /** An account character: a ready-drawn traveller, a chibi drawn from parts, or boy/girl from the pixel sheets. */
  look?: Look | null;
}) {
  if (look?.base === 'travel') return <TravelFigure {...props} look={look} />;
  if (look?.base === 'chibi') {
    const body = <ChibiView look={look} action={props.action} size={CELL * (props.scale ?? 0.6)} flip={props.facing === 'left'} view={viewOf(props.facing)}
      shadow={props.shadow ?? true} />;
    return props.onPress ? <Pressable accessibilityRole="button" accessibilityLabel="캐릭터" onPress={props.onPress}>{body}</Pressable> : body;
  }
  return <PixelSprite {...props} who={look?.base === 'boy' || look?.base === 'girl' ? look.base : props.who} />;
}

/** One of the ready-drawn travellers, standing where the other characters stand. */
function TravelFigure({ look, action, facing, scale = 0.6, onPress, shadow = true }: {
  look: Look; action: Action; facing: Facing; scale?: number; onPress?: () => void; shadow?: boolean;
}) {
  const { id, gender } = appearanceOf(look);
  const size = CELL * scale, { fx } = clip('boy', action, facing);
  const body = <View style={{ width: size, height: size }}>
    {shadow && <View style={{ position: 'absolute', left: size * 0.3, width: size * 0.4, height: size * 0.07,
      top: (BASELINE - 7) * scale, borderRadius: size, backgroundColor: 'rgba(37,51,46,0.16)' }} />}
    <View style={{ position: 'absolute', left: (CELL - TRAVEL_CELL) / 2 * scale, top: (BASELINE - groundAnchor.y / frameSize * TRAVEL_CELL) * scale }}>
      <TravelSprite character={id} gender={gender} direction={directionFor(facing)} motion={motionFor(action)} size={TRAVEL_CELL * scale}
        pace={action === 'run' ? RUN_PACE : 1} replayKey={action} />
    </View>
    {fx !== 'none' && <>
      <Floater icon={fxIcon[fx]} delay={0} scale={scale} />
      <Floater icon={fxIcon[fx]} delay={600} scale={scale} />
    </>}
  </View>;
  return onPress ? <Pressable accessibilityRole="button" accessibilityLabel="캐릭터" onPress={onPress}>{body}</Pressable> : body;
}

function PixelSprite({ who, action, facing, scale = 0.6, onPress, shadow = true }: {
  who: Who; action: Action; facing: Facing; scale?: number; onPress?: () => void; shadow?: boolean;
}) {
  const c = useMemo(() => clip(who, action, facing), [who, action, facing]);
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    setFrame(0); // eslint-disable-line react-hooks/set-state-in-effect -- restart the clip when it changes
    if (c.count <= 1) return;
    const timer = setInterval(() => setFrame(f => (c.loop ? (f + 1) % c.count : Math.min(f + 1, c.count - 1))), 1000 / c.fps);
    return () => clearInterval(timer);
  }, [c]);
  const transform = useAux(c.aux);
  const [width, height] = atlas[who]._size;
  const row = rowOf(who, c.row).row;
  const size = CELL * scale;
  const body = (
    <View style={{ width: size, height: size }}>
      {shadow && <View style={{ position: 'absolute', left: size * 0.3, width: size * 0.4, height: size * 0.07,
        top: (BASELINE - 4) * scale, borderRadius: size, backgroundColor: 'rgba(37,51,46,0.16)' }} />}
      <Animated.View style={{ width: size, height: size, overflow: 'hidden', transform: [...transform, { scaleX: c.flip ? -1 : 1 }] }}>
        <Image source={sheets[who]} resizeMode="stretch" fadeDuration={0}
          style={{ position: 'absolute', width: width * scale, height: height * scale,
            left: -frame * CELL * scale, top: -row * CELL * scale }} />
      </Animated.View>
      {c.fx !== 'none' && <>
        <Floater icon={fxIcon[c.fx]} delay={0} scale={scale} />
        <Floater icon={fxIcon[c.fx]} delay={600} scale={scale} />
      </>}
    </View>
  );
  return onPress ? <Pressable accessibilityRole="button" accessibilityLabel="캐릭터"
    onPress={onPress}>{body}</Pressable> : body;
}
