// Which frames to play for an action and facing. Pure data, no React, so Node tests load it.
// Rule: use frames that exist in the couple's sprite sheets. Where a sheet has no frames for
// an action or direction, use a mirrored frame or an existing still with a gentle auxiliary
// motion (bob, breathe, float) and an effect icon, and list the art that would replace it.
import { atlas, type Who } from './sprite-frames';

export type Action = 'idle' | 'walk' | 'run' | 'jump' | 'celebrate' | 'eat' | 'photo' | 'love' | 'sleep';
export type Facing = 'front' | 'back' | 'left' | 'right';
export type Aux = 'none' | 'breathe' | 'bob' | 'bob-fast' | 'float' | 'hop';
export type Fx = 'none' | 'hearts' | 'zzz' | 'sparkles';
export type Clip = {
  row: string; count: number; fps: number; loop: boolean;
  flip: boolean; aux: Aux; fx: Fx;
  /** 'sheet' = drawn frames for this exact action and facing; otherwise how it was substituted. */
  source: 'sheet' | 'mirrored' | 'still+motion' | 'other-character-pose';
};

export const actions: Action[] = ['idle', 'walk', 'run', 'jump', 'celebrate', 'eat', 'photo', 'love', 'sleep'];
export const facings: Facing[] = ['front', 'back', 'left', 'right'];

/** Row index and frame count of a named row in a character's atlas. */
export function rowOf(who: Who, row: string): { row: number; count: number } {
  const entry = (atlas[who] as unknown as Record<string, { row: number; count: number } | undefined>)[row];
  return row !== '_size' && entry ? entry : { row: 0, count: 1 };
}
const has = (who: Who, row: string) => row !== '_size' && row in atlas[who];
const count = (who: Who, row: string) => rowOf(who, row).count;

function make(who: Who, row: string, fps: number, loop: boolean, extra: Partial<Clip> = {}): Clip {
  return { row, count: count(who, row), fps, loop, flip: false, aux: 'none', fx: 'none', source: 'sheet', ...extra };
}

/** Standing still toward a direction: the sheets draw one still per direction. */
function still(who: Who, facing: Facing, aux: Aux, extra: Partial<Clip> = {}): Clip {
  return make(who, facing, 1, true, { aux, source: 'still+motion', ...extra });
}

export function clip(who: Who, action: Action, facing: Facing): Clip {
  const sideways = facing === 'left' || facing === 'right';
  // Walk, run and jump rows are drawn facing right; left mirrors them.
  const flip = facing === 'left';
  switch (action) {
    case 'idle':
      // The idle row breathes facing the viewer; other directions hold their still.
      return facing === 'front' ? make(who, 'idle', 4, true) : still(who, facing, 'breathe', { source: 'sheet' });
    case 'walk':
      return sideways ? make(who, 'walk', 8, true, { flip, source: flip ? 'mirrored' : 'sheet' }) : still(who, facing, 'bob');
    case 'run':
      return sideways ? make(who, 'run', 11, true, { flip, source: flip ? 'mirrored' : 'sheet' }) : still(who, facing, 'bob-fast');
    case 'jump':
      // Jump frames are side views; front and back reuse them as drawn.
      return make(who, 'jump', 7, false, { flip, source: facing === 'right' ? 'sheet' : 'mirrored' });
    case 'celebrate':
      return make(who, 'cheer', 6, true, { fx: 'sparkles' });
    case 'eat':
      return make(who, 'eat', 4, true);
    case 'photo':
      return make(who, 'photo', 4, true, { fx: 'sparkles' });
    case 'love':
      // Only the girl's sheet has a "heart" pose; the boy shows hearts over his idle loop.
      return has(who, 'heart') ? make(who, 'heart', 1, true, { aux: 'float', fx: 'hearts' })
        : make(who, 'idle', 4, true, { fx: 'hearts', source: 'other-character-pose' });
    case 'sleep':
      // Only the boy's sheet has a resting pose ("tired", sitting).
      return has(who, 'tired') ? make(who, 'tired', 1, true, { aux: 'breathe', fx: 'zzz' })
        : make(who, 'front', 1, true, { aux: 'breathe', fx: 'zzz', source: 'other-character-pose' });
  }
}

/**
 * Screen facing from a compass heading and the map's rotation. Moving up the screen
 * shows the back, down shows the front.
 */
export function facingFor(heading: number, mapBearing = 0, was?: Facing): Facing {
  const h = (((heading - mapBearing) % 360) + 360) % 360;
  // On a diagonal street the heading wavers around the border of two pictures: keep the one shown until it is clearly the other.
  if (was) {
    const middle = { back: 0, right: 90, front: 180, left: 270 }[was], off = Math.abs(((h - middle + 540) % 360) - 180);
    if (off < 57) return was;
  }
  if (h >= 315 || h < 45) return 'back';
  if (h < 135) return 'right';
  if (h < 225) return 'front';
  return 'left';
}

/** Art the sheets do not contain. Everything here is currently substituted. */
export const missingArt = [
  { who: 'both', what: '정면·후면 걷기/달리기 프레임 (4~8장)', now: '정면/후면 정지 스프라이트 + 상하 흔들림' },
  { who: 'both', what: '좌·우 대기 프레임 (호흡 2~4장)', now: '방향별 정지 스프라이트 + 숨쉬기 스케일' },
  { who: 'both', what: '정면·후면 점프 프레임', now: '측면 점프 프레임 재사용' },
  { who: 'both', what: '먹기·사진·환호의 방향별 프레임', now: '정면 3장만 사용(방향 무시)' },
  { who: 'boy', what: '하트(좋아함) 포즈', now: '대기 루프 + 하트 이펙트' },
  { who: 'girl', what: '휴식/졸기 포즈', now: '정면 정지 + 숨쉬기 + Zzz 이펙트' },
  { who: 'both', what: '휴식 연속 프레임 (현재 1장)', now: '정지 1장 + 숨쉬기' },
  { who: 'both', what: '사진·먹기·환호 4번째 프레임 (시트 라벨은 4F, 실제 3장)', now: '3장 반복' },
] as const;
