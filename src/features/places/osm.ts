// Place facts on demand from free open data (no keys): OpenStreetMap through Nominatim, Wikidata, Wikipedia, and MyMemory for translation.
// Only places someone opened or saved are looked up, never every marker on the map.
import type { Category } from '@/types/adventure';
import type { Tags } from './describe';
import { languages, pieces, sentences, type Lang } from './lang';
import { pickElement, wikiTarget } from './match';

const app: Record<string, string> = typeof navigator !== 'undefined' && navigator.product === 'ReactNative'
  ? { 'User-Agent': 'TripQuest/0.1 (travel app)' } : {};
export async function getJson(url: string, ms: number, signal?: AbortSignal, headers?: Record<string, string>) {
  const controller = new AbortController(), abort = () => controller.abort();
  if (signal?.aborted) abort();
  signal?.addEventListener('abort', abort);
  const timer = setTimeout(abort, ms);
  try {
    const response = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json', ...app, ...headers } });
    if (!response.ok) throw Error('HTTP ' + response.status);
    return await response.json() as unknown;
  } finally { clearTimeout(timer); signal?.removeEventListener('abort', abort); }
}

/** Nominatim allows one request a second: ours wait their turn, and one nobody waits for any more is never sent. */
let turn: Promise<unknown> = Promise.resolve();
function nominatim(path: string, signal?: AbortSignal): Promise<Hit[]> {
  const mine = turn.then(async () => {
    if (signal?.aborted) throw Error('aborted');
    const started = Date.now();
    const rows = await getJson('https://nominatim.openstreetmap.org/' + path, 8000, signal).finally(() => { gap = Math.max(0, 1100 - (Date.now() - started)); });
    return Array.isArray(rows) ? rows as Hit[] : [];
  });
  let gap = 0;
  turn = mine.catch(() => {}).then(() => new Promise(done => setTimeout(done, gap)));
  return mine;
}

type Hit = { osm_type?: string; osm_id?: number; category?: string; type?: string; lat?: string; lon?: string; name?: string; display_name?: string;
  extratags?: Tags | null; namedetails?: Tags | null; address?: Tags | null };
export type Facts = { tags: Tags; country: string | null; city: string | null; address: string };
const COMMON = 'format=jsonv2&extratags=1&namedetails=1&addressdetails=1&accept-language=';
const tagsOf = (h: Hit): Tags => ({ ...h.extratags, ...h.namedetails, ...(h.category && h.type ? { [h.category]: h.type } : {}) });
/** Without the place's own name in front, which is shown above it. */
const addressOf = (h: Hit) => (h.display_name ?? '').split(', ').filter((part, i) => i > 0 || (part !== h.name && part !== h.namedetails?.name)).join(', ');
const direct = (ref: string | null) => /^osm:([NWR]):(\d+)$/.exec(ref ?? '');

/** What the map knows about one place, with its address in `lang`. */
export async function lookup(place: { name: string; lat: number; lng: number; osm_ref: string | null }, lang: Lang, signal?: AbortSignal): Promise<Facts | null> {
  const id = direct(place.osm_ref);
  const box = [place.lng - 0.003, place.lat + 0.003, place.lng + 0.003, place.lat - 0.003].map(v => v.toFixed(5)).join(',');
  const hits = await nominatim((id ? `lookup?osm_ids=${id[1]}${id[2]}&` : `search?q=${encodeURIComponent(place.name.slice(0, 80))}&viewbox=${box}&bounded=1&limit=5&`)
    + COMMON + languages[lang].osm.join(','), signal);
  const rows = hits.map((h, i) => ({ id: i, lat: Number(h.lat), lon: Number(h.lon), tags: tagsOf(h) }));
  // Same name first; otherwise only a result within about 60 m is trusted to be this place.
  const near = rows.filter(r => Math.hypot((r.lat - place.lat) * 111320, (r.lon - place.lng) * 111320 * Math.cos(place.lat * Math.PI / 180)) < 60);
  const found = id ? rows[0] : pickElement(rows, place.name, place.lat, place.lng) ?? pickElement(near, '', place.lat, place.lng);
  const hit = found && hits[found.id];
  if (!hit) return null;
  const a = hit.address ?? {};
  return { tags: found.tags, country: a.country_code ?? null, city: a.city ?? a.town ?? a.village ?? a.municipality ?? a.county ?? a.province ?? a.state ?? null, address: addressOf(hit) };
}
/** The address as people there write it ("und" asks for no translation at all). */
export async function localAddress(ref: string, signal?: AbortSignal) {
  const id = direct(ref);
  const hit = id && (await nominatim(`lookup?osm_ids=${id[1]}${id[2]}&${COMMON}und`, signal))[0];
  return hit ? addressOf(hit) : '';
}
/** Names of several saved or found places in one request (50 is Nominatim's limit). */
export async function lookupNames(refs: string[], lang: Lang, signal?: AbortSignal) {
  const out: Record<string, { tags: Tags; country: string | null }> = {};
  for (let i = 0; i < refs.length; i += 50) {
    const ids = refs.slice(i, i + 50).map(direct).filter(m => !!m).map(m => m[1]! + m[2]!);
    const hits = ids.length ? await nominatim(`lookup?osm_ids=${ids.join(',')}&${COMMON}${languages[lang].osm.join(',')}`, signal) : [];
    for (const h of hits) out[`osm:${(h.osm_type ?? '')[0]?.toUpperCase()}:${h.osm_id}`] = { tags: tagsOf(h), country: h.address?.country_code ?? null };
  }
  return out;
}

export type Entity = { labels: Record<string, string>; descriptions: Record<string, string>; links: Record<string, string> };
const wikis = [...new Set(Object.values(languages).map(l => l.wiki))];
/** Wikidata's names and one-line descriptions in every language we show, and which Wikipedias have an article. */
export async function entity(id: string, signal?: AbortSignal): Promise<Entity> {
  const data = await getJson('https://www.wikidata.org/w/api.php?action=wbgetentities&props=labels%7Cdescriptions%7Csitelinks&format=json&origin=*&ids=' + id
    + '&languages=' + [...new Set(Object.values(languages).flatMap(l => l.wikidata))].join('%7C') + '&sitefilter=' + wikis.map(w => w + 'wiki').join('%7C'), 8000, signal) as
    { entities?: Record<string, { labels?: Record<string, { value: string }>; descriptions?: Record<string, { value: string }>; sitelinks?: Record<string, { title: string }> }> };
  const e = data.entities?.[id], values = (o: Record<string, { value: string }> | undefined) => Object.fromEntries(Object.entries(o ?? {}).map(([k, v]) => [k, v.value]));
  return { labels: values(e?.labels), descriptions: values(e?.descriptions),
    links: Object.fromEntries(Object.entries(e?.sitelinks ?? {}).map(([k, v]) => [k.replace(/wiki$/, ''), v.title])) };
}

export type Article = { text: string; lang: string; url: string; image: string | null };
async function article(wiki: string, title: string, lang: Lang | null, signal?: AbortSignal): Promise<Article | null> {
  const data = await getJson(`https://${wiki}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}`, 7000, signal,
    // One Chinese Wikipedia, two scripts: it answers in the one asked for.
    wiki === 'zh' ? { 'Accept-Language': lang === 'zh-Hant' ? 'zh-hant' : 'zh-hans' } : undefined) as
    { extract?: string; type?: string; content_urls?: { mobile?: { page?: string } }; thumbnail?: { source?: string } };
  if (!data.extract || data.type === 'disambiguation') return null;
  const image = data.thumbnail?.source ?? '';
  return { text: data.extract.replace(/\[\*\]/g, '').replace(/ ([,.])/g, '$1').slice(0, 1500), lang: wiki, url: data.content_urls?.mobile?.page ?? `https://${wiki}.wikipedia.org/wiki/${encodeURIComponent(title)}`,
    image: /^https:\/\/upload\.wikimedia\.org\//.test(image) ? image : null };
}
/** The article in the reader's language, else the one most likely to know the place (its own country's, then English). */
export async function articleFor(tags: Tags, links: Record<string, string>, lang: Lang, spoken: Lang | null, signal?: AbortSignal) {
  const all = { ...links }, own = wikiTarget(tags);
  if (own && 'title' in own) all[own.lang] ??= own.title;
  for (const [key, title] of Object.entries(tags)) { const m = /^wikipedia:([a-z]{2,3})$/.exec(key); if (m) all[m[1]!] ??= title; }
  const mine = languages[lang].wiki;
  const order = [mine, spoken && languages[spoken].wiki, 'en', 'ja', 'ko', ...Object.keys(all)].filter((w, i, a): w is string => !!w && !!all[w] && a.indexOf(w) === i);
  for (const wiki of order.slice(0, 3)) {
    const found = await article(wiki, all[wiki]!, wiki === 'zh' ? lang : null, signal).catch(error => { if (signal?.aborted) throw error; return null; });
    if (found) return { ...found, own: wiki === mine };
  }
  return null;
}

/** Free machine translation (MyMemory). Throws when it cannot, so the original is shown instead. */
export async function translate(text: string, from: string, to: Lang, signal?: AbortSignal) {
  const source = from === 'zh' ? 'zh-CN' : from, out: string[] = [];
  for (const part of pieces(text)) {
    const data = await getJson('https://api.mymemory.translated.net/get?' + new URLSearchParams({ q: part, langpair: source + '|' + languages[to].translator }), 9000, signal) as
      { responseStatus?: number | string; quotaFinished?: boolean; responseData?: { translatedText?: unknown } };
    const answer = data.responseData?.translatedText;
    if (Number(data.responseStatus) !== 200 || data.quotaFinished || typeof answer !== 'string' || !answer.trim() || /MYMEMORY WARNING|QUERY LENGTH|INVALID/i.test(answer)) throw Error('translate');
    out.push(answer.trim());
  }
  return out.join(to === 'ja' || to.startsWith('zh') || to === 'th' ? '' : ' ');
}

export type Intro = { /** article: written in this language. translated: by machine. ai: summarised. facts: from the map only. original: translation failed. */
  how: 'article' | 'translated' | 'ai' | 'facts' | 'original'; text: string; more: string; /** What was translated or summarised. */ original: string | null;
  article: { lang: string; url: string } | null; image: string | null };
type Ask = (signal?: AbortSignal) => Promise<string | null>;
export async function introduce({ tags, links, lang, spoken, category, ask }: { tags: Tags; links: Record<string, string>; lang: Lang; spoken: Lang | null;
  category: Category; ask: Ask }, signal?: AbortSignal): Promise<Intro> {
  const found = await articleFor(tags, links, lang, spoken, signal);
  const base = { article: found && { lang: found.lang, url: found.url }, image: found?.image ?? null };
  if (found?.own) { const { lead, rest } = sentences(found.text); return { how: 'article', text: lead, more: rest, original: null, ...base }; }
  const source = found ? sentences(found.text, 2, 240).lead : null;
  // Asked only with something to say: an article in another language, or more about a shop than its kind.
  const known = [tags.cuisine, tags.brand, tags.description, tags.opening_hours, tags.start_date, tags.operator].filter(Boolean).length;
  if (found || ((category === 'food' || category === 'cafe') ? tags.cuisine && known > 1 : known > 1)) {
    const summary = await ask(signal).catch(error => { if (signal?.aborted) throw error; return null; });
    if (summary) return { how: 'ai', text: summary, more: '', original: source, ...base };
  }
  if (!found || !source) return { how: 'facts', text: '', more: '', original: null, ...base };
  try { return { how: 'translated', text: await translate(source, found.lang, lang, signal), more: '', original: source, ...base }; }
  catch (error) { if (signal?.aborted) throw error; return { how: 'original', text: source, more: '', original: source, ...base }; }
}
