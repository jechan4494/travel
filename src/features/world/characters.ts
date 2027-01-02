// How each trip member is drawn. A person's character belongs to their account (public.user_characters) and is
// the same on every trip and every phone. No value imports outside the character folder, so Node tests load it.
import { accentOf, blank, lookOf, type Look } from '../character/look';
import type { Avatar, Member } from '../../types/adventure';

export type Model = 'boy' | 'girl';
/** 찬 and 찌스, the two pixel-art characters. Met on the way, not picked from the start (character/couple.ts). */
export const models: { id: Model; label: string }[] = [{ id: 'boy', label: '찬' }, { id: 'girl', label: '찌스' }];
export { accents } from '../character/catalog';

/**
 * A member's look: their account character, else what they picked on this trip before characters moved to the
 * account (202612240001), else the neutral default character. Never decided by position in the member list.
 */
export function avatarOf(member: Pick<Member, 'avatar' | 'look'> | undefined): Avatar & { model: Model; look: Look } {
  const own = lookOf(member?.look);
  const old = member?.avatar;
  const look: Look = own ?? (old?.model === 'boy' || old?.model === 'girl' ? { base: old.model, accent: old.accent } : blank);
  return {
    body: '#FFD6A5', accent: accentOf(look, old?.accent && /^#[0-9A-Fa-f]{6}$/.test(old.accent) ? old.accent : undefined),
    hat: 'none', model: look.base === 'girl' ? 'girl' : 'boy', look,
  };
}
