// Character parts. Kept in step with public.character_items (202612240001_social.sql), which the database
// uses to validate every saved look; tests/social.test.mjs compares the two. No imports, so Node tests load it.

export type Slot = 'base' | 'hair' | 'hairColor' | 'skin' | 'face' | 'top' | 'topColor' | 'bottom' | 'bottomColor'
  | 'shoes' | 'hat' | 'accessory' | 'bag';
export type Part = { id: string; label: string; value?: string };

const palette: Part[] = [
  { id: 'coral', label: '코랄', value: '#FF8A80' }, { id: 'mint', label: '민트', value: '#7FD1BE' },
  { id: 'sky', label: '하늘', value: '#8EC5F0' }, { id: 'butter', label: '버터', value: '#FFD97A' },
  { id: 'lilac', label: '라일락', value: '#C3B1F0' }, { id: 'cream', label: '크림', value: '#FFF4DF' },
  { id: 'navy', label: '네이비', value: '#3D4A6B' }, { id: 'charcoal', label: '차콜', value: '#4A4A52' },
  { id: 'pink', label: '핑크', value: '#FFB3C7' }, { id: 'olive', label: '올리브', value: '#A3B86C' },
];

export const catalog: Record<Slot, Part[]> = {
  base: [{ id: 'chibi', label: '꾸미기 캐릭터' }, { id: 'boy', label: '기본 캐릭터 A' }, { id: 'girl', label: '기본 캐릭터 B' }],
  hair: [
    { id: 'short', label: '짧은 머리' }, { id: 'bob', label: '단발' }, { id: 'long', label: '긴 머리' },
    { id: 'ponytail', label: '포니테일' }, { id: 'curly', label: '곱슬' }, { id: 'buzz', label: '삭발' },
    { id: 'bun', label: '똥머리' }, { id: 'twin', label: '양갈래' },
  ],
  hairColor: [
    { id: 'black', label: '흑발', value: '#2B2523' }, { id: 'brown', label: '갈색', value: '#6B4532' },
    { id: 'choco', label: '초코', value: '#8B5A3C' }, { id: 'blonde', label: '금발', value: '#E8C170' },
    { id: 'pink', label: '핑크', value: '#F49AB0' }, { id: 'mint', label: '민트', value: '#7FCDB8' },
    { id: 'lavender', label: '라벤더', value: '#B59CE0' }, { id: 'gray', label: '은발', value: '#A8A6AE' },
  ],
  skin: [
    { id: 'porcelain', label: '아주 밝은', value: '#FFE7D9' }, { id: 'light', label: '밝은', value: '#FAD4BC' },
    { id: 'tan', label: '태닝', value: '#E8B48F' }, { id: 'brown', label: '갈색', value: '#C68862' },
    { id: 'deep', label: '짙은', value: '#8D5A3B' },
  ],
  face: [
    { id: 'smile', label: '미소' }, { id: 'grin', label: '활짝' }, { id: 'wink', label: '윙크' },
    { id: 'calm', label: '차분' }, { id: 'sleepy', label: '졸림' }, { id: 'surprised', label: '놀람' },
  ],
  top: [
    { id: 'tee', label: '티셔츠' }, { id: 'hoodie', label: '후드' }, { id: 'shirt', label: '셔츠' },
    { id: 'sweater', label: '스웨터' }, { id: 'dress', label: '원피스' }, { id: 'jacket', label: '재킷' },
  ],
  topColor: palette,
  bottom: [{ id: 'pants', label: '바지' }, { id: 'shorts', label: '반바지' }, { id: 'skirt', label: '치마' }, { id: 'jeans', label: '청바지' }],
  bottomColor: palette,
  shoes: [{ id: 'sneakers', label: '운동화' }, { id: 'boots', label: '부츠' }, { id: 'sandals', label: '샌들' }, { id: 'loafers', label: '로퍼' }],
  hat: [
    { id: 'none', label: '없음' }, { id: 'cap', label: '캡모자' }, { id: 'beanie', label: '비니' }, { id: 'ribbon', label: '리본' },
    { id: 'flower', label: '꽃핀' }, { id: 'crown', label: '왕관' }, { id: 'straw', label: '밀짚모자' },
  ],
  accessory: [
    { id: 'none', label: '없음' }, { id: 'glasses', label: '안경' }, { id: 'sunglasses', label: '선글라스' },
    { id: 'blush', label: '볼터치' }, { id: 'star', label: '별 스티커' },
  ],
  bag: [
    { id: 'none', label: '없음' }, { id: 'backpack', label: '백팩' }, { id: 'crossbody', label: '크로스백' },
    { id: 'tote', label: '에코백' }, { id: 'camera', label: '카메라' },
  ],
};

export const slots = Object.keys(catalog) as Slot[];
/** Name-tag colours a person can pick. */
export const accents = ['#7FB3D5', '#FF8FAB', '#F4A261', '#6CC4A1', '#9D8DF1', '#E76F51'];

export function valueOf(slot: Slot, id: string | undefined): string | undefined {
  return catalog[slot].find(p => p.id === id)?.value;
}
