// How the layered traveller moves. One description for every screen: the web map turns it into CSS keyframes, which the
// browser plays without touching the page, and native screens into native-driver animations.
import type { Layer, View } from './svg';

export type Joint = Layer['joint'] | 'all';
/** Degrees, then a shift, then a length. */
export type Move = { turn: number; y: number; long: number };
export const WALK_MS = 680, RUN_MS = 460;
const still: Move = { turn: 0, y: 0, long: 1 };

/** One joint at `phase` (0 to 1) of a full stride of two steps. `all` is the whole figure, turning on its feet. */
export function stride(joint: Joint, view: View, phase: number, run = false): Move {
  const swing = Math.sin(phase * 2 * Math.PI), pass = Math.cos(phase * 2 * Math.PI), big = run ? 1.35 : 1;
  const up = (x: number) => Math.max(0, x);
  if (view === 'side') switch (joint) {
    // The foot that swings forward is lifted; the other one carries the weight.
    case 'legL': return { turn: 24 * big * swing, y: 0, long: 1 - 0.09 * up(-pass) };
    case 'legR': return { turn: -24 * big * swing, y: 0, long: 1 - 0.09 * up(pass) };
    case 'armL': return { ...still, turn: -20 * big * swing };
    case 'armR': return { ...still, turn: 20 * big * swing };
    case 'head': return { ...still, turn: run ? -3 : 0 };
    case 'all': return { ...still, turn: run ? 5 : 1.5, y: 2.2 * big * swing * swing };
    default: return still;
  }
  switch (joint) {
    case 'legL': return { turn: 0, y: -4 * big * up(swing), long: 1 - 0.08 * up(swing) };
    case 'legR': return { turn: 0, y: -4 * big * up(-swing), long: 1 - 0.08 * up(-swing) };
    case 'armL': return { turn: 5 * big * swing, y: 0, long: 1 - 0.07 * up(-swing) };
    case 'armR': return { turn: 5 * big * swing, y: 0, long: 1 - 0.07 * up(swing) };
    case 'head': return { ...still, turn: -1.2 * swing };
    case 'all': return { ...still, turn: 1.4 * big * swing, y: -1.6 * big * swing * swing };
    default: return still;
  }
}

/** Arms thrown up, in degrees. From the side they reach forward, clear of the face. */
export const raised = (joint: Joint, view: View) => joint === 'armL' ? view === 'side' ? -128 : 148 : joint === 'armR' ? view === 'side' ? -108 : -148 : 0;
