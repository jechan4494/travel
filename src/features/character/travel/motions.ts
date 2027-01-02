// How the ready-drawn travellers move: the asset pack's own timing, as poses of one atlas. No imports, so Node tests load it.
// The pack's motion strips are exactly these poses in this order, lifted by these pixels; scripts/characters/import_pack.py
// checks all 640 of them against the same table.

export type CharacterId = 'luka' | 'momo' | 'noa' | 'rat' | 'ox' | 'tiger' | 'coco' | 'draco' | 'snake' | 'horse' | 'sheep'
  | 'monkey' | 'rooster' | 'dog' | 'pig' | 'popo' | 'pin' | 'bami' | 'lulu' | 'moru';
export type Gender = 'male' | 'female';
export type Direction = 'down' | 'right' | 'up' | 'left';
export type Motion = 'idle' | 'walk' | 'jump' | 'cheer';

/** One cell of the atlas, and where the feet stand in it. */
export const frameSize = 192;
export const groundAnchor = { x: 96, y: 169 } as const;
/** Atlas rows, top to bottom. */
export const directions: Direction[] = ['down', 'right', 'up', 'left'];
/** Atlas columns: idle, walk_a, walk_b, jump, cheer. */
export const poseCount = 5;

/** Each frame: [atlas column, pixels moved down]. The lift of a jump is in the frames; nothing else may add one. */
export const motions: Record<Motion, { frames: [pose: number, dy: number][]; frameMs: number; loop: boolean }> = {
  idle: { frames: [[0, 0], [0, -1], [0, -2], [0, -1]], frameMs: 240, loop: true },
  walk: { frames: [[0, 0], [1, 0], [0, 0], [2, 0]], frameMs: 125, loop: true },
  jump: { frames: [[0, 0], [3, -8], [3, -16], [3, -8], [0, 0]], frameMs: 100, loop: false },
  cheer: { frames: [[0, 0], [4, -2], [4, -5], [4, -2], [0, 0]], frameMs: 150, loop: false },
};
/** Running is walking with quicker steps: the pack draws no run. */
export const RUN_PACE = 0.66;

export const motionFor = (action: string): Motion => action === 'walk' || action === 'run' ? 'walk' : action === 'jump' ? 'jump'
  : action === 'celebrate' || action === 'love' ? 'cheer' : 'idle';
export const directionFor = (facing: 'front' | 'back' | 'left' | 'right'): Direction => facing === 'front' ? 'down' : facing === 'back' ? 'up' : facing;

/** A traveller's cell among the app's 128-pixel characters: this big, with its feet on their ground line. */
export const TRAVEL_CELL = 140;
