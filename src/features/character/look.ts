// A person's character: one look per account, shown the same on everyone's map. No value imports outside
// this folder, so Node tests load it.
import { accents, catalog, slots, type Slot } from './catalog';

/** base 'boy' / 'girl' are the two pixel-art presets; 'chibi' is the layered character built from parts. */
export type Look = { base: 'chibi' | 'boy' | 'girl'; accent?: string } & Partial<Record<Exclude<Slot, 'base'>, string>>;
export type Chibi = Required<Omit<Look, 'base'>> & { base: 'chibi' };

export const defaultLook: Chibi = {
  base: 'chibi', hair: 'short', hairColor: 'brown', skin: 'light', face: 'smile', top: 'tee', topColor: 'mint',
  bottom: 'pants', bottomColor: 'navy', shoes: 'sneakers', hat: 'none', accessory: 'none', bag: 'none', accent: accents[0]!,
};
/** Neutral starting point for someone with no saved look yet. Not tied to gender. */
export const blank: Look = { base: 'chibi' };

const HEX = /^#[0-9A-Fa-f]{6}$/;

/** Fills every slot, dropping anything unknown (an older or newer catalogue never breaks drawing). */
export function complete(look: Look | null | undefined): Chibi {
  const out: Record<string, string> = { ...defaultLook };
  if (!look) return out as Chibi;
  for (const slot of slots) {
    if (slot === 'base') continue;
    const id = look[slot];
    if (id && catalog[slot].some(p => p.id === id)) out[slot] = id;
  }
  if (look.accent && HEX.test(look.accent)) out.accent = look.accent;
  return out as Chibi;
}

/** Only known keys and ids, ready to save. */
export function clean(look: Look): Look {
  const out: Record<string, string> = { base: look.base === 'boy' || look.base === 'girl' ? look.base : 'chibi' };
  for (const slot of slots) {
    if (slot === 'base') continue;
    const id = look[slot];
    if (id && catalog[slot].some(p => p.id === id)) out[slot] = id;
  }
  if (look.accent && HEX.test(look.accent)) out.accent = look.accent;
  return out as Look;
}

/** A random outfit; keeps base, skin and hair unless `all`. */
export function randomLook(current: Look, random: () => number = Math.random, all = false): Look {
  const pick = (slot: Slot) => catalog[slot][Math.floor(random() * catalog[slot].length)]!.id;
  const keep = complete(current);
  const next: Record<string, string> = { ...keep };
  const outfit: Slot[] = ['face', 'top', 'topColor', 'bottom', 'bottomColor', 'shoes', 'hat', 'accessory', 'bag'];
  for (const slot of all ? slots.filter(s => s !== 'base') : outfit) next[slot] = pick(slot);
  // Hats are fun but not on everyone: half the time none.
  if (random() < 0.5) next.hat = 'none';
  if (random() < 0.6) next.accessory = 'none';
  next.base = 'chibi';
  return next as Look;
}

/** Reads a stored look (jsonb) defensively. */
export function lookOf(value: unknown): Look | null {
  if (!value || typeof value !== 'object') return null;
  const base = (value as { base?: unknown }).base;
  if (base !== 'chibi' && base !== 'boy' && base !== 'girl') return null;
  return clean(value as Look);
}

export function accentOf(look: Look | null | undefined, fallback = accents[0]!) {
  return look?.accent && HEX.test(look.accent) ? look.accent : fallback;
}
