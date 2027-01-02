import type { Avatar } from '@/types/adventure';
import type { Action } from './character-anim';
import { along, bearing, glide, metres, plan, sample, walked, type Journey, type LngLat, type Pose } from './motion';
import type { Who } from './sprite-frames';

export type Actor = {
  id: string; name: string; avatar: Avatar; who: Who; me: boolean;
  point: LngLat; heading: number;
  /** What the sprite plays now (derived from movement unless an override is running). */
  action: Action;
  /**
   * 'staged' follows a simulated journey; 'gps' glides toward live fixes; 'follow' walks
   * beside me while my GPS is on and this partner is not sharing their own location.
   */
  mode: 'staged' | 'gps' | 'still' | 'follow';
  /** A partner whose shared location went quiet: drawn faded where they were last seen. */
  stale?: boolean;
  target?: LngLat;
  override?: { action: Action; until: number };
  speech?: { text: string; until: number };
  float?: { text: string; until: number };
  /** How a live character is moving now (degrees per ms), and the fix it is walking to. */
  velocity?: LngLat; aimed?: LngLat; aimedAt?: number; pace?: number;
};
export type Frame = {
  actors: Actor[]; route: LngLat[] | null; done: LngLat[] | null; leader: LngLat | null;
  destination: LngLat | null; speed: number; simulating: boolean;
  /** Route to the chosen destination before anyone walks it (road route or straight plan line). */
  guide: LngLat[] | null;
  /** Where my real GPS fixes have been this session. Never mixed with planned or simulated lines. */
  trail: LngLat[];
  paused: boolean;
  /** Places that sparkle for a moment because something just happened there. */
  sparks: Spark[];
};
export type Spark = { id: number; point: LngLat };
type Listener = (frame: Frame) => void;
/** lift: a half-open sheet covers the lower part of the map, so show the point above it. */
export type Camera = { center: LngLat; zoom?: number; lift?: boolean };

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const raf: (cb: () => void) => unknown = typeof requestAnimationFrame === 'function'
  ? cb => requestAnimationFrame(cb) : cb => setTimeout(cb, 16);

/** The partner follows a little behind so the pair never moves like one stiff marker... */
export const PARTNER_LAG = 180;
/** ...but never more than a couple of steps behind. */
export const PARTNER_GAP = 8;
/** A follower keeps this far behind me; the map then draws the pair side by side. */
export const FOLLOW_GAP = 2.5;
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
  private cancelled: (() => void) | null = null;
  private running = false;
  private last = now();
  /** Simulation clock: runs faster than real time when the player speeds travel up. */
  private clock = 0;
  private guidePath: LngLat[] | null = null;
  private trailPoints: LngLat[] = [];
  private pausedNow = false;
  private sparkling: Spark[] = [];
  private sparkId = 0;
  /** My last walking direction, so a follower does not swap sides when I stop. */
  private leadHeading = 180;
  speed = 1;
  /** System "reduce motion": journeys jump to the arrival instead of walking. */
  reduced = false;
  setReduced(on: boolean) { this.reduced = on; }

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
      guide: this.guidePath,
      trail: this.trailPoints,
      paused: this.pausedNow,
      sparks: this.sparkling,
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
  look(center: LngLat, zoom?: number, lift?: boolean) {
    for (const camera of this.cameras) camera({ center, zoom, lift });
  }

  onCamera(listener: (camera: Camera) => void) {
    this.cameras.add(listener);
    return () => { this.cameras.delete(listener); };
  }

  get(id: string) { return this.actors.get(id); }

  /**
   * Where I really am, while GPS tells; else null. Without it my character only waits somewhere on the trip (the city
   * centre, a saved place), and a distance from there would be made up: every "how far from me" asks this.
   */
  here(): LngLat | null {
    for (const a of this.actors.values()) if (a.me) return a.mode === 'gps' ? a.target ?? a.point : null;
    return null;
  }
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
  travel(ids: string[], path: LngLat[], onArrive?: () => void, onCancel?: () => void) {
    if (path.length < 2) return;
    const prior = this.cancelled;
    this.cancelled = null;
    prior?.();
    this.cancelled = onCancel ?? null;
    this.clock = 0;
    this.journey = plan(path, 0);
    this.travellers = ids.filter(id => this.actors.has(id));
    this.arrived = onArrive ?? null;
    for (const id of this.travellers) Object.assign(this.actors.get(id)!, { mode: 'staged', override: undefined });
    this.pausedNow = false;
    if (this.reduced) this.clock = this.journey.duration + (this.travellers.length - 1) * PARTNER_LAG;
    this.start();
  }

  /** Show (or clear) the way to a destination without moving anyone. */
  guide(path: LngLat[] | null) {
    this.guidePath = path && path.length > 1 ? path : null;
    this.emit();
  }

  pause() { if (this.journey && !this.pausedNow) { this.pausedNow = true; this.emit(); } }
  resume() { if (this.pausedNow) { this.pausedNow = false; this.start(); } }

  clearTrail() { this.trailPoints = []; this.emit(); }
  /** Start from my recorded route (server, oldest first) when it is longer than what this session walked. */
  seedTrail(points: LngLat[]) {
    if (points.length <= this.trailPoints.length) return;
    this.trailPoints = points.slice(-2000);
    this.emit();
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
    const cancel = this.cancelled;
    this.cancelled = null;
    this.finish();
    cancel?.();
  }

  private finish() {
    if (!this.journey) return;
    const end = this.journey.path[this.journey.path.length - 1]!;
    this.travellers.forEach((id, i) => {
      const a = this.actors.get(id);
      if (a) Object.assign(a, { point: [end[0] + i * 0.00003, end[1]], action: 'idle', mode: 'still', heading: 180 });
    });
    this.journey = null;
    this.travellers = [];
    this.arrived = null;
    this.pausedNow = false;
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
    // My own reliable fixes leave a trail (about every 8 m, at most 2000 points).
    if (a.me && (accuracy == null || accuracy <= 50)) {
      const last = this.trailPoints[this.trailPoints.length - 1];
      if (!last || metres(last, point) >= 8) {
        this.trailPoints = [...this.trailPoints.slice(-1999), point];
      }
    }
    if (a.stale) { a.stale = false; this.emit(); }
    const reference = a.target ?? a.point;
    const deadband = Math.max(4, (accuracy ?? 10) * 0.5);
    if (a.mode === 'gps' && metres(reference, point) < deadband) return;
    a.target = point;
    if (a.mode !== 'gps') a.mode = 'gps';
    this.start();
  }

  /**
   * Partners who are not sharing their own location walk beside me. Anyone with live
   * fixes, on a staged journey, or marked stale keeps their own position.
   */
  follow() {
    let changed = false;
    for (const a of this.actors.values()) {
      if (a.me || a.stale || a.mode === 'gps' || a.mode === 'follow' || this.travellers.includes(a.id)) continue;
      Object.assign(a, { mode: 'follow', target: undefined, velocity: undefined, aimed: undefined });
      changed = true;
    }
    if (changed) this.start();
  }

  /** My GPS is off: followers stop where they are. */
  unfollow() {
    for (const a of this.actors.values()) if (a.mode === 'follow') Object.assign(a, { mode: 'still', action: 'idle', heading: 180 });
    this.emit();
  }

  /** A partner's shared location went quiet: keep them where last seen, faded. */
  lost(id: string) {
    const a = this.actors.get(id);
    if (!a || a.me || (a.stale && a.mode === 'still')) return;
    Object.assign(a, { mode: 'still', target: undefined, velocity: undefined, aimed: undefined, action: 'idle', stale: true });
    this.emit();
  }

  /** Where they are is known again (or no longer matters, as in planning): show them normally. */
  revive(id: string) {
    const a = this.actors.get(id);
    if (!a || !a.stale) return;
    a.stale = false;
    this.emit();
  }

  /** Stop following GPS for an actor; they stay where they are. */
  release(id: string) {
    const a = this.actors.get(id);
    if (a && a.mode === 'gps') Object.assign(a, { mode: 'still', target: undefined, velocity: undefined, aimed: undefined, action: 'idle' });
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

  /** A few sparkles over a place on the map. The map only hears of it when it starts and ends. */
  spark(point: LngLat, ms = 2600) {
    const spark = { id: ++this.sparkId, point };
    // Three at once are plenty.
    this.sparkling = [...this.sparkling.slice(-2), spark];
    this.emit();
    setTimeout(() => { this.sparkling = this.sparkling.filter(s => s !== spark); this.emit(); }, ms);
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
    if (this.journey && this.pausedNow) {
      // Paused replay: hold everyone where they are; resume() restarts the loop.
    } else if (this.journey) {
      this.clock += dt * (this.reduced ? 1000 : this.speed);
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
        a.point = spot.point; a.velocity = undefined;
        if (s.progress < 1 && s.progress > 0) a.heading = spot.heading;
        a.action = toAction[s.pose];
        finished &&= s.done;
      });
      if (finished) {
        const done = this.arrived;
        this.cancelled = null;
        this.finish();
        done?.();
      }
      active = true;
    }
    const me = [...this.actors.values()].find(a => a.me);
    for (const a of this.actors.values()) {
      if (a.mode === 'follow' && me) {
        // A couple of steps behind me along my walking direction; the map draws us side by side.
        const back = (this.leadHeading + 180) * Math.PI / 180;
        const lat = me.point[1] * Math.PI / 180;
        a.target = [me.point[0] + Math.sin(back) * FOLLOW_GAP / (111320 * Math.cos(lat)),
          me.point[1] + Math.cos(back) * FOLLOW_GAP / 111320];
      }
      if ((a.mode === 'gps' || a.mode === 'follow') && a.target) {
        // Fixes that come slowly are walked slowly, so the character is still on its way when the next one arrives.
        if (!a.aimed || a.mode === 'gps' && metres(a.aimed, a.target) > 0.5) {
          a.pace = Math.min(2000, Math.max(500, a.aimed && a.aimedAt ? (t - a.aimedAt) * 0.6 : 600));
          a.aimed = a.target; a.aimedAt = t;
        }
        const next = glide(a.point, a.target, dt, a.mode === 'follow' ? 750 : a.pace, a.velocity);
        const left = metres(a.point, a.target), pace = dt > 0 ? metres(a.point, next.point) / dt * 1000 : 0;
        // Judged by speed, never by the length of one step: on a fast screen every step is tiny.
        if (left > 0.4 || (pace > 0.3 && left > 0.1)) {
          if (pace > 0.2) a.heading = bearing(a.point, next.point);
          a.point = next.point; a.velocity = next.velocity;
          a.action = left > 60 ? 'run' : 'walk';
          if (a.me) this.leadHeading = a.heading;
          active = true;
        } else if (a.action === 'walk' || a.action === 'run') {
          a.velocity = undefined;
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
