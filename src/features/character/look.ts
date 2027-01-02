// A person's character: one look per account, shown the same on everyone's map. No value imports outside
// this folder, so Node tests load it.
import { accents, catalog, type Slot } from './catalog';

/**
 * base 'travel' is one of the ready-drawn travellers (characterId, appearanceGender); 'boy' / 'girl' are the two pixel-art
 * characters. Nothing here is the person's own gender, level or XP.
 */
export type Look = { base: 'travel' | 'boy' | 'girl'; characterId?: string; appearanceGender?: string; accent?: string };
/** Starting point for someone with no saved look yet. Not tied to gender. */
export const blank: Look = { base: 'travel', characterId: 'luka' };

const HEX = /^#[0-9A-Fa-f]{6}$/;
const chosen: Exclude<Slot, 'base'>[] = ['characterId', 'appearanceGender'];

/** Only known keys and ids, ready to save. */
export function clean(look: Look): Look {
  const out: Look = { base: look.base === 'boy' || look.base === 'girl' ? look.base : 'travel' };
  for (const slot of chosen) {
    const id = look[slot];
    if (id && catalog[slot].some(p => p.id === id)) out[slot] = id;
  }
  if (out.base === 'travel' && !out.characterId) out.characterId = blank.characterId;
  if (look.accent && HEX.test(look.accent)) out.accent = look.accent;
  return out;
}

/** Reads a stored look (jsonb) defensively. Someone who wore the former dress-up character ('chibi') is the first traveller. */
export function lookOf(value: unknown): Look | null {
  if (!value || typeof value !== 'object') return null;
  const base = (value as { base?: unknown }).base;
  return base === 'travel' || base === 'boy' || base === 'girl' || base === 'chibi' ? clean(value as Look) : null;
}

export function accentOf(look: Look | null | undefined, fallback = accents[0]!) {
  return look?.accent && HEX.test(look.accent) ? look.accent : fallback;
}

/** Ids the database knows, per slot; null while unknown. */
export type Known = Partial<Record<string, readonly string[]>> | null;
/** Drops what this database cannot save yet, so an app newer than its database still saves the rest. */
export function savable(look: Look, known: Known): Look {
  const kept = clean(look);
  if (!known) return kept;
  if (known.base && !known.base.includes(kept.base)) kept.base = 'boy';
  for (const slot of chosen) if (kept[slot] && !known[slot]?.includes(kept[slot]!)) delete kept[slot];
  return kept;
}
