import type { Map as MapLibre } from 'maplibre-gl';
import { Asset } from 'expo-asset';
import { extras, type Extra } from './sprite-assets';
import { iconPaths } from '@/components/Icon';
import { categories } from './places';
import type { Category } from '@/types/adventure';
import type { MapPlace } from './map-types';

const RATIO = 2;
const INK = '#17233A';
/** Been there. */
const GREEN = '#2B8453';
const BLUE = '#1B66C9';
const BUTTER = '#FFD15C';

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w * RATIO;
  c.height = h * RATIO;
  const ctx = c.getContext('2d')!;
  ctx.scale(RATIO, RATIO);
  return { c, ctx };
}

/** Draws one of the app's line icons (src/components/Icon.tsx) so map pins match the lists. */
function glyph(ctx: CanvasRenderingContext2D, name: string, x: number, y: number, size: number, stroke: string) {
  const d = (iconPaths as Record<string, string>)[name] ?? iconPaths.pin;
  ctx.save();
  ctx.translate(x - size / 2, y - size / 2);
  ctx.scale(size / 24, size / 24);
  ctx.strokeStyle = stroke; ctx.lineWidth = 2.3; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.stroke(new Path2D(d));
  ctx.restore();
}

function poi(cat: Category) {
  const { c, ctx } = canvas(26, 26);
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = categories[cat].color;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(13, 13, 10.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  glyph(ctx, categories[cat].icon, 13, 13, 13, categories[cat].color);
  return c;
}

/** Saved place: a soft teardrop pin. Visited places turn butter-gold with a check badge. */
function pin(cat: Category, done: boolean) {
  const { c, ctx } = canvas(44, 52);
  ctx.fillStyle = 'rgba(60,40,30,0.18)';
  ctx.beginPath(); ctx.ellipse(22, 48, 8, 2.6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = done ? '#B9C2BD' : categories[cat].color;
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(22, 46);
  ctx.bezierCurveTo(9, 32, 5, 26, 5, 20);
  ctx.arc(22, 20, 17, Math.PI, 0);
  ctx.bezierCurveTo(39, 26, 35, 32, 22, 46);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  glyph(ctx, categories[cat].icon, 22, 20, 18, '#FFFFFF');
  if (done) {
    ctx.fillStyle = GREEN; ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(35, 8, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(31.5, 8); ctx.lineTo(34, 10.5); ctx.lineTo(38.5, 5.5); ctx.stroke();
  }
  return c;
}

function questMark() {
  const { c, ctx } = canvas(24, 28);
  ctx.fillStyle = BUTTER; ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(2, 2, 20, 18, 7);
  ctx.moveTo(9, 20); ctx.lineTo(12, 26); ctx.lineTo(15, 20);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = INK; ctx.font = '800 14px Pretendard, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('!', 12, 12);
  return c;
}

function questDone() {
  const { c, ctx } = canvas(24, 28);
  ctx.fillStyle = GREEN; ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(2, 2, 20, 18, 7);
  ctx.moveTo(9, 20); ctx.lineTo(12, 26); ctx.lineTo(15, 20);
  ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(7, 11); ctx.lineTo(11, 15); ctx.lineTo(17, 7); ctx.stroke();
  return c;
}

/** Quest state badges: a rounded tag with a tail, each state its own shape and colour (never colour alone). */
const BADGE: Record<string, { fill: string; ink: string; glyph: string | null }> = {
  tracked: { fill: '#FF7F5C', ink: '#FFFFFF', glyph: 'star' }, ready: { fill: BUTTER, ink: INK, glyph: null },
  new: { fill: BUTTER, ink: INK, glyph: null }, photo: { fill: '#F28CA8', ink: '#FFFFFF', glyph: 'camera' },
  food: { fill: '#E8A23A', ink: '#FFFFFF', glyph: 'food' }, goal: { fill: BLUE, ink: '#FFFFFF', glyph: 'flag' },
  special: { fill: '#7A5CC2', ink: '#FFFFFF', glyph: 'sparkle' },
};
function questBadge(state: string) {
  if (state === 'done') return questDone();
  const spec = BADGE[state];
  if (!spec) return null;
  const { c, ctx } = canvas(28, 32);
  ctx.fillStyle = spec.fill; ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 2;
  ctx.beginPath();
  if (state === 'tracked') {
    // A round medal for the one being followed, so it differs in shape too.
    ctx.arc(14, 13, 11.5, 0, Math.PI * 2);
    ctx.moveTo(10, 23); ctx.lineTo(14, 30); ctx.lineTo(18, 23);
  } else if (state === 'special') {
    // A diamond for a surprise or a hidden quest.
    ctx.moveTo(14, 0.5); ctx.lineTo(27, 13); ctx.lineTo(14, 26); ctx.lineTo(1, 13); ctx.closePath();
    ctx.moveTo(11, 25); ctx.lineTo(14, 31); ctx.lineTo(17, 25);
  } else {
    ctx.roundRect(2, 2, 24, 22, 8);
    ctx.moveTo(10, 24); ctx.lineTo(14, 30); ctx.lineTo(18, 24);
  }
  ctx.fill(); ctx.stroke();
  if (state === 'new') {
    ctx.fillStyle = INK; ctx.font = '800 16px Pretendard, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('!', 14, 13.5);
  } else if (state === 'ready') {
    // A small gift box: ready to complete and collect.
    ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = INK; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.rect(7.5, 10, 13, 9); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.rect(6.5, 7, 15, 3.5); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(14, 7); ctx.lineTo(14, 19); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(14, 7); ctx.quadraticCurveTo(10, 2.5, 9.5, 6.5); ctx.moveTo(14, 7); ctx.quadraticCurveTo(18, 2.5, 18.5, 6.5); ctx.stroke();
  } else if (spec.glyph) glyph(ctx, spec.glyph, 14, 13, 14, spec.ink);
  return c;
}

/**
 * A stop of the day: red with how many are left up to it, green with a check, or grey with a skip sign. The next one has a second ring.
 * Id: "stop|<open|done|skipped>|<number>|<1 next>|<day number when every day shows>|<1 not sent yet>".
 */
export const stopIcon = (stop: NonNullable<MapPlace['stop']>, order?: number) => `stop|${stop.state}|${order ?? ''}|${stop.next ? 1 : 0}|${stop.day ?? ''}|${stop.waiting ? 1 : 0}`;
function stopBadge(id: string) {
  const [, state, order, next, day, waiting] = id.split('|') as [string, 'open' | 'done' | 'skipped', string, string, string, string];
  const { c, ctx } = canvas(44, 44), r = next === '1' ? 13.5 : 12;
  if (next === '1') { ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = '#D33F3A'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(22, 22, 19, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
  ctx.fillStyle = state === 'open' ? '#D33F3A' : state === 'done' ? '#2F8F5B' : '#7C8782'; ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(22, 22, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  if (state === 'open') {
    ctx.fillStyle = '#FFFFFF'; ctx.font = `800 ${order!.length > 1 ? 13 : 16}px Pretendard, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(order!, 22, 22.8);
  } else glyph(ctx, state === 'done' ? 'check' : 'skip', 22, 22, 15, '#FFFFFF');
  if (day) {
    ctx.fillStyle = INK; ctx.beginPath(); ctx.roundRect(5, 31, 34, 13, 6); ctx.fill();
    ctx.fillStyle = '#FFFFFF'; ctx.font = '800 9px Pretendard, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('DAY ' + day, 22, 38);
  }
  if (waiting === '1') { ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = INK; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(36, 9, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); glyph(ctx, 'sync', 36, 9, 10, INK); }
  return c;
}

/** 가고 싶은 곳: a yellow star. */
function wishStar() {
  const { c, ctx } = canvas(28, 28);
  ctx.fillStyle = '#FFC93C'; ctx.strokeStyle = '#7A5200'; ctx.lineWidth = 1.8; ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) { const r = i % 2 ? 5.4 : 11.5, a = -Math.PI / 2 + i * Math.PI / 5; ctx.lineTo(14 + r * Math.cos(a), 14.5 + r * Math.sin(a)); }
  ctx.closePath(); ctx.fill(); ctx.stroke();
  return c;
}

/** The 묵을곳: a little lodge with a roof, chimney and lit door, unlike any place pin. */
function stayMark() {
  const { c, ctx } = canvas(56, 60);
  ctx.fillStyle = 'rgba(40,50,45,0.22)';
  ctx.beginPath(); ctx.ellipse(28, 56, 16, 3.2, 0, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.shadowColor = 'rgba(40,50,45,0.3)'; ctx.shadowBlur = 5; ctx.shadowOffsetY = 2;
  ctx.fillStyle = '#FFF4DE'; ctx.strokeStyle = '#7A5A3A'; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.roundRect(11, 25, 34, 29, 4); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = '#7A5A3A'; ctx.lineWidth = 2.2; ctx.lineJoin = 'round';
  ctx.fillStyle = '#7A5A3A'; ctx.fillRect(36, 8, 5, 12);
  ctx.fillStyle = '#D9694A';
  ctx.beginPath(); ctx.moveTo(5, 28); ctx.lineTo(28, 6); ctx.lineTo(51, 28); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#FFD15C'; ctx.strokeStyle = '#7A5A3A'; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.roundRect(23, 38, 10, 16, [5, 5, 0, 0]); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.roundRect(14.5, 32, 7, 7, 1.5); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.roundRect(34.5, 32, 7, 7, 1.5); ctx.fill(); ctx.stroke();
  return c;
}

function searchPin() {
  const { c, ctx } = canvas(30, 30);
  ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = BLUE; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(15, 15, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  glyph(ctx, 'search', 15, 15, 13, BLUE);
  return c;
}

/** Where a new place would go: an orange drop pin with a plus. */
function draftPin() {
  const { c, ctx } = canvas(40, 50);
  ctx.fillStyle = 'rgba(40,50,45,0.22)';
  ctx.beginPath(); ctx.ellipse(20, 47, 7, 2.2, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#FF7F5C'; ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 2.5; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(9, 28); ctx.lineTo(20, 46); ctx.lineTo(31, 28); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(20, 19, 15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillRect(12, 24, 16, 6);
  ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(20, 13); ctx.lineTo(20, 25); ctx.moveTo(14, 19); ctx.lineTo(26, 19); ctx.stroke();
  return c;
}

/** Tileable pattern of little round trees for parks and woods. */
function trees() {
  const { c, ctx } = canvas(48, 48);
  const tree = (x: number, y: number, r: number, tone: string) => {
    ctx.fillStyle = '#B08463'; ctx.fillRect(x - 1.2, y, 2.4, r * 0.9);
    ctx.fillStyle = tone; ctx.strokeStyle = 'rgba(80,120,80,0.45)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(x, y - r * 0.2, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.arc(x - r * 0.35, y - r * 0.55, r * 0.3, 0, Math.PI * 2); ctx.fill();
  };
  tree(12, 14, 6, '#9BD18B');
  tree(34, 30, 7, '#86C67A');
  tree(16, 40, 5, '#A8DA97');
  return c;
}

function draw(id: string): HTMLCanvasElement | null {
  const cats = Object.keys(categories) as Category[];
  if (id === 'tree-tile') return trees();
  if (id === 'quest-mark') return questMark();
  if (id === 'quest-done') return questDone();
  if (id === 'search-pin') return searchPin();
  if (id === 'stay-mark') return stayMark();
  if (id === 'draft-pin') return draftPin();
  if (id === 'wish-star') return wishStar();
  if (id.startsWith('stop|')) return stopBadge(id);
  if (id.startsWith('qm-')) return questBadge(id.slice(3));
  const poiMatch = id.match(/^poi-(\w+)$/);
  if (poiMatch && cats.includes(poiMatch[1] as Category)) return poi(poiMatch[1] as Category);
  const pinMatch = id.match(/^pin-(\w+?)(-done)?$/);
  if (pinMatch && cats.includes(pinMatch[1] as Category)) return pin(pinMatch[1] as Category, !!pinMatch[2]);
  return null;
}

/**
 * Picture pin for a saved place: a round frame holding the place's photo (or the mission's pixel
 * item) on a short stem. The ring takes the category colour; visited places turn gold with a check.
 * Id: "pic|<category>|<0|1 visited>|<photo URL or art:<item>>", so every feature names its own image.
 */
/** `cleared`: its badge already carries the green check. */
export const picturePin = (category: Category, visited: boolean, photo: string | null, art: string, cleared = false) =>
  `pic|${category}|${cleared ? 2 : visited ? 1 : 0}|${photo ?? 'art:' + art}`;

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = 'anonymous'; // Wikimedia sends CORS headers; without them the canvas could not be read.
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = src;
  });
}

async function drawPicturePin(id: string) {
  const parts = id.split('|');
  const cat = parts[1] as Category;
  const visited = parts[2];
  const source = parts.slice(3).join('|'); // a URL may itself contain "|"
  if (!categories[cat] || !source) return null;
  const done = visited !== '0', check = visited === '1';
  const art = source.startsWith('art:') ? source.slice(4) : null;
  const src = art ? (art in extras ? Asset.fromModule(extras[art as Extra]).uri : null) : source;
  let picture: HTMLImageElement | null = null;
  try { picture = src ? await loadImage(src) : null; } catch { picture = null; }
  const { c, ctx } = canvas(54, 64);
  const ring = done ? '#FFFFFF' : categories[cat].color;
  // soft ground shadow, then the tail and a rounded-square frame: cards on the map, never confused with characters
  ctx.fillStyle = 'rgba(40,50,45,0.22)';
  ctx.beginPath(); ctx.ellipse(27, 61, 9, 2.6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = ring;
  ctx.beginPath(); ctx.moveTo(20, 46); ctx.lineTo(27, 58); ctx.lineTo(34, 46); ctx.closePath(); ctx.fill();
  ctx.save();
  ctx.shadowColor = 'rgba(40,50,45,0.28)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2;
  ctx.beginPath(); ctx.roundRect(3, 3, 48, 46, 15); ctx.fillStyle = ring; ctx.fill();
  ctx.restore();
  ctx.beginPath(); ctx.roundRect(6.5, 6.5, 41, 39, 12); ctx.fillStyle = done ? '#F1F3F1' : '#FBFCFE'; ctx.fill();
  ctx.save();
  ctx.beginPath(); ctx.roundRect(6.5, 6.5, 41, 39, 12); ctx.clip();
  if (done) ctx.filter = 'saturate(0.35) brightness(1.05)';
  if (picture && art) {
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(picture, 27 - 16, 26 - 16, 32, 32);
  } else if (picture) {
    // cover-crop the photo into the frame
    const s = Math.min(picture.naturalWidth, picture.naturalHeight);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(picture, (picture.naturalWidth - s) / 2, (picture.naturalHeight - s) / 2, s, s, 6.5, 6.5, 41, 41);
  } else {
    glyph(ctx, categories[cat].icon, 27, 26, 20, done ? '#9AA3A0' : categories[cat].color);
  }
  ctx.restore();
  if (check) {
    ctx.fillStyle = GREEN; ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(45, 9, 7.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(41.5, 9); ctx.lineTo(44, 11.5); ctx.lineTo(48.5, 6.5); ctx.stroke();
  }
  return c;
}

/** Icons are generated on demand the first time a layer asks for them (MapLibre 6 resolver API). */
export function installIcons(map: MapLibre) {
  map.setMissingStyleImageResolver(async id => {
    if (map.hasImage(id)) return;
    const image = id.startsWith('pic|') ? await drawPicturePin(id) : draw(id);
    if (!image || map.hasImage(id)) return;
    const ctx = image.getContext('2d')!;
    map.addImage(id, ctx.getImageData(0, 0, image.width, image.height), { pixelRatio: RATIO });
  });
}
