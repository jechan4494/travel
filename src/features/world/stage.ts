import type { Avatar } from '@/types/adventure';
import type { Action } from './character-anim';
import { along, bearing, glide, metres, plan, sample, walked, type Journey, type LngLat, type Pose } from './motion';
import type { Who } from './sprite-frames';

export type Actor = {
  id: string; name: string; avatar: Avatar; who: Who; me: boolean;
  point: LngLat; heading: number;
  /** What the sprite plays now (derived from movement unless an override is running). */
  action: Action;
  /** 'staged' follows a simulated journey; 'gps' glides toward live fixes. */
  mode: 'staged' | 'gps' | 'still';
  target?: LngLat;
  override?: { action: Action; until: number };
  speech?: { text: string; until: number };
  float?: { text: string; until: number };
};
export type Frame = {
  actors: Actor[]; route: LngLat[] | null; done: LngLat[] | null; leader: LngLat | null;
  destination: LngLat | null; speed: number; simulating: boolean;
};
type Listener = (frame: Frame) => void;
export type Camera = { center: LngLat; zoom?: number };

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const raf: (cb: () => void) => unknown = typeof requestAnimationFrame === 'function'
  ? cb => requestAnimationFrame(cb) : cb => setTimeout(cb, 16);

/** The partner follows a little behind so the pair never moves like one stiff marker... */
export const PARTNER_LAG = 180;
/** ...but never more than a couple of steps behind. */
export const PARTNER_GAP = 8;
const toAction: Record<Pose, Action> = { idle: 'idle', walk: 'walk', run: 'run', arrive: 'jump', joy: 'celebrate' };

/**
 * Owns every character's position and animation state. Map layers subscribe and move
 * markers imperatively each frame, so React does not re-render the map at 60 fps.
 */
export class Stage {
  private actors = new Map<string, Actor>();
  private listeners = new Set<Listener>();
  private cameras = new Set<(camera: Camera) => void>();
  private journey: Journey | null = null;
  private travellers: string[] = [];
  private arrived: (() => void) | null = null;
  private running = false;
  private last = now();
  /** Simulation clock: runs faster than real time when the player speeds travel up. */
  private clock = 0;
  speed = 1;

  frame(): Frame {
    const lead = this.journey ? sample(this.journey, this.clock) : null;
    const leader = this.travellers[0] ? this.actors.get(this.travellers[0])?.point ?? null
      : [...this.actors.values()].find(a => a.me)?.point ?? null;
    const path = this.journey?.path ?? null;
    return {
      actors: [...this.actors.values()],
      route: path,
      done: this.journey && lead ? walked(this.journey.path, this.journey.cumulative, lead.travelled) : null,
      leader,
      destination: path ? path[path.length - 1]! : null,
      speed: this.speed,
      simulating: !!this.journey,
    };
  }

  subscribe(listener: Listener) {
    this.listeners.add(listener);
    listener(this.frame());
    return () => { this.listeners.delete(listener); };
  }

  /** Keep actors in sync with trip members without moving anyone already placed. */
  cast(members: { id: string; name: string; avatar: Avatar; who: Who; me: boolean }[], home: LngLat) {
    const ids = new Set(members.map(m => m.id));
    for (const id of [...this.actors.keys()]) if (!ids.has(id)) this.actors.delete(id);
    members.forEach((m, i) => {
      const prior = this.actors.get(m.id);
      if (prior) Object.assign(prior, { name: m.name, avatar: m.avatar, who: m.who, me: m.me });
      else this.actors.set(m.id, { ...m, point: [home[0] + i * 0.00004, home[1]], heading: 180, action: 'idle', mode: 'still' });
    });
    this.emit();
  }

  /** Ask whichever map is mounted to fly somewhere. */
  look(center: LngLat, zoom?: number) {
    for (const camera of this.cameras) camera({ center, zoom });
  }

  onCamera(listener: (camera: Camera) => void) {
    this.cameras.add(listener);
    return () => { this.cameras.delete(listener); };
  }

  get(id: string) { return this.actors.get(id); }
  get busy() { return !!this.journey; }

  /** Move characters instantly, e.g. after loading the last visited place. */
  place(ids: string[], point: LngLat) {
    ids.forEach((id, i) => {
      const a = this.actors.get(id);
      if (a && a.mode !== 'gps') Object.assign(a, { point: [point[0] + i * 0.00003, point[1]], mode: 'still', action: 'idle', heading: 180 });
    });
    this.emit();
  }

  /** Simulated trip along a path. Everyone listed walks together; partners trail slightly. */
  travel(ids: string[], path: LngLat[], onArrive?: () => void) {
    if (path.length < 2) return;
    this.clock = 0;
    this.journey = plan(path, 0);
    this.travellers = ids.filter(id => this.actors.has(id));
    this.arrived = onArrive ?? null;
    for (const id of this.travellers) Object.assign(this.actors.get(id)!, { mode: 'staged', override: undefined });
    this.start();
  }

  setSpeed(speed: number) {
    this.speed = Math.max(0.5, Math.min(8, speed));
    this.emit();
  }

  /** Jump to the arrival: the travel is skipped but the arrival jump and cheer still play. */
  skip() {
    if (!this.journey) return;
    this.clock = Math.max(this.clock, this.journey.duration + (this.travellers.length - 1) * PARTNER_LAG);
    this.start();
  }

  /** Cancel a simulated trip where it ends, without the arrival callback. */
  stop() {
    if (!this.journey) return;
    const end = this.journey.path[this.journey.path.length - 1]!;
    this.travellers.forEach((id, i) => {
      const a = this.actors.get(id);
      if (a) Object.assign(a, { point: [end[0] + i * 0.00003, end[1]], action: 'idle', mode: 'still', heading: 180 });
    });
    this.journey = null;
    this.travellers = [];
    this.arrived = null;
    this.emit();
  }

  /**
   * A live GPS fix (own device or partner broadcast). Fixes that move less than the
   * reading's own uncertainty are jitter and are ignored; very poor fixes never move
   * the character.
   */
  gps(id: string, point: LngLat, accuracy: number | null = null) {
    const a = this.actors.get(id);
    if (!a || this.travellers.includes(id)) return;
    if (accuracy != null && accuracy > 80 && a.mode === 'gps') return;
    const reference = a.target ?? a.point;
    const deadband = Math.max(4, (accuracy ?? 10) * 0.5);
    if (a.mode === 'gps' && metres(reference, point) < deadband) return;
    a.target = point;
    if (a.mode !== 'gps') a.mode = 'gps';
    this.start();
  }

  /** Stop following GPS for an actor; they stay where they are. */
  release(id: string) {
    const a = this.actors.get(id);
    if (a && a.mode === 'gps') Object.assign(a, { mode: 'still', target: undefined, action: 'idle' });
    this.emit();
  }

  /** Play an action for a while (eat, photo, love, sleep, celebrate...). */
  perform(ids: string[], action: Action, ms = 2400) {
    const until = now() + ms;
    for (const id of ids) {
      const a = this.actors.get(id);
      if (a) a.override = { action, until };
    }
    this.start();
  }

  cheer(ids: string[], ms = 2400) { this.perform(ids, 'celebrate', ms); }

  /** Pixel speech bubble over a character's head. */
  say(id: string, text: string, ms = 2600) {
    const a = this.actors.get(id);
    if (!a) return;
    a.speech = { text, until: now() + ms };
    this.start();
  }

  /** Floating text such as "+30 XP" that rises from a character. */
  pop(id: string, text: string, ms = 1600) {
    const a = this.actors.get(id);
    if (!a) return;
    a.float = { text, until: now() + ms };
    this.start();
  }

  /** Redraw without movement, e.g. when quest markers change. */
  refresh() { this.emit(); }

  private start() {
    if (this.running) { this.emit(); return; }
    this.running = true;
    this.last = now();
    raf(() => this.tick());
  }

  private tick() {
    const t = now();
    const dt = t - this.last;
    this.last = t;
    let active = false;
    if (this.journey) {
      this.clock += dt * this.speed;
      let finished = true;
      const journey = this.journey;
      const lead = sample(journey, this.clock);
      this.travellers.forEach((id, i) => {
        const a = this.actors.get(id);
        if (!a) return;
        const s = sample(journey, this.clock - i * PARTNER_LAG);
        // Trail by a moment, but at most PARTNER_GAP metres per place in the line.
        const distance = Math.max(s.travelled, lead.travelled - PARTNER_GAP * i);
        const spot = i === 0 ? lead : { ...s, ...along(journey.path, journey.cumulative, distance) };
        a.point = spot.point;
        if (s.progress < 1 && s.progress > 0) a.heading = spot.heading;
        a.action = toAction[s.pose];
        finished &&= s.done;
      });
      if (finished) {
        const done = this.arrived;
        this.stop();
        done?.();
      }
      active = true;
    }
    for (const a of this.actors.values()) {
      if (a.mode === 'gps' && a.target) {
        const next = glide(a.point, a.target, dt);
        const step = metres(a.point, next);
        if (step > 0.05) {
          a.heading = bearing(a.point, a.target);
          a.point = next;
          a.action = metres(a.point, a.target) > 60 ? 'run' : 'walk';
          active = true;
        } else if (a.action === 'walk' || a.action === 'run') {
          a.action = 'idle';
          a.heading = 180;
        }
      }
      if (a.override) {
        if (t < a.override.until) { a.action = a.override.action; active = true; }
        else { a.override = undefined; if (a.mode !== 'staged') a.action = 'idle'; }
      }
      if (a.speech) { if (t < a.speech.until) active = true; else a.speech = undefined; }
      if (a.float) { if (t < a.float.until) active = true; else a.float = undefined; }
    }
    this.emit();
    if (active) raf(() => this.tick());
    else this.running = false;
  }

  private emit() {
    const frame = this.frame();
    for (const listener of this.listeners) listener(frame);
  }
}
