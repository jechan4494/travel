// What a traveller collects (202701020005). Pure, so tests can read it. The server decides what is mine; here it is only drawn.

export type Slot = 'title' | 'background' | 'icon' | 'frame' | 'passport' | 'map' | 'stamp' | 'emblem' | 'effect';
export type Style = Partial<Record<Slot, { id: string; name: string }>>;
export type Found = { name: string; slot: Slot };
export type Item = { id: string; slot: Slot; name: string; hint: string; level: number | null; goal: number | null; count: number | null; owned: boolean; fresh: boolean };
export type StampCard = { kind: 'city' | 'country'; code: string; name: string; country: string; verified: boolean; visits?: number; at?: string; trip?: string | null; lat?: number | null; lng?: number | null };
export type Collection = { level: number; style: Style; items: Item[]; stamps: StampCard[] };

export const slotNames: Record<Slot, string> = { title: '칭호', background: '카드 배경', icon: '아이콘', frame: '테두리', passport: '여권', map: '지도 테마', stamp: '스탬프 장식', emblem: '엠블럼', effect: '효과' };
/** What can be chosen under 꾸미기, and what is worn when nothing is chosen. */
export const lookSlots: { slot: Slot; none: string }[] = [{ slot: 'background', none: '기본' }, { slot: 'frame', none: '기본' }, { slot: 'icon', none: '없음' }, { slot: 'emblem', none: '등급 엠블럼' },
  { slot: 'passport', none: '기본 여권' }, { slot: 'stamp', none: '기본' }, { slot: 'map', none: '기본' }, { slot: 'effect', none: '없음' }];

/** Text on a card keeps at least 4.5:1 against its background. */
export const cards: Record<string, { bg: string; ink: string; soft: string; art: string; bar: string }> = {
  '': { bg: '#FFF4D2', ink: '#25332E', soft: '#5E6B65', art: '#FFE9AE', bar: '#FFD978' },
  'bg-dawn': { bg: '#FFE9E0', ink: '#25332E', soft: '#5E5A56', art: '#FFD3C2', bar: '#FF9955' },
  'bg-forest': { bg: '#DDF3E7', ink: '#1E3A30', soft: '#3F5E52', art: '#C3E5D2', bar: '#397D67' },
  'bg-world': { bg: '#E4F0F7', ink: '#1F3440', soft: '#48606C', art: '#CBE0EC', bar: '#3D8BD9' },
  'bg-aurora': { bg: '#1D2C44', ink: '#FFFFFF', soft: '#CBD8E6', art: '#2C5A62', bar: '#8FD3B6' },
  'bg-legend': { bg: '#33240F', ink: '#FFE9B0', soft: '#E3CD9B', art: '#4C3717', bar: '#FFD978' },
};
export const frames: Record<string, { ring: string; dash?: string }> = { '': { ring: '#FFFFFF' }, 'frame-wander': { ring: '#C2692B' }, 'frame-leaf': { ring: '#397D67', dash: '7 4' } };
export const passports: Record<string, { bg: string; ink: string }> = { '': { bg: '#2B6150', ink: '#FFFFFF' }, 'pass-explorer': { bg: '#6E3A1C', ink: '#FFE9C7' }, 'pass-night': { bg: '#1E2B4D', ink: '#E8EDFF' } };
export const maps: Record<string, { sea: string; land: string; been: string; line: string; dot: string; ink: string }> = {
  '': { sea: '#E4F0F7', land: '#FFFFFF', been: '#8CCBB0', line: '#C6D5DC', dot: '#A24A14', ink: '#25332E' },
  'map-parchment': { sea: '#F3E4C3', land: '#E6CF9F', been: '#C08A4A', line: '#B99A66', dot: '#7A1F14', ink: '#3D2B12' },
};
export const icons: Record<string, string> = { 'icon-compass': 'index', 'icon-moon': 'moon' };
const emblems: Record<string, { icon: string; tint: string }> = {
  'feat-first': { icon: 'flag', tint: '#397D67' }, 'feat-ten': { icon: 'trophy', tint: '#A24A14' }, 'feat-countries': { icon: 'map', tint: '#2C6CAD' }, 'feat-cities': { icon: 'stamp', tint: '#7A4B9A' },
  'feat-quests': { icon: 'check', tint: '#8A5A00' }, 'feat-far': { icon: 'navigate', tint: '#B03A48' }, 'emblem-honor': { icon: 'star', tint: '#33240F' },
};
/** Each rank has its own colour and sign. */
const ranks: [number, { icon: string; tint: string }][] = [[50, { icon: 'trophy', tint: '#8A5A00' }], [40, { icon: 'star', tint: '#7A4B9A' }], [30, { icon: 'map', tint: '#2C6CAD' }], [20, { icon: 'flag', tint: '#B03A48' }],
  [10, { icon: 'index', tint: '#2B6150' }], [5, { icon: 'bag', tint: '#A24A14' }], [1, { icon: 'pin', tint: '#5E6B65' }]];
export const emblemOf = (id: string | undefined, level: number) => (id && emblems[id]) || ranks.find(([from]) => level >= from)?.[1] || ranks.at(-1)![1];

export const progressOf = (i: Item) => i.owned ? '획득했어요' : i.level ? `Lv.${i.level}에 열려요` : `${(i.count ?? 0).toLocaleString('ko-KR')} / ${i.goal!.toLocaleString('ko-KR')}`;

/** The passport, one page for each country, the first visited first. A country without a city stamp is where I live. */
export function pagesOf(stamps: StampCard[]): { code: string; country: string; cities: StampCard[]; stamp: StampCard | null }[] {
  const pages = new Map<string, { code: string; country: string; cities: StampCard[]; stamp: StampCard | null }>();
  for (const s of stamps) {
    const page = pages.get(s.code) ?? { code: s.code, country: s.country, cities: [], stamp: null };
    if (s.kind === 'city') page.cities.push(s); else page.stamp = s;
    pages.set(s.code, page);
  }
  return [...pages.values()];
}

/** The map's own units: a tenth of a degree, from 180°W and 84°N. Same as scripts/world-shape.mjs. */
export const project = (lat: number, lng: number) => ({ x: (lng + 180) * 10, y: (84 - lat) * 10 });
export const world = { x: 0, y: 0, w: 3600, h: 1400 };
/** Names that fit: one that would run into an earlier one is left out. `unit` is one point on the screen. */
export function labelsOf<T extends { x: number; y: number; name: string }>(cities: T[], unit: number): T[] {
  const shown: T[] = [];
  for (const c of cities) if (!shown.some(s => Math.abs(s.x - c.x) < unit * 6.5 * (s.name.length + c.name.length) && Math.abs(s.y - c.y) < unit * 16)) shown.push(c);
  return shown;
}
/** A frame around everything visited, never so close that the outlines fall apart. */
export function frameOf(points: { x: number; y: number }[], ratio = 1.5) {
  if (!points.length) return world;
  const xs = points.map(p => p.x), ys = points.map(p => p.y), pad = 60;
  const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
  const w = Math.max(360, right - left + 2 * pad, (bottom - top + 2 * pad) * ratio);
  if (w >= world.w) return world;
  const h = w / ratio;
  return { x: Math.min(Math.max((left + right) / 2 - w / 2, 0), world.w - w), y: Math.min(Math.max((top + bottom) / 2 - h / 2, 0), Math.max(0, world.h - h)), w, h };
}
