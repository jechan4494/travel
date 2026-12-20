import type { Map as MapLibre } from 'maplibre-gl';
import { heartUrl } from './map-puppets';
import { iconPaths } from '@/components/Icon';
import { categories } from './places';
import type { Category } from '@/types/adventure';

const RATIO = 2;
const INK = '#292B35';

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
  ctx.fillStyle = done ? '#FFC857' : categories[cat].color;
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(22, 46);
  ctx.bezierCurveTo(9, 32, 5, 26, 5, 20);
  ctx.arc(22, 20, 17, Math.PI, 0);
  ctx.bezierCurveTo(39, 26, 35, 32, 22, 46);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  glyph(ctx, categories[cat].icon, 22, 20, 18, done ? INK : '#FFFFFF');
  if (done) {
    ctx.fillStyle = '#58BCA9'; ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(35, 8, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(31.5, 8); ctx.lineTo(34, 10.5); ctx.lineTo(38.5, 5.5); ctx.stroke();
  }
  return c;
}

function questMark() {
  const { c, ctx } = canvas(24, 28);
  ctx.fillStyle = '#FFC857'; ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 2;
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
  ctx.fillStyle = '#58BCA9'; ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 2;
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
  ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = '#FF766D'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(15, 15, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  glyph(ctx, 'search', 15, 15, 13, '#C7443B');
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
