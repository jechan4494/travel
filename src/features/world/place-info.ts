import type { Category, QuestType } from '@/types/adventure';

/**
 * "What is this place?" from free, keyless open data:
 * OpenStreetMap tags via Nominatim (cuisine, hours, phone, website, wiki links) and, when the
 * place links to one, a Wikipedia summary (ko first, then ja/en). Fetched once when a place
 * sheet opens and cached, never per frame or per GPS fix, which keeps well inside
 * Nominatim's one-request-per-second usage policy.
 */
export type PlaceInfo = {
  kind: string | null;
  hours: string | null;
  phone: string | null;
  website: string | null;
  /** image: the article's lead picture (Wikimedia thumbnail), when it has one. */
  summary: { text: string; title: string; url: string; lang: string; image: string | null } | null;
  /** One short line from Wikidata, e.g. "오사카 도톤보리의 광고판". */
  tagline: string | null;
};
type Tags = Record<string, string>;

/** Offline-storage key for a mapped place's photo URL, filled when its info is fetched. */
export const photoKey = (osmRef: string) => 'place-photo-' + osmRef;
type Element = { type: string; id: number; tags?: Tags; lat?: number; lon?: number; center?: { lat: number; lon: number } };

const NOMINATIM = 'https://nominatim.openstreetmap.org';
type Hit = { osm_type?: string; category?: string; type?: string; lat?: string; lon?: string;
  extratags?: Tags | null; namedetails?: Tags | null };

/** OSM services ask apps to identify themselves; browsers send their own User-Agent and Referer instead. */
const app: Record<string, string> = typeof navigator !== 'undefined' && navigator.product === 'ReactNative'
  ? { 'User-Agent': 'TripQuest/0.1 (couple travel app)' } : {};

async function getJson(url: string, ms: number, signal?: AbortSignal, init?: RequestInit) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort);
  const timer = setTimeout(abort, ms);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal, headers: { Accept: 'application/json', ...app, ...init?.headers } });
    if (!response.ok) throw Error('HTTP ' + response.status);
    return await response.json() as unknown;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

const cuisines: Record<string, string> = {
  ramen: '라멘', sushi: '스시', japanese: '일식', takoyaki: '타코야키', okonomiyaki: '오코노미야키', udon: '우동',
  soba: '소바', yakiniku: '야키니쿠', yakitori: '야키토리', tempura: '덴푸라', curry: '카레', burger: '버거',
  pizza: '피자', italian: '이탈리안', chinese: '중식', korean: '한식', coffee_shop: '커피', cake: '케이크',
  ice_cream: '아이스크림', donut: '도넛', sandwich: '샌드위치', seafood: '해산물', steak_house: '스테이크', kushikatsu: '쿠시카츠',
  bakery: '베이커리', french: '프렌치', thai: '태국', indian: '인도', vietnamese: '베트남', tonkatsu: '돈카츠', gyudon: '규동',
};
const kinds: Record<string, string> = {
  restaurant: '음식점', fast_food: '간편식', cafe: '카페', bar: '바', pub: '펍', ice_cream: '아이스크림 가게',
  attraction: '관광 명소', museum: '박물관', gallery: '미술관', viewpoint: '전망 명소', artwork: '예술 작품', theme_park: '테마파크',
  zoo: '동물원', aquarium: '수족관', place_of_worship: '종교 시설', shrine: '신사', temple: '절', castle: '성', park: '공원',
  garden: '정원', mall: '쇼핑몰', department_store: '백화점', supermarket: '슈퍼마켓', convenience: '편의점', clothes: '옷 가게',
  gift: '기념품 가게', books: '서점', cosmetics: '화장품 가게', hotel: '호텔', theatre: '극장', marketplace: '시장',
};

/** "ramen;japanese" -> "라멘 · 일식" (unknown values kept as written). */
export function cuisineKo(raw: string | undefined) {
  if (!raw) return null;
  const list = raw.split(/[;,]/).map(v => v.trim()).filter(Boolean).slice(0, 3);
  return list.length ? list.map(v => cuisines[v] ?? v.replace(/_/g, ' ')).join(' · ') : null;
}

/** OSM opening_hours in Korean day names: "Mo-Fr 11:00-22:00; Sa,Su off" -> "월-금 11:00-22:00 · 토,일 휴무". */
export function hoursKo(raw: string | undefined) {
  if (!raw) return null;
  if (raw.trim() === '24/7') return '24시간';
  const days: Record<string, string> = { Mo: '월', Tu: '화', We: '수', Th: '목', Fr: '금', Sa: '토', Su: '일', PH: '공휴일' };
  return raw.replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su|PH)\b/g, d => days[d]!).replace(/\boff\b/g, '휴무').replace(/\s*;\s*/g, ' · ').slice(0, 160);
}

function kindOf(tags: Tags) {
  for (const key of ['tourism', 'amenity', 'shop', 'historic', 'leisure']) {
    const value = tags[key];
    if (value && value !== 'yes') return kinds[value] ?? null;
  }
  return null;
}

/** The OSM element that is this place: same name nearby, else the only named thing very close. */
export function pickElement(elements: Element[], name: string, lat: number, lng: number): Element | null {
  const norm = (s: string) => s.toLowerCase().replace(/[\s·・\-_.'’()（）]/g, '');
  const wanted = norm(name);
  const named = elements.filter(e => e.tags && Object.entries(e.tags).some(([k, v]) => k.startsWith('name') && norm(v) === wanted));
  const pool = named.length ? named : wanted ? [] : elements;
  const at = (e: Element): [number, number] => [e.lat ?? e.center?.lat ?? lat, e.lon ?? e.center?.lon ?? lng];
  const d = (e: Element) => { const [a, b] = at(e); return Math.hypot(a - lat, (b - lng) * Math.cos(lat * Math.PI / 180)); };
  return [...pool].sort((x, y) => d(x) - d(y))[0] ?? null;
}

/** Wikipedia article this element links to: "ja:グリコサイン" or a Wikidata id. */
export function wikiTarget(tags: Tags): { lang: string; title: string } | { wikidata: string } | null {
  const ko = tags['wikipedia:ko'];
  if (ko) return { lang: 'ko', title: ko };
  if (tags.wikidata && /^Q\d+$/.test(tags.wikidata)) return { wikidata: tags.wikidata };
  const m = tags.wikipedia?.match(/^([a-z]{2,3}):(.+)$/);
  return m ? { lang: m[1]!, title: m[2]! } : null;
}

async function wikiSummary(lang: string, title: string, signal?: AbortSignal) {
  const data = await getJson(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}`,
    7000, signal) as { extract?: string; type?: string; content_urls?: { mobile?: { page?: string } }; title?: string;
      thumbnail?: { source?: string } };
  if (!data.extract || data.type === 'disambiguation') return null;
  const text = data.extract.length > 320 ? data.extract.slice(0, 320).replace(/\s\S*$/, '') + '…' : data.extract;
  const image = data.thumbnail?.source && /^https:\/\/upload\.wikimedia\.org\//.test(data.thumbnail.source) ? data.thumbnail.source : null;
  return { text, title: data.title ?? title, url: data.content_urls?.mobile?.page ?? `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title)}`, lang, image };
}

async function fromWikidata(id: string, signal?: AbortSignal) {
  const data = await getJson(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${id}&props=sitelinks|descriptions`
    + '&languages=ko|en|ja&sitefilter=kowiki|jawiki|enwiki&format=json&origin=*', 7000, signal) as
    { entities?: Record<string, { sitelinks?: Record<string, { title: string }>; descriptions?: Record<string, { value: string }> }> };
  const entity = data.entities?.[id];
  const tagline = entity?.descriptions?.ko?.value ?? null;
  for (const lang of ['ko', 'ja', 'en']) {
    const title = entity?.sitelinks?.[lang + 'wiki']?.title;
    if (title) return { tagline, summary: await wikiSummary(lang, title, signal).catch(() => null) };
  }
  return { tagline, summary: null };
}

export async function placeInfo(place: { name: string; lat: number; lng: number; osm_ref: string | null }, signal?: AbortSignal): Promise<PlaceInfo> {
  const direct = place.osm_ref?.match(/^osm:([NWR]):(\d+)$/);
  const common = 'format=jsonv2&extratags=1&namedetails=1&accept-language=ko';
  const box = [place.lng - 0.003, place.lat + 0.003, place.lng + 0.003, place.lat - 0.003].map(v => v.toFixed(5)).join(',');
  const url = direct ? `${NOMINATIM}/lookup?osm_ids=${direct[1]}${direct[2]}&${common}`
    : `${NOMINATIM}/search?q=${encodeURIComponent(place.name.slice(0, 80))}&viewbox=${box}&bounded=1&limit=5&${common}`;
  const hits = await getJson(url, 8000, signal) as Hit[];
  const elements: Element[] = (Array.isArray(hits) ? hits : []).map((h, i) => ({ type: h.osm_type ?? 'node', id: i,
    lat: Number(h.lat), lon: Number(h.lon),
    tags: { ...(h.extratags ?? {}), ...(h.namedetails ?? {}), ...(h.category && h.type ? { [h.category]: h.type } : {}) } }));
  // Same name first; otherwise only a result within ~60 m is trusted to be this place.
  const near = elements.filter(e => Math.hypot((e.lat! - place.lat) * 111320, (e.lon! - place.lng) * 111320 * Math.cos(place.lat * Math.PI / 180)) < 60);
  const element = direct ? elements[0] ?? null : pickElement(elements, place.name, place.lat, place.lng) ?? pickElement(near, '', place.lat, place.lng);
  const tags = element?.tags ?? {};
  const target = wikiTarget(tags);
  let summary: PlaceInfo['summary'] = null;
  let tagline: string | null = null;
  if (target && 'wikidata' in target) ({ summary, tagline } = await fromWikidata(target.wikidata, signal).catch(() => ({ summary: null, tagline: null })));
  else if (target) summary = await wikiSummary(target.lang, target.title, signal).catch(() => null);
  const cuisine = cuisineKo(tags.cuisine);
  const kind = [kindOf(tags), cuisine].filter(Boolean).join(' · ') || null;
  const website = tags.website ?? tags['contact:website'] ?? null;
  return {
    kind, hours: hoursKo(tags.opening_hours), phone: tags.phone ?? tags['contact:phone'] ?? null,
    website: website && /^https?:\/\//.test(website) ? website : null, summary, tagline,
  };
}

/** One-tap quests that fit the kind of place. */
export function suggestions(category: Category, kind: string | null): { name: string; type: QuestType }[] {
  const dish = kind?.split(' · ').find(k => Object.values(cuisines).includes(k));
  switch (category) {
    case 'food': return [{ name: dish ? `${dish} 먹고 별점 남기기` : '대표 메뉴 먹고 별점 남기기', type: 'food' },
      { name: '서로 다른 메뉴 시켜서 나눠 먹기', type: 'food' }, { name: '음식 나오면 사진 찍기', type: 'photo' }];
    case 'cafe': return [{ name: '시그니처 음료 마시기', type: 'food' }, { name: '디저트 하나 나눠 먹기', type: 'food' },
      { name: '창가 자리에서 쉬어가기', type: 'experience' }];
    case 'sight': return [{ name: '앞에서 함께 사진 찍기', type: 'photo' }, { name: '천천히 둘러보기', type: 'visit' },
      { name: '기념품이나 스탬프 찾기', type: 'shop' }];
    case 'shop': return [{ name: '서로 기념품 골라주기', type: 'shop' }, { name: '맞춤 아이템 하나 사기', type: 'shop' },
      { name: '구경하고 찜 목록 만들기', type: 'visit' }];
    case 'stay': return [{ name: '방에서 바깥 풍경 사진 찍기', type: 'photo' }, { name: '근처 편의점 야식 사 오기', type: 'shop' },
      { name: '묵을곳 주변 산책하기', type: 'experience' }];
    default: return [{ name: '들러보기', type: 'visit' }, { name: '함께 사진 한 장 남기기', type: 'photo' }];
  }
}
