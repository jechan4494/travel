// Languages place information can be read in. Adding one: a row here, and a column in words.ts. Pure: tested without a network.
export const langs = ['ko', 'en', 'ja', 'zh-Hans', 'zh-Hant', 'es', 'fr', 'de', 'th', 'vi'] as const;
export type Lang = typeof langs[number];

type Row = { label: string; /** name:* tags of OpenStreetMap, best first. */ osm: string[]; wikidata: string[]; /** Wikipedia edition. */ wiki: string;
  /** Written in Latin letters: a romanised name is readable. */ latin: boolean; /** Code of the free translator. */ translator: string; countries: string[] };
export const languages: Record<Lang, Row> = {
  ko: { label: '한국어', osm: ['ko'], wikidata: ['ko'], wiki: 'ko', latin: false, translator: 'ko', countries: ['kr', 'kp'] },
  en: { label: 'English', osm: ['en'], wikidata: ['en'], wiki: 'en', latin: true, translator: 'en', countries: ['us', 'gb', 'au', 'ca', 'ie', 'nz', 'sg'] },
  ja: { label: '日本語', osm: ['ja'], wikidata: ['ja'], wiki: 'ja', latin: false, translator: 'ja', countries: ['jp'] },
  'zh-Hans': { label: '简体中文', osm: ['zh-Hans', 'zh-CN', 'zh'], wikidata: ['zh-hans', 'zh-cn', 'zh'], wiki: 'zh', latin: false, translator: 'zh-CN', countries: ['cn'] },
  'zh-Hant': { label: '繁體中文', osm: ['zh-Hant', 'zh-TW', 'zh-HK', 'zh'], wikidata: ['zh-hant', 'zh-tw', 'zh-hk', 'zh'], wiki: 'zh', latin: false, translator: 'zh-TW', countries: ['tw', 'hk', 'mo'] },
  es: { label: 'Español', osm: ['es'], wikidata: ['es'], wiki: 'es', latin: true, translator: 'es', countries: ['es', 'mx', 'ar', 'co', 'cl', 'pe'] },
  fr: { label: 'Français', osm: ['fr'], wikidata: ['fr'], wiki: 'fr', latin: true, translator: 'fr', countries: ['fr', 'mc'] },
  de: { label: 'Deutsch', osm: ['de'], wikidata: ['de'], wiki: 'de', latin: true, translator: 'de', countries: ['de', 'at'] },
  th: { label: 'ไทย', osm: ['th'], wikidata: ['th'], wiki: 'th', latin: false, translator: 'th', countries: ['th'] },
  vi: { label: 'Tiếng Việt', osm: ['vi'], wikidata: ['vi'], wiki: 'vi', latin: true, translator: 'vi', countries: ['vn'] },
};
export const isLang = (value: unknown): value is Lang => langs.includes(value as Lang);
/** The language people speak where the place is, when it is one of ours. */
export const spokenIn = (country: string | null | undefined) => langs.find(l => languages[l].countries.includes((country ?? '').toLowerCase())) ?? null;

export type Names = { shown: string; /** official: the map or Wikidata has it in this language. */ how: 'official' | 'romanized' | 'original';
  /** As written on the sign, when it differs from what is shown. */ original: string | null; /** English, when it adds something. */ english: string | null };
const first = (value: string | undefined) => value?.split(';')[0]?.trim().slice(0, 120) || undefined;
const same = (a: string, b: string) => a.normalize('NFKD').replace(/[\s·・\-'’.\u0300-\u036f]/g, '').toLowerCase() === b.normalize('NFKD').replace(/[\s·・\-'’.\u0300-\u036f]/g, '').toLowerCase();

/** Proper names are never translated word for word: an official name, else a romanised one where that is readable, else the sign itself. */
export function namesIn(lang: Lang, tags: Record<string, string>, labels: Record<string, string> = {}, country?: string | null, fallback = ''): Names {
  const row = languages[lang], original = first(tags.name) ?? fallback;
  const official = row.osm.map(l => first(tags['name:' + l])).find(Boolean) ?? (spokenIn(country) === lang ? first(tags.name) : undefined)
    ?? row.wikidata.map(l => first(labels[l])).find(Boolean);
  const english = first(tags['name:en']) ?? first(labels.en) ?? first(tags.int_name);
  const roman = row.latin ? english ?? Object.keys(tags).filter(k => /^name:.+-Latn$/.test(k)).map(k => first(tags[k])).find(Boolean) : undefined;
  const shown = official ?? roman ?? original;
  return { shown, how: official ? 'official' : roman ? 'romanized' : 'original', original: original && !same(original, shown) ? original : null,
    english: english && !same(english, shown) && !same(english, original) ? english : null };
}

/** The first sentences of a text, and what follows. Latin full stops count only before a space, so "3.5" stays whole. */
export function sentences(text: string, count = 3, limit = 260): { lead: string; rest: string } {
  const all = text.trim().replace(/\s+/g, ' '), parts = all.match(/.*?(?:[。！？]|[.!?](?=\s|$))\s*|.+$/g) ?? [];
  let lead = '';
  for (const part of parts.slice(0, count)) { if (lead && (lead + part).trim().length > limit) break; lead += part; }
  // One endless sentence (Thai has no full stop): cut at a space.
  if (lead.length > limit * 1.6) { const cut = lead.slice(0, limit), at = cut.lastIndexOf(' '); lead = at > limit / 2 ? cut.slice(0, at) : cut; }
  return { lead: lead.trim(), rest: all.slice(lead.length).trim() };
}
/** Pieces the free translator accepts (500 bytes each), cut between sentences. */
export function pieces(text: string, bytes = 450): string[] {
  const size = (s: string) => new TextEncoder().encode(s).length, out: string[] = [];
  for (const part of text.match(/.*?(?:[。！？]|[.!?](?=\s|$))\s*|.+$/g) ?? []) {
    if (out.length && size(out.at(-1)! + part) <= bytes) { out[out.length - 1] += part; continue; }
    let left = part;
    while (size(left) > bytes) { let n = left.length; while (size(left.slice(0, n)) > bytes) n = Math.floor(n * 0.8); out.push(left.slice(0, n)); left = left.slice(n); }
    if (left.trim()) out.push(left);
  }
  return out.map(s => s.trim()).filter(Boolean);
}
