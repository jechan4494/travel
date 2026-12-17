import type { Map as MapLibre } from 'maplibre-gl';
import { heartUrl } from './map-puppets';
import { categories } from './places';
import type { Category } from '@/types/adventure';

const RATIO = 2;
const INK = '#5B4A5E';

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w * RATIO;
  c.height = h * RATIO;
  const ctx = c.getContext('2d')!;
  ctx.scale(RATIO, RATIO);
  return { c, ctx };
}

function emoji(ctx: CanvasRenderingContext2D, glyph: string, x: number, y: number, size: number) {
  ctx.font = `${size}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(glyph, x, y + 1);
}

function poi(cat: Category) {
  const { c, ctx } = canvas(26, 26);
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = categories[cat].color;
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(13, 13, 10.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  emoji(ctx, categories[cat].emoji, 13, 13, 12);
  return c;
}

/** Saved place: a chunky pin. Visited places become a golden stamp with a check. */
function pin(cat: Category, done: boolean) {
  const { c, ctx } = canvas(44, 52);
  ctx.fillStyle = 'rgba(91,74,94,0.18)';
  ctx.beginPath(); ctx.ellipse(22, 48, 9, 3, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = done ? '#FFE08A' : categories[cat].color;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(22, 46);
  ctx.bezierCurveTo(8, 32, 4, 26, 4, 20);
  ctx.arc(22, 20, 18, Math.PI, 0);
  ctx.bezierCurveTo(40, 26, 36, 32, 22, 46);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath(); ctx.arc(22, 20, 12.5, 0, Math.PI * 2); ctx.fill();
  emoji(ctx, categories[cat].emoji, 22, 20, 15);
  if (done) {
    ctx.fillStyle = '#6CC4A1'; ctx.strokeStyle = INK; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(35, 8, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(31.5, 8); ctx.lineTo(34, 10.5); ctx.lineTo(38.5, 5.5); ctx.stroke();
  }
  return c;
}

function questMark() {
  const { c, ctx } = canvas(24, 28);
  ctx.fillStyle = '#FFD166'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(2, 2, 20, 18, 7);
  ctx.moveTo(9, 20); ctx.lineTo(12, 26); ctx.lineTo(15, 20);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = INK; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('!', 12, 12);
  return c;
}

function questDone() {
  const { c, ctx } = canvas(24, 28);
  ctx.fillStyle = '#7ACFAB'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(2, 2, 20, 18, 7);
  ctx.moveTo(9, 20); ctx.lineTo(12, 26); ctx.lineTo(15, 20);
  ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(7, 11); ctx.lineTo(11, 15); ctx.lineTo(17, 7); ctx.stroke();
  return c;
}

function searchPin() {
  const { c, ctx } = canvas(30, 30);
  ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = '#9D8DF1'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(15, 15, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  emoji(ctx, '✨', 15, 15, 13);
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
  const poiMatch = id.match(/^poi-(\w+)$/);
  if (poiMatch && cats.includes(poiMatch[1] as Category)) return poi(poiMatch[1] as Category);
  const pinMatch = id.match(/^pin-(\w+?)(-done)?$/);
  if (pinMatch && cats.includes(pinMatch[1] as Category)) return pin(pinMatch[1] as Category, !!pinMatch[2]);
  return null;
}

/** Icons are generated on demand the first time a layer asks for them (MapLibre 6 resolver API). */
export function installIcons(map: MapLibre) {
  map.setMissingStyleImageResolver(async id => {
    if (map.hasImage(id)) return;
    if (id === 'fav-heart') {
      // The heart from the couple's own effect sheet marks special places.
      const image = await map.loadImage(heartUrl());
      if (!map.hasImage(id)) map.addImage(id, image.data);
      return;
    }
    const image = draw(id);
    if (!image) return;
    const ctx = image.getContext('2d')!;
    map.addImage(id, ctx.getImageData(0, 0, image.width, image.height), { pixelRatio: RATIO });
  });
}
