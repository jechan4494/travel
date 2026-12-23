// How each trip member is drawn. A person's character belongs to their account (public.user_characters) and is
// the same on every trip and every phone. No value imports outside the character folder, so Node tests load it.
import { accentOf, lookOf, type Look } from '../character/look';
import type { Avatar, Member } from '../../types/adventure';

export type Model = 'boy' | 'girl';
/** The two pixel-art presets kept from the first version. Not tied to who anyone is. */
export const models: { id: Model; label: string }[] = [{ id: 'boy', label: '기본 캐릭터 A' }, { id: 'girl', label: '기본 캐릭터 B' }];
export { accents } from '../character/catalog';

/**
 * A member's look: their account character, else what they picked on this trip before characters moved to the
 * account (202612240001), else the neutral default character. Never decided by position in the member list.
 */
export function avatarOf(member: Pick<Member, 'avatar' | 'look'> | undefined): Avatar & { model: Model; look: Look } {
  const own = lookOf(member?.look);
  const old = member?.avatar;
  const look: Look = own ?? (old?.model === 'boy' || old?.model === 'girl' ? { base: old.model, accent: old.accent } : { base: 'chibi' });
  return {
    body: '#FFD6A5', accent: accentOf(look, old?.accent && /^#[0-9A-Fa-f]{6}$/.test(old.accent) ? old.accent : undefined),
    hat: 'none', model: look.base === 'girl' ? 'girl' : 'boy', look,
  };
}
