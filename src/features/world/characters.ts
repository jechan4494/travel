// Which sprite each trip member plays, and their name-tag colour. No value imports so Node
// tests can load it. The characters themselves are the couple's pixel-art sheets
// (assets/characters, extracted by scripts/sprites/extract_sprites.py).
import type { Avatar, Member } from '../../types/adventure';

export type Model = 'boy' | 'girl';
export const models: { id: Model; label: string }[] = [{ id: 'boy', label: '정찬' }, { id: 'girl', label: '여자친구' }];
export const accents = ['#7FB3D5', '#FF8FAB', '#F4A261', '#6CC4A1', '#9D8DF1', '#E76F51'];

const HEX = /^#[0-9A-Fa-f]{6}$/;
const fallback = (index: number): Avatar => ({
  body: '#FFD6A5', accent: accents[index % 2 === 0 ? 0 : 1]!, hat: 'none', model: index % 2 === 0 ? 'boy' : 'girl',
});

/**
 * A member's look. Without a saved choice the first member plays the boy and the second
 * the girl; each person can switch in the party panel.
 */
export function avatarOf(member: Pick<Member, 'avatar'> | undefined, index: number): Avatar & { model: Model } {
  const base = fallback(index);
  const a = member?.avatar;
  return {
    body: a && HEX.test(a.body) ? a.body : base.body,
    accent: a && HEX.test(a.accent) ? a.accent : base.accent,
    hat: a?.hat ?? 'none',
    model: a?.model === 'boy' || a?.model === 'girl' ? a.model : base.model!,
  };
}
