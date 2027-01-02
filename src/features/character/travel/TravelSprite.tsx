// The asset pack's player (integration/react-native/TravelSprite.tsx), reading one pose atlas instead of sixteen strips.
import { useEffect, useRef, useState } from 'react';
import { Image, View } from 'react-native';
import { useCalm } from '@/lib/calm';
import { appearanceOf, getAppearance } from './appearance';
import { directions, frameSize, motions, poseCount, type CharacterId, type Direction, type Gender, type Motion } from './motions';
import type { Look } from '../look';

/**
 * One frame of a traveller. idle and walk go round; jump and cheer play once, then it stands idle again.
 * Turning keeps the step it was in, and another `replayKey` plays the same motion again.
 */
export function TravelSprite({ character, gender, direction = 'down', motion = 'idle', size = 96, pace = 1, replayKey = 0, onComplete }: {
  character: CharacterId; gender?: Gender; direction?: Direction; motion?: Motion; size?: number; /** Below 1 is quicker. */ pace?: number;
  replayKey?: string | number; /** After the last frame of jump or cheer. */ onComplete?: () => void;
}) {
  const calm = useCalm();
  const key = `${motion}:${replayKey}:${pace}`;
  const [play, setPlay] = useState<{ key: string; motion: Motion; index: number }>({ key, motion, index: 0 });
  const done = useRef(onComplete);
  useEffect(() => { done.current = onComplete; }, [onComplete]);
  useEffect(() => {
    let now = motion, index = 0;
    let timer: ReturnType<typeof setTimeout>;
    const wait = () => { timer = setTimeout(tick, motions[now].frameMs * (now === 'walk' ? pace : 1)); };
    const tick = () => {
      index += 1;
      if (index >= motions[now].frames.length) {
        index = 0;
        if (!motions[now].loop) { now = 'idle'; done.current?.(); }
      }
      // Less movement: a jump or cheer is one still picture for as long as it lasts.
      if (!calm) setPlay({ key, motion: now, index });
      else if (now !== motion) { setPlay({ key, motion: now, index: 0 }); return; }
      wait();
    };
    if (!calm || !motions[now].loop) wait();
    return () => clearTimeout(timer);
  }, [key, motion, pace, calm]);
  const current = play.key === key ? play : { motion, index: 0 };
  const { frames } = motions[current.motion];
  const [pose, dy] = calm ? [frames[2]![0], 0] : frames[current.index]!;
  const unit = size / frameSize;
  return <View accessible={false} style={{ width: size, height: size, overflow: 'hidden' }}>
    <Image source={getAppearance(character, gender).atlas} resizeMode="stretch" resizeMethod="scale" fadeDuration={0}
      style={{ position: 'absolute', width: size * poseCount, height: size * directions.length, left: -pose * size, top: -directions.indexOf(direction) * size + dy * unit }} />
  </View>;
}

/** The head of the front idle picture, for round faces in lists. */
export function TravelFace({ look, size = 40 }: { look: Look | null | undefined; size?: number }) {
  const { id, gender } = appearanceOf(look);
  const { atlas, top } = getAppearance(id, gender);
  // A square around the head: 92 of the cell's 192 pixels.
  const unit = size / 92, cell = frameSize * unit;
  return <View accessible={false} style={{ width: size, height: size, overflow: 'hidden' }}>
    <Image source={atlas} resizeMode="stretch" resizeMethod="scale" fadeDuration={0}
      style={{ position: 'absolute', width: cell * poseCount, height: cell * directions.length, left: -(96 - 46) * unit, top: -(top - 3) * unit }} />
  </View>;
}
