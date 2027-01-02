// A person's character: one look per account, shown the same on everyone's map. No value imports outside
// this folder, so Node tests load it.
import { accents, catalog, coats, parts, slots, type Slot } from './catalog';

/**
 * base 'travel' is one of the ready-drawn travellers (characterId, appearanceGender); 'boy' / 'girl' are the two pixel-art
 * presets; 'chibi' is the layered character built from parts. The other bases' choices stay in the look, so going back
 * to one finds it as it was. Nothing here is the person's own gender, level or XP.
 */
export type Look = { base: 'travel' | 'chibi' | 'boy' | 'girl'; accent?: string } & Partial<Record<Exclude<Slot, 'base'>, string>>;
export type Chibi = Required<Omit<Look, 'base' | 'characterId' | 'appearanceGender'>> & { base: 'chibi' };
const bases = ['travel', 'chibi', 'boy', 'girl'] as const;
const baseOf = (value: unknown) => bases.find(b => b === value);

export const defaultLook: Chibi = {
  base: 'chibi', hair: 'short', hairColor: 'brown', skin: 'light', face: 'smile', top: 'tee', topColor: 'mint',
  bottom: 'pants', bottomColor: 'navy', shoes: 'sneakers', hat: 'none', accessory: 'none', bag: 'none', kind: 'human', fur: coats.human!, accent: accents[0]!,
};
/** Neutral starting point for someone with no saved look yet. Not tied to gender. */
export const blank: Look = { base: 'travel', characterId: 'luka' };

const HEX = /^#[0-9A-Fa-f]{6}$/;

/** Fills every slot, dropping anything unknown (an older or newer catalogue never breaks drawing). */
export function complete(look: Look | null | undefined): Chibi {
  const out: Record<string, string> = { ...defaultLook };
  if (!look) return out as Chibi;
  for (const slot of parts) {
    const id = look[slot as keyof Look];
    if (id && catalog[slot].some(p => p.id === id)) out[slot] = id;
  }
  if (!look.fur) out.fur = coats[out.kind!] ?? defaultLook.fur;
  if (look.accent && HEX.test(look.accent)) out.accent = look.accent;
  return out as Chibi;
}

/** Only known keys and ids, ready to save. */
export function clean(look: Look): Look {
  const out: Record<string, string> = { base: baseOf(look.base) ?? blank.base };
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
  const next: Record<string, string> = { ...current, ...keep };
  // Half the new characters are people, the rest one of the animals in any coat.
  const outfit: Slot[] = ['face', 'top', 'topColor', 'bottom', 'bottomColor', 'shoes', 'hat', 'accessory', 'bag'];
  for (const slot of all ? parts : outfit) next[slot] = pick(slot);
  if (all && random() < 0.5) next.kind = 'human';
  // Hats are fun but not on everyone: half the time none.
  if (random() < 0.5) next.hat = 'none';
  if (random() < 0.6) next.accessory = 'none';
  next.base = 'chibi';
  return next as Look;
}

/** Reads a stored look (jsonb) defensively. */
export function lookOf(value: unknown): Look | null {
  if (!value || typeof value !== 'object') return null;
  if (!baseOf((value as { base?: unknown }).base)) return null;
  return clean(value as Look);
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
  if (known.base && !known.base.includes(kept.base)) kept.base = 'chibi';
  for (const slot of slots) if (slot !== 'base' && kept[slot] && !known[slot]?.includes(kept[slot]!)) delete kept[slot];
  return kept;
}

const preset = (label: string, look: Omit<Look, 'base'>) => ({ label, look: { base: 'chibi', ...look } as Look });
/** Ready-made travellers, one tap each. */
export const presets = [
  preset('곰 탐험가', { kind: 'bear', top: 'overalls', topColor: 'sky', hat: 'straw', bag: 'backpack' }),
  preset('토끼 소풍', { kind: 'rabbit', top: 'dress', topColor: 'pink', hat: 'flower', face: 'shy', shoes: 'loafers' }),
  preset('산책 소녀', { hair: 'wavy', hairColor: 'choco', top: 'sweater', topColor: 'cream', bottom: 'skirt', bottomColor: 'mocha', hat: 'beret', face: 'smile', bag: 'crossbody' }),
  preset('사진가', { hair: 'sidepart', hairColor: 'black', top: 'stripe', topColor: 'navy', bottom: 'jeans', bag: 'camera', face: 'grin' }),
  preset('고양이 집사', { kind: 'cat', face: 'kitty', top: 'hoodie', topColor: 'lilac', accessory: 'none' }),
  preset('비 오는 날 개구리', { kind: 'frog', top: 'raincoat', topColor: 'butter', shoes: 'boots', face: 'grin' }),
  preset('겨울 펭귄', { kind: 'penguin', top: 'padding', topColor: 'coral', accessory: 'scarf', hat: 'earmuffs' }),
  preset('만두머리', { hair: 'buns', hairColor: 'brown', top: 'hanbok', topColor: 'pink', bottomColor: 'mint', face: 'sparkle' }),
  preset('강아지 친구', { kind: 'puppy', top: 'tee', topColor: 'mint', hat: 'cap', bag: 'tote', face: 'tongue' }),
  preset('여우 여행자', { kind: 'fox', top: 'jacket', topColor: 'olive', bag: 'suitcase', face: 'wink' }),
  preset('판다 낮잠', { kind: 'panda', top: 'sweater', topColor: 'butter', face: 'sleepy' }),
  preset('삐약 병아리', { kind: 'chick', top: 'overalls', topColor: 'sky', hat: 'sprout', face: 'sparkle' }),
  preset('개구쟁이', { hair: 'spiky', hairColor: 'ginger', top: 'hoodie', topColor: 'red', bottom: 'shorts', bottomColor: 'charcoal', accessory: 'freckles', face: 'tongue' }),
  preset('생일 햄스터', { kind: 'hamster', top: 'tee', topColor: 'white', hat: 'party', bag: 'balloon', face: 'grin' }),
  preset('땋은 머리', { hair: 'braids', hairColor: 'blonde', top: 'shirt', topColor: 'sky', bottom: 'skirt', bottomColor: 'navy', hat: 'ribbon' }),
  preset('코알라 유칼립', { kind: 'koala', top: 'stripe', topColor: 'olive', hat: 'bucket', face: 'calm' }),
];
