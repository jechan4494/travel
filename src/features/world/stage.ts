import type { Avatar } from '@/types/adventure';
import { glide, plan, sample, walked, type Journey, type LngLat, type Pose } from './motion';

export type Actor = {
  id: string; name: string; avatar: Avatar; me: boolean;
  point: LngLat; heading: number; pose: Pose;
  /** 'staged' follows a planned journey; 'gps' glides toward live fixes. */
  mode: 'staged' | 'gps' | 'still';
  target?: LngLat; cheerUntil?: number;
};
export type Frame = { actors: Actor[]; route: LngLat[] | null; done: LngLat[] | null; leader: LngLat | null };
type Listener = (frame: Frame) => void;
export type Camera = { center: LngLat; zoom?: number };

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const raf: (cb: () => void) => unknown = typeof requestAnimationFrame === 'function'
  ? cb => requestAnimationFrame(cb) : cb => setTimeout(cb, 16);

/**
 * Owns every character's position. Map layers subscribe and move markers
 * imperatively each frame, so React does not re-render at 60 fps.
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

  frame(): Frame {
    const t = now();
    const progress = this.journey ? sample(this.journey, t) : null;
    const leader = this.travellers[0] ? this.actors.get(this.travellers[0])?.point ?? null
      : [...this.actors.values()].find(a => a.me)?.point ?? null;
    return {
      actors: [...this.actors.values()],
      route: this.journey?.path ?? null,
      done: this.journey && progress ? walked(this.journey.path, this.journey.cumulative, progress.travelled) : null,
      leader,
    };
  }

  subscribe(listener: Listener) {
    this.listeners.add(listener);
    listener(this.frame());
    return () => { this.listeners.delete(listener); };
  }

  /** Keep actors in sync with trip members without moving anyone already placed. */
  cast(members: { id: string; name: string; avatar: Avatar; me: boolean }[], home: LngLat) {
    const ids = new Set(members.map(m => m.id));
    for (const id of [...this.actors.keys()]) if (!ids.has(id)) this.actors.delete(id);
    members.forEach((m, i) => {
      const prior = this.actors.get(m.id);
      if (prior) Object.assign(prior, { name: m.name, avatar: m.avatar, me: m.me });
      else this.actors.set(m.id, { ...m, point: [home[0] + i * 0.00004, home[1]], heading: 90, pose: 'idle', mode: 'still' });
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
    for (const id of ids) {
      const a = this.actors.get(id);
      if (a && a.mode !== 'gps') Object.assign(a, { point, mode: 'still', pose: 'idle' });
    }
    this.emit();
  }

  /** Staged trip along a path. Everyone listed walks together, side by side. */
  travel(ids: string[], path: LngLat[], onArrive?: () => void) {
    if (path.length < 2) return;
    this.journey = plan(path, now());
    this.travellers = ids.filter(id => this.actors.has(id));
    this.arrived = onArrive ?? null;
    for (const id of this.travellers) Object.assign(this.actors.get(id)!, { mode: 'staged' });
    this.start();
  }

  stop() {
    if (!this.journey) return;
    const end = this.journey.path[this.journey.path.length - 1]!;
    for (const id of this.travellers) {
      const a = this.actors.get(id);
      if (a) Object.assign(a, { point: end, pose: 'idle', mode: 'still' });
    }
    this.journey = null;
    this.travellers = [];
    this.arrived = null;
    this.emit();
  }

  /** A live GPS fix (own device or partner broadcast). */
  gps(id: string, point: LngLat) {
    const a = this.actors.get(id);
    if (!a) return;
    if (this.travellers.includes(id)) return;
    a.target = point;
    if (a.mode !== 'gps') { a.mode = 'gps'; if (!a.point[0] && !a.point[1]) a.point = point; }
    this.start();
  }

  /** Stop following GPS for an actor; they stay where they are. */
  release(id: string) {
    const a = this.actors.get(id);
    if (a && a.mode === 'gps') Object.assign(a, { mode: 'still', target: undefined, pose: 'idle' });
    this.emit();
  }

  cheer(ids: string[], ms = 2200) {
    const until = now() + ms;
    for (const id of ids) {
      const a = this.actors.get(id);
      if (a) Object.assign(a, { cheerUntil: until, pose: 'joy' });
    }
    this.start();
  }

  private start() {
    if (this.running) return;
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
      const s = sample(this.journey, t);
      this.travellers.forEach(id => {
        const a = this.actors.get(id)!;
        if (!a) return;
        a.point = s.point;
        if (s.progress < 1) a.heading = s.heading;
        a.pose = s.pose;
      });
      if (s.done) {
        const done = this.arrived;
        this.stop();
        done?.();
      }
      active = true;
    }
    for (const a of this.actors.values()) {
      if (a.mode === 'gps' && a.target) {
        const next = glide(a.point, a.target, dt);
        const moved = Math.abs(next[0] - a.point[0]) + Math.abs(next[1] - a.point[1]) > 2e-7;
        if (moved) {
          const dx = a.target[0] - a.point[0];
          if (Math.abs(dx) > 1e-7) a.heading = dx > 0 ? 90 : 270;
          a.point = next;
          a.pose = 'walk';
          active = true;
        } else if (a.pose === 'walk') a.pose = 'idle';
      }
      if (a.cheerUntil) {
        if (t < a.cheerUntil) { a.pose = 'joy'; active = true; }
        else { a.cheerUntil = undefined; if (a.pose === 'joy') a.pose = 'idle'; }
      }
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
