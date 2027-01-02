// What a character can be. Kept in step with public.character_items, which the database uses to validate every saved look
// (202612240001_social.sql, 202701040001_travel_characters.sql, 202701070001_hidden_couple.sql); tests/social.test.mjs compares the two. The database also
// still knows the parts of the former dress-up character, so looks saved then stay valid. No imports, so Node tests load it.

export type Slot = 'base' | 'characterId' | 'appearanceGender';
export type Part = { id: string; label: string };

export const catalog: Record<Slot, Part[]> = {
  base: [{ id: 'boy', label: '찬' }, { id: 'girl', label: '찌스' }, { id: 'travel', label: '여행 캐릭터' }],
  // The ready-drawn travellers (travel/assets.ts), and which of the two appearances of each.
  characterId: [
    { id: 'luka', label: '루카' }, { id: 'momo', label: '모모' }, { id: 'noa', label: '노아' }, { id: 'rat', label: '토리' },
    { id: 'ox', label: '우디' }, { id: 'tiger', label: '호야' }, { id: 'coco', label: '코코' }, { id: 'draco', label: '드라코' },
    { id: 'snake', label: '미로' }, { id: 'horse', label: '마루' }, { id: 'sheep', label: '몽실' }, { id: 'monkey', label: '몽키' },
    { id: 'rooster', label: '꼬꼬' }, { id: 'dog', label: '뭉치' }, { id: 'pig', label: '피코' }, { id: 'popo', label: '포포' },
    { id: 'pin', label: '핀' }, { id: 'bami', label: '밤이' }, { id: 'lulu', label: '루루' }, { id: 'moru', label: '모루' },
  ],
  appearanceGender: [{ id: 'male', label: '남자' }, { id: 'female', label: '여자' }],
};

/** Name-tag colours a person can pick. */
export const accents = ['#7FB3D5', '#FF8FAB', '#F4A261', '#6CC4A1', '#9D8DF1', '#E76F51'];
