// Country outlines for the exploration map, one SVG path each, from Natural Earth (public domain) as packed by world-atlas:
//   curl -L -o countries.json https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-110m.json
//   node scripts/world-shape.mjs countries.json src/features/traveler/world-shape.ts
import { readFileSync, writeFileSync } from 'node:fs';
const [, , from, to] = process.argv;
const { arcs, transform: { scale, translate }, objects } = JSON.parse(readFileSync(from, 'utf8'));
// A tenth of a degree is one unit. Same as `project` in atlas.ts.
const lines = arcs.map(arc => { let x = 0, y = 0;
  return arc.map(([dx, dy]) => { x += dx; y += dy; return [Math.round((x * scale[0] + translate[0] + 180) * 10), Math.round((84 - (y * scale[1] + translate[1])) * 10)]; }); });
const ring = ids => ids.flatMap((id, i) => { const line = id < 0 ? [...lines[~id]].reverse() : lines[id]; return i ? line.slice(1) : line; });
// Across the date line a ring goes on past the edge, and is drawn a second time on the other side.
const whole = points => { let shift = 0, last;
  const out = points.map(([x, y]) => { if (last !== undefined && Math.abs(x - last) > 1800) shift += x < last ? 3600 : -3600; last = x; return [x + shift, y]; });
  const side = out.some(([x]) => x > 3600) ? -3600 : out.some(([x]) => x < 0) ? 3600 : 0;
  return side ? [out, out.map(([x, y]) => [x + side, y])] : [out]; };
const draw = points => { let out = '', px, py;
  for (const [x, y] of points) { if (px === undefined) out = `M${x} ${y}l`; else if (x !== px || y !== py) out += `${out.endsWith('l') ? '' : ' '}${x - px} ${y - py}`; else continue; px = x; py = y; }
  return out.endsWith('l') ? '' : out.replace(/ -/g, '-') + 'z'; };
const shapes = {};
for (const g of objects.countries.geometries) {
  if (g.id === '010') continue; // Antarctica
  // Numbers to letters: 392 becomes JP. Areas without a number are drawn, and never filled in.
  const code = g.id ? Intl.getCanonicalLocales('und-' + g.id)[0].slice(4) : 'XX';
  shapes[code] = (shapes[code] ?? '') + (g.type === 'Polygon' ? [g.arcs] : g.arcs).flat().flatMap(r => whole(ring(r))).map(draw).join('');
}
writeFileSync(to, `// Made by scripts/world-shape.mjs from Natural Earth 1:110m (public domain). Do not edit.
export const shapes: Record<string, string> = ${JSON.stringify(shapes).replaceAll('","', '",\n"')};
`);
