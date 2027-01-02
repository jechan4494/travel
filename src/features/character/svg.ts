// The traveller as flat vector art: clean shapes, one crisp shade, small features and grown-up proportions (about 2.6
// heads), after the open avatar sets that use no outlines (DiceBear's Personas and Toon Head; no artwork is taken from
// them). Pure functions, no imports outside this folder, so the web map, native screens and Node tests share them.
//
// Canvas: 128 x 128, feet on y = 118 (the pixel sprites' CELL and BASELINE), so both kinds of character share one
// marker layout. The figure is built in layers (limbs, body, head, eyes), each with the joint it turns on: a screen can
// stack them and move each one on its own, which stays smooth, or take the whole picture in a fixed pose.
import { valueOf } from './catalog';
import { complete, type Look } from './look';
import { raised } from './move';

export type Pose = 'stand' | 'stepA' | 'stepB' | 'jump' | 'cheer';
/** front; side = turned to the viewer's right (mirror it for left); back = walking away. */
export type View = 'front' | 'side' | 'back';
export type Part = 'behind' | 'legL' | 'legR' | 'armL' | 'armR' | 'body' | 'head' | 'eyes' | 'top';
/** `hair` behind the shoulders and everything worn on the head move with the head. */
export type Layer = { part: Part; /** moves with */ joint: 'body' | 'head' | 'legL' | 'legR' | 'armL' | 'armR'; pivot: readonly [number, number]; /** where the head sits on the neck */ neck: readonly [number, number]; /** holds the face */ face?: boolean; svg: string };
export type SvgOptions = { pose?: Pose; view?: View; /** draw the ground shadow */ shadow?: boolean; /** eyes closed for a moment */ blink?: boolean };

const INK = '#2B2A33';
const rgb = (hex: string) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255] as const; };
/** `amount` of the way from one colour to another. */
function mix(from: string, to: string, amount: number) {
  const a = rgb(from), b = rgb(to);
  return '#' + a.map((v, i) => Math.round(v + (b[i]! - v) * amount).toString(16).padStart(2, '0')).join('').toUpperCase();
}
const dark = (hex: string, amount = 0.16) => mix(hex, '#1E2340', amount);
const light = (hex: string, amount = 0.3) => mix(hex, '#FFFFFF', amount);

/** Drawn a little smaller than the canvas, so ears and hats fit above the head. */
const FIT = 0.93;
const fit = (at: number, from: number) => +(from + (at - from) * FIT).toFixed(2);

/** Every layer, back to front. */
export function characterLayers(look: Look | null | undefined, view: View = 'front', options: { /** arms in front of the head */ up?: boolean; cheer?: boolean; blink?: boolean } = {}): Layer[] {
  const l = complete(look), back = view === 'back', side = view === 'side', animal = l.kind !== 'human';
  const fur = valueOf('fur', l.fur)!;
  const skin = animal ? l.kind === 'panda' ? '#F7F3EC' : fur : valueOf('skin', l.skin)!;
  const limb = l.kind === 'panda' ? '#35353F' : skin;
  const hair = valueOf('hairColor', l.hairColor)!;
  const top = valueOf('topColor', l.topColor)!;
  const bottom = l.top === 'overalls' ? top : l.bottom === 'jeans' ? '#56749E' : valueOf('bottomColor', l.bottomColor)!;
  const shape = (d: string, fill: string, more = '') => `<path d="${d}" fill="${fill}"${more}/>`;
  const line = (d: string, stroke: string, width = 1.4, more = '') => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${more}/>`;
  const dot = (x: number, y: number, r: number, fill: string) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
  const oval = (x: number, y: number, rx: number, ry: number, fill: string, more = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}"${more}/>`;
  const both = (svg: string) => `${svg}<g transform="translate(128 0) scale(-1 1)">${svg}</g>`;

  const robe = l.top === 'dress' || l.top === 'hanbok';
  const bulky = l.top === 'padding' ? 2.5 : 0;

  /* ---- Legs ---- */
  const hips = side ? [62, 66] as const : [57, 71] as const;
  const leg = (x: number, far: boolean) => {
    const bare = l.top !== 'overalls' && (l.bottom === 'shorts' || l.bottom === 'skirt') || robe;
    const tone = (c: string) => far ? dark(c, 0.2) : c;
    const shoe = { sneakers: '#F7F7F4', boots: '#7A5642', sandals: '#B98A62', loafers: '#4A352E' }[l.shoes] ?? '#F7F7F4';
    const toe = side ? 4 : 0;
    const out = [line(`M${x} 84 L${x} 109`, tone(bare ? limb : bottom), bare ? 8 : 10.5)];
    if (bare && l.bottom === 'shorts' && !robe) out.push(shape(`M${x - 6} 82 L${x + 6} 82 L${x + 6.4} 97 L${x - 6.4} 97 Z`, tone(bottom)));
    if (!bare) out.push(shape(`M${x - 5.2} 105 L${x + 5.2} 105 L${x + 5.2} 110 L${x - 5.2} 110 Z`, tone(l.bottom === 'jeans' ? light(bottom, 0.35) : bottom)));
    if (bare && l.shoes === 'sneakers') out.push(line(`M${x} 106 L${x} 111`, tone('#F7F7F4'), 8));
    if (l.shoes === 'boots') out.push(shape(`M${x - 5.8} 101 L${x + 5.8} 101 L${x + 5.6} 114 L${x - 5.6} 114 Z`, tone(shoe)));
    out.push(shape(`M${x - 6} 117.6 L${x - 6} 113 C${x - 6} 109.5 ${x - 3} 109 ${x} 109 C${x + 3} 109 ${x + 5.5 + toe * 0.6} 110.5 ${x + 6.2 + toe} 114 L${x + 6.2 + toe} 117.6 Z`, tone(shoe)),
      shape(`M${x - 6.4} 116 L${x + 6.6 + toe} 116 L${x + 6.6 + toe} 118 L${x - 6.4} 118 Z`, tone(l.shoes === 'sneakers' ? mix(top, '#D9D9D4', 0.35) : dark(shoe, 0.35))));
    if (l.shoes === 'sandals') out.push(line(`M${x - 5} 112 L${x + 5.5 + toe} 113.5`, tone(dark(shoe, 0.35)), 2));
    if (l.shoes === 'sneakers') out.push(line(`M${x - 1.6} 111.6 L${x + 2.6 + toe / 2} 111.9`, tone('#C9CBD0'), 1));
    return out.join('');
  };

  /* ---- Arms ---- */
  const sleeve = l.top === 'overalls' ? '#F7F5EF' : l.top === 'hanbok' ? top : top;
  const shoulders = side ? [65, 62] as const : [50.5 - bulky / 2, 77.5 + bulky / 2] as const;
  const short = l.top === 'tee' || l.top === 'overalls' || l.top === 'stripe' || l.top === 'dress';
  const arm = (x: number, s: -1 | 1, far: boolean) => {
    const tone = (c: string) => far ? dark(c, 0.2) : c, lean = side ? 0 : s * 3, w = 8.6 + bulky;
    const out = [dot(x + lean * 1.1, 85.5, 4.3, tone(limb))];
    if (short) out.push(line(`M${x} 61 L${x + lean} 83`, tone(limb), 7.2), line(`M${x} 60.5 L${x + lean * 0.4} 69`, tone(sleeve), 9.6), ...(l.top === 'stripe' ? [line(`M${x - 4.4} 68.6 L${x + 4.6 + lean * 0.5} 68.6`, tone(stripes), 1.8)] : []));
    else out.push(line(`M${x} 60.5 L${x + lean} 80`, tone(sleeve), l.top === 'hanbok' ? 10.5 : w), line(`M${x + lean - w / 2 + 1.2} 82.3 L${x + lean + w / 2 - 1.2} 82.3`, tone(l.top === 'hanbok' ? '#F7F5EF' : dark(sleeve, 0.16)), 2));
    return out.join('');
  };
  const stripes = l.topColor === 'white' || l.topColor === 'cream' ? '#3E5377' : '#F7F5EF';

  /* ---- Body ---- */
  const L = side ? 54 : 49 - bulky, R = side ? 74 : 79 + bulky, mid = side ? 67 : 64;
  /** Shoulders to `hem`, `flare` wider there. */
  const torso = (hem: number, flare = 0) => `M${L} 62 C${L} 56.5 ${L + 5} 54.6 ${side ? 60 : 58.5} 53.6 L${side ? 69 : 69.5} 53.6 C${R - 5} 54.6 ${R} 56.5 ${R} 62 L${R + flare} ${hem - 1.5} Q${R + flare} ${hem} ${R + flare - 1.5} ${hem} L${L - flare + 1.5} ${hem} Q${L - flare} ${hem} ${L - flare} ${hem - 1.5} Z`;
  /** The side away from the light. */
  const shade = (hem: number, flare = 0) => `M${R - 7} 55.6 C${R - 2} 56.5 ${R} 58 ${R} 62 L${R + flare} ${hem - 1.5} Q${R + flare} ${hem} ${R + flare - 1.5} ${hem} L${R - 6 + flare * 0.5} ${hem} C${R - 4} ${hem - 10} ${R - 4} 66 ${R - 7} 55.6 Z`;
  const cloth = (hex: string, hem: number, flare = 0) => shape(torso(hem, flare), hex) + shape(shade(hem, flare), dark(hex, 0.12));
  const body: string[] = [];
  const pack = mix(top, '#4B3A38', 0.55);
  const neck = `<rect x="${side ? 59.5 : 59}" y="44" width="10" height="13" rx="4" fill="${skin}"/>` + (back ? '' : shape(`M${side ? 59.5 : 59} 49 Q${mid} 54.5 69 49 L69 52.5 Q${mid} 57 ${side ? 59.5 : 59} 52.5 Z`, dark(skin, 0.14)));
  if (!robe && l.top !== 'overalls') {
    if (l.bottom === 'skirt') body.push(shape(`M${L + 1.5} 80 L${R - 1.5} 80 L${R + 4} 97 Q${mid} 99.5 ${L - 4} 97 Z`, bottom), line(`M${mid - 7} 85 L${mid - 9} 97.6 M${mid} 85 L${mid} 98.4 M${mid + 7} 85 L${mid + 9} 97.6`, dark(bottom, 0.14), 1.1));
    else body.push(shape(`M${L + 1} 80 L${R - 1} 80 L${R - 1} 88 Q${mid} 91 ${L + 1} 88 Z`, bottom));
  }
  const collar = (hex: string, width = 2.6) => line(`M${side ? 60 : 58.5} 54.2 Q${mid} ${back ? 55.5 : 60} 69.5 54.2`, hex, width);
  const deep = dark(top, 0.2);
  switch (l.top) {
    case 'hoodie': body.push(oval(side ? 62 : 64, 55, side ? 11 : 13.5, 6, deep), neck, cloth(top, 85), back ? shape('M52 55 C52 69 76 69 76 55 Q64 60 52 55 Z', dark(top, 0.1)) : line(`M${mid - 9} 54.5 Q${mid} 63 ${mid + 9} 54.5`, light(top, 0.14), 4.4)
      + line(`M${mid - 3.4} 60 L${mid - 3.8} 67 M${mid + 3.4} 60 L${mid + 3.8} 67`, '#F7F5EF', 1.2) + shape(`M${mid - 8} 82 L${mid - 6} 74 L${mid + 6} 74 L${mid + 8} 82 Z`, dark(top, 0.1)), line(`M${L + 1.5} 84 L${R - 1.5} 84`, deep, 2)); break;
    case 'shirt': body.push(neck, cloth(top, 86), back ? '' : line(`M${mid} 58 L${mid} 85`, dark(top, 0.14), 1) + [64, 71, 78].map(y => dot(mid, y, 0.9, dark(top, 0.3))).join(''), back ? collar(light(top, 0.35), 3) : shape(`M${mid - 6} 52.8 L${mid} 58.4 L${mid - 5.5} 62 L${mid - 8.5} 55 Z M${mid + 6} 52.8 L${mid} 58.4 L${mid + 5.5} 62 L${mid + 8.5} 55 Z`, light(top, 0.45))); break;
    case 'sweater': body.push(neck, cloth(top, 85), collar(dark(top, 0.12), 3.6), line(`M${L + 1.5} 83.4 L${R - 1.5} 83.4`, dark(top, 0.12), 3), line([-8, 0, 8].map(x => `M${mid + x} 65 L${mid + x} 79`).join(' '), light(top, 0.2), 1.3)); break;
    case 'dress': body.push(neck, shape(`M${L} 62 C${L} 56.5 ${L + 5} 54.6 58.5 53.6 L69.5 53.6 C${R - 5} 54.6 ${R} 56.5 ${R} 62 L${R - 2.5} 76 C${R + 1} 86 ${R + 6} 96 ${R + 6.5} 101 Q${mid} 104.5 ${L - 6.5} 101 C${L - 6} 96 ${L - 1} 86 ${L + 2.5} 76 Z`, top),
      shape(`M${R - 7} 55.6 C${R - 2} 56.5 ${R} 58 ${R} 62 L${R - 2.5} 76 C${R + 1} 86 ${R + 6} 96 ${R + 6.5} 101 L${R - 3} 102.4 C${R - 4} 90 ${R - 7} 80 ${R - 7} 76 Z`, dark(top, 0.12)), line(`M${L + 3} 76 Q${mid} 78.5 ${R - 3} 76`, deep, 1.6), collar(light(top, 0.4), 2)); break;
    case 'jacket': body.push(neck, back ? '' : shape(`M${mid - 7} 54 L${mid + 7} 54 L${mid + 6} 84 L${mid - 6} 84 Z`, '#F7F5EF') + collar('#E3E1DA', 1.6), back ? cloth(top, 86) + collar(deep, 3) : shape(torso(86), top, ` fill-rule="evenodd"`).replace('Z"', `Z M${mid - 4.5} 53 L${mid + 4.5} 53 L${mid + 5} 87 L${mid - 5} 87 Z"`) + shape(shade(86), dark(top, 0.12)) + shape(`M${mid - 5.5} 53 L${mid - 9.5} 55 L${mid - 8} 66 L${mid - 4.6} 72 Z M${mid + 5.5} 53 L${mid + 9.5} 55 L${mid + 8} 66 L${mid + 4.6} 72 Z`, dark(top, 0.18))); break;
    case 'overalls': body.push(neck, cloth('#F7F5EF', 84), collar('#E3E1DA', 1.8), shape(`M${L + 0.5} 76 L${mid - 9} 76 L${mid - 8} 65 L${mid + 8} 65 L${mid + 9} 76 L${R - 0.5} 76 L${R - 0.5} 88 Q${mid} 91 ${L + 0.5} 88 Z`, top), line(`M${mid - 7} 66 L${mid - 8.5} 55.5 M${mid + 7} 66 L${mid + 8.5} 55.5`, top, 3.2),
      back ? '' : dot(mid - 6.5, 67, 1.1, '#EDC670') + dot(mid + 6.5, 67, 1.1, '#EDC670') + line(`M${mid - 4} 71 L${mid + 4} 71 L${mid + 3.5} 76 L${mid - 3.5} 76 Z`, dark(top, 0.2), 1)); break;
    case 'stripe': body.push(neck, cloth(top, 85), line([64, 70, 76, 82].map(y => `M${L + 0.9} ${y} L${R - 0.9} ${y}`).join(' '), stripes, 2, ' stroke-linecap="butt"').replace(' stroke-linecap="round"', ''), collar(dark(top, 0.1), 2)); break;
    case 'padding': body.push(neck, cloth(top, 86), line(`M${L + 1} 66 L${R - 1} 66 M${L + 1} 73 L${R - 1} 73 M${L + 1} 80 L${R - 1} 80`, dark(top, 0.15), 1.3), back ? '' : line(`M${mid} 55 L${mid} 85`, dark(top, 0.3), 1.3), shape(`M${mid - 9} 57 L${mid - 7.5} 49.5 Q${mid} 53 ${mid + 7.5} 49.5 L${mid + 9} 57 Q${mid} 61 ${mid - 9} 57 Z`, light(top, 0.12))); break;
    case 'raincoat': body.push(oval(side ? 62 : 64, 55, side ? 10.5 : 13, 5.5, deep), neck, cloth(top, 97, 3), back ? '' : line(`M${mid} 58 L${mid} 96`, dark(top, 0.16), 1.2) + [66, 75, 84].map(y => dot(mid - 3, y, 1.1, dark(top, 0.4))).join('') + line(`M${mid + 7} 82 L${mid + 12} 82 M${mid - 12} 82 L${mid - 7} 82`, dark(top, 0.18), 1.4), collar(light(top, 0.15), 3.6)); break;
    case 'hanbok': {
      const skirt = valueOf('bottomColor', l.bottomColor)!;
      body.push(neck, shape(`M${L + 2} 68 L${R - 2} 68 C${R + 4} 82 ${R + 9} 98 ${R + 9} 105 Q${mid} 110 ${L - 9} 105 C${L - 9} 98 ${L - 4} 82 ${L + 2} 68 Z`, skirt), line(`M${mid - 7} 73 L${mid - 13} 105 M${mid} 73 L${mid} 107 M${mid + 7} 73 L${mid + 13} 105`, dark(skirt, 0.12), 1.2), cloth(top, 72));
      if (!back) body.push(line(`M${mid - 5.5} 53.6 L${mid + 1} 63 L${mid + 6} 53.6`, '#F7F5EF', 2.6), line(`M${mid + 1} 64 C${mid - 5} 62 ${mid - 6} 68 ${mid} 66.5 M${mid + 1} 65 L${mid + 4.5} 82 M${mid + 1} 65 L${mid - 1} 79`, '#B9434A', 2)); else body.push(collar('#F7F5EF', 2.4));
      break;
    }
    default: body.push(neck, cloth(top, 85), collar(dark(top, 0.14), 2.2));
  }
  // What hangs over the clothes.
  if (l.bag === 'backpack') body.push(back ? `<rect x="50.5" y="57" width="27" height="29" rx="7" fill="${pack}"/><rect x="54" y="71" width="20" height="11.5" rx="3.5" fill="${light(pack, 0.14)}"/>` + line('M60 57 Q64 53 68 57', dark(pack, 0.3), 2) + line('M56 66 L72 66', dark(pack, 0.3), 1.2)
    : side ? line('M60 56 Q57.5 66 60 76', pack, 3.6) : line('M55 55.5 Q53 66 54 77 M73 55.5 Q75 66 74 77', pack, 3.4));
  if (l.bag === 'crossbody') body.push(line(`M${L + 4} 56 L${R - 2} 80`, '#6B4A3A', 1.8), back ? '' : `<rect x="${R - 9}" y="77" width="14" height="10.5" rx="3" fill="#A06F4E"/>` + shape(`M${R - 9} 80 Q${R - 9} 77 ${R - 6} 77 L${R + 2} 77 Q${R + 5} 77 ${R + 5} 80 L${R - 2} 83.5 Z`, '#8A5D40') + dot(R - 2, 83, 0.9, '#EDC670'));
  if (l.bag === 'camera') body.push(back ? line('M57 55 Q64 58 71 55', '#3B3E47', 1.8) : line(`M${mid - 6} 55 L${mid - 5} 69 M${mid + 6} 55 L${mid + 5} 69`, '#3B3E47', 1.5) + `<rect x="${mid - 7.5}" y="68" width="15" height="10" rx="2.4" fill="#3B3E47"/><rect x="${mid - 3}" y="66.4" width="6" height="3" rx="1" fill="#3B3E47"/>` + dot(mid, 73, 3.4, '#C9CBD0') + dot(mid, 73, 2.2, '#4B6A94') + dot(mid + 5.3, 70.4, 0.8, '#EDC670'));
  if (l.accessory === 'scarf') body.push(line(`M${mid - 8} 53 Q${mid} 58.5 ${mid + 8} 53`, '#C74E49', 6.4), back ? '' : line(`M${mid + 6} 56 L${mid + 8} 72`, '#B04440', 5.4) + line(`M${mid + 5.6} 71.6 L${mid + 10} 71`, '#F2E8D5', 1.4));

  /* ---- Behind everything ---- */
  const behind: string[] = [];
  if (l.bag === 'backpack' && !back) behind.push(side ? `<rect x="44" y="56" width="16" height="29" rx="6.5" fill="${pack}"/><rect x="42.5" y="70" width="9" height="12" rx="3.5" fill="${dark(pack, 0.14)}"/>` : `<rect x="46" y="54" width="36" height="28" rx="8" fill="${dark(pack, 0.1)}"/>`);
  if (l.bag === 'suitcase') behind.push(line('M94 88 L94 70 L104 70 L104 88', '#7E838E', 1.8), '<rect x="87.5" y="86" width="23" height="28" rx="4" fill="#D9925A"/><rect x="103" y="86" width="7.5" height="28" rx="4" fill="#BD7A46"/>', line('M93.5 90 L93.5 110 M99 90 L99 110 M104.5 90 L104.5 110', '#F0B789', 1.2), dot(92, 116, 2, INK), dot(106, 116, 2, INK));
  if (l.bag === 'balloon') behind.push(line('M82 85 C90 70 96 56 99 41', '#A6A7AE', 0.9), shape('M97 42.5 L101.5 42.5 L99.2 38.5 Z', '#C74E49'), oval(99.5, 26, 11, 13.5, '#DB6A60'), shape('M93 20 C94 16 97 14.5 99 14.5 C97 17 95.5 20 95.5 23.5 C94 23 93 22 93 20 Z', '#EFA59B'));
  const tail: Record<string, string> = {
    cat: line('M76 84 C92 90 98 76 91 66', dark(fur, 0.08), 5), fox: shape('M74 82 C88 96 106 86 102 64 C98 70 88 68 76 76 Z', fur) + shape('M102.5 73 C104 68 102 64 102 64 C99 68 95 69 92.5 69.5 C95 75 99 76 102.5 73 Z', '#F7F3EC'),
    puppy: shape('M75 80 C86 82 92 74 89 65 C85 65 80 71 74 73 Z', dark(fur, 0.06)), rabbit: dot(79, 82, 5, '#FFFFFF'), chick: shape('M74 76 L87 80 L75 85 Z', fur), penguin: shape('M74 78 L86 84 L74 86 Z', fur),
  };
  const tailSvg = (side ? `<g transform="translate(128 0) scale(-1 1)">${tail[l.kind] ?? ''}</g>` : tail[l.kind]) ?? '';
  if (back) body.push(tailSvg); else behind.push(tailSvg);
  if (l.bag === 'tote') body.push(line(`M${R - 3} 57 L${R + 1} 78`, '#CDB58C', 2), `<rect x="${R - 6}" y="76" width="17" height="18" rx="2" fill="#EFE2C6"/>` + line(`M${R - 1} 84 L${R + 6} 84 M${R - 1} 87.5 L${R + 3} 87.5`, '#9A7A5D', 1.3));

  /* ---- Head ---- */
  // The face is the part of the head the hair leaves open: turned aside, that opening moves and narrows.
  const x0 = side ? 54.5 : 46.5, x1 = side ? 82.3 : 81.5;
  const X = (u: number) => +(x0 + u * (x1 - x0)).toFixed(1);
  const jaw = ` C${x1} 42 ${side ? 76.5 : 74.5} 50.6 ${side ? 67.5 : 64} 50.6 C${side ? 59 : 53.5} 50.6 ${x0} 42 ${x0} 31 Z`;
  const skull = 'M45.5 30 C45 16 52.5 9.5 64 9.5 C75.5 9.5 83 16 82.5 30 C82.5 42 74.5 50.6 64 50.6 C53.5 50.6 45.5 42 45.5 30 Z';
  const round = 'M44 30.5 C43.5 16.5 51.5 9.5 64 9.5 C76.5 9.5 84.5 16.5 84 30.5 C84 43.5 75.5 50 64 50 C52.5 50 44 43.5 44 30.5 Z';
  const hairBack: string[] = [], head: string[] = [], over: string[] = [];
  const hd = dark(hair, 0.16), hl = light(hair, hair === '#26242B' ? 0.14 : 0.16);
  const soft = light(mix(fur, '#E89AA4', 0.4), 0.15);
  if (!animal) {
    // Falls behind the shoulders (and in front of them, seen from the back).
    const fall = { long: 'M44 30 C41 52 42 66 46 74 Q64 78 82 74 C86 66 87 52 84 30 Z', hime: 'M43.5 30 C42 52 42.5 66 43.5 73 L84.5 73 C85.5 66 86 52 84.5 30 Z', wavy: 'M44 28 C36 42 42 48 38.5 57 C36 66 43 73 50 70.5 C58 74 70 74 78 70.5 C85 73 92 66 89.5 57 C86 48 92 42 84 28 Z',
      bob: 'M43.5 28 C40 42 41.5 50 46 53.5 L82 53.5 C86.5 50 88 42 84.5 28 Z', braids: 'M46 28 L46 46 L82 46 L82 28 Z' }[l.hair];
    if (fall) hairBack.push(shape(fall, back || l.hair === 'hime' ? hair : hd));
    const plait = [47, 54.5, 61.5, 68].map((y, i) => oval(43.5 - i * 0.4, y, 4.6 - i * 0.35, 4.6, i % 2 ? hd : hair)).join('') + dot(42.3, 73, 1.9, '#C74E49') + shape('M40 74 Q42.3 81 44.6 74 Z', hair);
    if (l.hair === 'braids') (back ? over : hairBack).push(both(plait));
    if (l.hair === 'ponytail') (back ? over : hairBack).push(back ? shape('M58 20 C53 38 55 56 64 64 C73 56 75 38 70 20 Z', hd) + line('M59.5 21 Q64 23 68.5 21', '#C74E49', 2.6) : side ? shape('M50 15 C34 13 32 34 39 50 C43 46 41 34 52 27 Z', hd) : shape('M78 15 C94 15 95 36 88 52 C84 47 86 34 76 26 Z', hd));
    if (l.hair === 'twin') hairBack.push(both(shape('M47 22 C32 23 31 46 38 58 C43 52 41 40 50 33 Z', hair)));
    if (l.hair === 'bun') hairBack.push(oval(side ? 57 : 64, 6, 7.5, 6.5, hair), line(`M${side ? 53 : 60} 10 Q${side ? 57 : 64} 12 ${side ? 61 : 68} 10`, hd, 1.6));
    if (l.hair === 'buns') hairBack.push(both(dot(48.5, 11, 6.6, hair) + line('M45 9 Q47 6.5 50 7', hl, 1.3)));
    if (!back && !side) head.push(both(oval(46, 33, 3, 4, dark(skin, 0.06))));
    const bottomEdge = { long: 46, hime: 52, bob: 50, wavy: 46, buzz: 31 }[l.hair] ?? 36;
    const volume = l.hair === 'buzz' ? 'M45.3 32 C44 16 52 8.6 64 8.6 C76 8.6 84 16 82.7 32 Z'
      : l.hair === 'curly' ? [[46, 29], [46, 20], [52, 12.5], [60, 9], [69, 9], [77, 13], [82, 20.5], [82, 29]].map(([x, y]) => `M${x! - 6.2} ${y} a6.2 6.2 0 1 0 12.4 0 a6.2 6.2 0 1 0 -12.4 0 Z`).join(' ') + ' M46 30 L82 30 L82 18 L64 8 L46 18 Z'
      : l.hair === 'spiky' ? 'M44 34 C42 28 42 22 43 18 L46 19 L46 10 L52 13 L55 4 L61 9.5 L67 2.5 L70 9 L78 5.5 L78.5 13 L85 12.5 L83 20 C86 25 85.5 30 84 34 Z'
        : `M44 ${bottomEdge} C43.6 34 43.4 32 43.6 28 C44 13.5 52 6.8 64.5 6.8 C77 6.8 84 13.5 84.4 28 C84.6 32 84.4 34 84 ${bottomEdge} Z`;
    if (back) {
      head.push(shape(skull, hair), shape(volume, hair), shape(`M45 32 C46 43 54 ${l.hair === 'buzz' ? 40 : 49} 64 ${l.hair === 'buzz' ? 40 : 49} C74 ${l.hair === 'buzz' ? 40 : 49} 82 43 83 32 Z`, hair), line('M64 11 C60 16 59 22 60 28', hd, 1.1));
      if (fall) over.push(shape(fall, hair), l.hair === 'bob' || l.hair === 'braids' ? '' : line('M56 40 L55 66 M64 42 L64 68 M72 40 L73 66', hd, 1.1));
    } else {
      const lines: Record<string, string> = {
        short: `C${X(0)} 26 ${X(0.03)} 23 ${X(0.1)} 20.5 C${X(0.3)} 25 ${X(0.62)} 24 ${X(0.8)} 18 C${X(0.92)} 21 ${X(1)} 25 ${x1} 31`,
        sidepart: `C${X(0)} 25 ${X(0.06)} 20 ${X(0.2)} 16.5 C${X(0.42)} 23 ${X(0.8)} 21 ${X(0.94)} 23 C${X(1)} 25 ${X(1)} 28 ${x1} 31`,
        bob: `L${X(0.05)} 37 C${X(0.02)} 28 ${X(0.14)} 22 ${X(0.26)} 16 C${X(0.5)} 24 ${X(0.82)} 23 ${X(0.93)} 29 L${X(0.95)} 37 L${x1} 31`,
        hime: `L${X(0.07)} 38 L${X(0.08)} 25.5 L${X(0.92)} 25.5 L${X(0.93)} 38 L${x1} 31`,
        long: `L${X(0.04)} 36 C${X(0.02)} 27 ${X(0.2)} 20 ${X(0.5)} 14.5 C${X(0.8)} 20 ${X(0.98)} 27 ${X(0.96)} 36 L${x1} 31`,
        wavy: `L${X(0.04)} 36 C${X(0.02)} 28 ${X(0.18)} 24 ${X(0.34)} 15.5 C${X(0.6)} 22 ${X(0.98)} 24 ${X(0.95)} 36 L${x1} 31`,
        curly: `C${X(0)} 27 ${X(0.05)} 24 ${X(0.1)} 23 C${X(0.18)} 26 ${X(0.28)} 24 ${X(0.32)} 21 C${X(0.42)} 25 ${X(0.56)} 24 ${X(0.6)} 20.5 C${X(0.7)} 25 ${X(0.86)} 25 ${X(0.9)} 22 C${X(0.97)} 24 ${X(1)} 27 ${x1} 31`,
        spiky: `C${X(0)} 27 ${X(0.04)} 24 ${X(0.08)} 21 L${X(0.18)} 26 L${X(0.28)} 19.5 L${X(0.42)} 26.5 L${X(0.52)} 19.5 L${X(0.68)} 26 L${X(0.76)} 19.5 L${X(0.9)} 25 C${X(0.97)} 26 ${X(1)} 28 ${x1} 31`,
        buzz: `C${X(0)} 23 ${X(0.14)} 17.5 ${X(0.5)} 17.5 C${X(0.86)} 17.5 ${X(1)} 23 ${x1} 31`,
      };
      const swept = `C${X(0)} 26 ${X(0.05)} 21 ${X(0.16)} 18.5 C${X(0.34)} 23 ${X(0.48)} 20 ${X(0.54)} 15 C${X(0.64)} 21 ${X(0.9)} 20 ${X(0.95)} 25 C${X(0.99)} 27 ${X(1)} 29 ${x1} 31`;
      const edge = `M${x0} 31 ${lines[l.hair] ?? swept}${jaw}`;
      if (side) head.push(shape(l.hair === 'buzz' ? skull : 'M43.6 28 C43.4 41 49 50.4 60 50.6 L66 30 Z M45.5 30 L64 50.6 L82.5 30 Z', hair));
      head.push(shape(volume, hair));
      // The fringe throws one clean shade on the forehead.
      head.push(shape(edge, dark(skin, 0.13)), `<g transform="translate(0 3.54) scale(1 0.93)">${shape(edge, skin)}</g>`);
      if (side) head.push(oval(54.5, 33.5, 3, 4, skin) + line('M53.8 32 Q55.6 33 54.6 35', dark(skin, 0.2), 0.9));
      if (l.hair !== 'buzz') head.push(line(`M${side ? 51 : 52} 15 Q${side ? 54 : 56} 10.8 ${side ? 61 : 63} 10.2`, hl, 2.2));
      if (l.hair === 'twin' ) head.push(both(dot(47, 24, 2, '#C74E49')));
    }
  } else {
    const fd = dark(fur, 0.1);
    const ears: Record<string, string> = {
      bear: both(dot(49, 13, 6, fur) + (back ? '' : dot(49.3, 13.6, 3.2, soft))), panda: both(dot(49, 13, 6, '#35353F')), hamster: both(dot(50, 12.5, 5, fur) + (back ? '' : dot(50.2, 13, 2.8, soft))),
      koala: both(dot(45, 19, 8.6, fur) + (back ? '' : dot(45.4, 20, 5.2, soft))),
      rabbit: [[55, -8], [73, 8]].map(([x, turn]) => `<g transform="rotate(${turn} ${x} 16)">${oval(x!, 4, 4.4, 12.5, fur)}${back ? '' : oval(x!, 5.5, 2.1, 8.6, soft)}</g>`).join(''),
      cat: both(shape('M46.5 22 L47 6 Q47.6 4.4 49 5.4 L59.5 13 Z', fur) + (back ? '' : shape('M49 17 L49.3 9.5 L55 13.6 Z', soft))), fox: both(shape('M46 23 L46 3.5 Q46.6 2 48 3 L60 13 Z', fur) + (back ? '' : shape('M48.5 16 L48.7 7.5 L55 13 Z', '#4A352E'))),
    };
    hairBack.push(ears[l.kind] ?? '');
    if (l.kind === 'frog') head.push(both(dot(52.5, 12, 6.4, fur)));
    head.push(shape(round, skin));
    const s = side ? 5 : 0, at = (svg: string) => `<g transform="translate(${s} 0)">${svg}</g>`;
    const nose = (hex = '#35303A', w = 2.5) => shape(`M${64 - w} 33.6 Q64 32.2 ${64 + w} 33.6 Q${64 + w * 0.5} 36.6 64 36.6 Q${64 - w * 0.5} 36.6 ${64 - w} 33.6 Z`, hex);
    if (!back) switch (l.kind) {
      case 'bear': head.push(at(oval(64, 38, 8.6, 7, light(fur, 0.55)) + nose())); break;
      case 'puppy': head.push(shape(side ? 'M69 10 C78 11 83 19 82.5 31 C80 35 73 34 71 29 C69.5 24 70 16 69 10 Z' : 'M66 9.6 C77 9.6 83 17 82.5 31 C80 35 72 35 69.5 30 C67.5 25 68 15 66 9.6 Z', dark(mix(fur, '#8A5A3C', 0.45), 0.02)), at(oval(64, 38, 8.6, 7.2, '#F7F3EC') + nose())); break;
      case 'panda': head.push(at(`<ellipse cx="55.5" cy="30.5" rx="4.6" ry="5.6" transform="rotate(20 55.5 30.5)" fill="#35353F"/><ellipse cx="72.5" cy="30.5" rx="4.6" ry="5.6" transform="rotate(-20 72.5 30.5)" fill="#35353F"/>` + nose())); break;
      case 'koala': head.push(at(oval(64, 35, 3.4, 5, '#35303A'))); break;
      case 'fox': head.push(shape(side ? 'M48 36 C56 32 64 34 69 39 C73 34 79 32 83.8 34 C82 44 75 50 64 50 C56 50 50 45 48 36 Z' : 'M44.3 34 C51 31 59 34 64 39.5 C69 34 77 31 83.7 34 C82 44.5 74.5 50 64 50 C53.5 50 46 44.5 44.3 34 Z', '#F7F3EC'), at(nose())); break;
      case 'penguin': head.push(at('<path d="M64 21 C60 15 50 18 50 30 C50 41 56 48 64 48 C72 48 78 41 78 30 C78 18 68 15 64 21 Z" fill="#F7F3EC"/>' + shape('M59.5 35.5 Q64 32 68.5 35.5 L64 39.8 Z', '#E2954A'))); break;
      case 'chick': head.push(at(shape('M59 35.5 Q64 31.6 69 35.5 L64 40.4 Z', '#DE8B3F') + line('M59.6 35.7 L68.4 35.7', '#B96F2E', 0.9))); break;
      case 'cat': head.push(line(`M${60 + s} 11.5 L${60.5 + s} 17 M${64 + s} 10.5 L${64 + s} 17.5 M${68 + s} 11.5 L${67.5 + s} 17`, dark(fur, 0.28), 1.8), at(oval(64, 38, 7.8, 5.8, light(fur, 0.5)) + nose('#C77682', 1.9))); break;
      case 'rabbit': head.push(at(nose('#C77682', 1.8))); break;
      case 'hamster': head.push(at(oval(64, 40, 12.5, 8.5, '#F7F3EC') + nose('#C77682', 1.7))); break;
    }
    head.push(shape('M78.5 14.5 C83 18 84.3 24 84 30.5 C84 43.5 75.5 50 64 50 C75 47.5 80.5 39 80.5 28 C80.5 22.5 80 18 78.5 14.5 Z', l.kind === 'panda' ? dark('#F7F3EC', 0.07) : fd, l.kind === 'fox' || l.kind === 'hamster' ? ' opacity="0.35"' : ''));
    if (l.kind === 'puppy') over.push(both(shape('M50 12 C42 11 37 21 39.5 33 C41 38 46 38 47.5 33 C48.5 26 50 20 54 14 Z', dark(mix(fur, '#8A5A3C', 0.5), 0.02))));
    if (l.kind === 'chick' && l.hat === 'none') over.push(line('M64 10 Q62 5 58 4.5 M64 10 Q65 4 69 3', fur, 2.8));
    if (l.kind === 'hamster' && !back) head.push(shape('M58 9.9 Q64 8.6 70 9.9 L66 19 Q64 21 62 19 Z', dark(fur, 0.14)));
  }

  /* ---- Face ---- */
  const s = side ? 5 : 0, frog = l.kind === 'frog';
  const eyes: string[] = [];
  if (!back) {
    const ey = frog ? 12 : 31, gap = frog ? 11 : 7.6, white = l.kind === 'panda' ? '#F7F3EC' : INK;
    const xs = frog ? [53 + s * 0.4, 75 + s * 0.4] : [64 - gap + s, 64 + gap + s - (side ? 1 : 0)];
    const open = (x: number, big = 1) => oval(x, ey, 2.05 * big, 2.7 * big, l.kind === 'panda' ? '#F7F3EC' : INK) + dot(x + 0.7, ey - 0.9, 0.72 * big, l.kind === 'panda' ? '#35353F' : '#FFFFFF');
    const arc = (x: number, up: boolean) => line(`M${x - 2.7} ${ey + (up ? 0.9 : -0.3)} Q${x} ${ey + (up ? -2.9 : 2.3)} ${x + 2.7} ${ey + (up ? 0.9 : -0.3)}`, white, 1.5);
    if (frog) head.push(xs.map(x => dot(x, 12, 4.4, '#F7F3EC')).join(''));
    const shut = options.blink && !['grin', 'sleepy', 'calm'].includes(l.face);
    eyes.push(shut ? xs.map(x => arc(x, false)).join('') : l.face === 'grin' ? xs.map(x => arc(x, true)).join('') : l.face === 'sleepy' || l.face === 'calm' ? xs.map(x => arc(x, false)).join('')
      : l.face === 'wink' ? open(xs[0]!) + arc(xs[1]!, true) : xs.map(x => open(x, l.face === 'surprised' || l.face === 'sparkle' ? 1.2 : 1)).join('')
        + (l.face === 'sparkle' ? xs.map(x => dot(x - 0.8, ey + 1.1, 0.55, '#FFFFFF')).join('') : ''));
    // Brows make it a person rather than a doll.
    if (!animal) {
      const raise = l.face === 'surprised' ? -1.6 : 0, b = dark(hair, 0.1);
      head.push(line(l.face === 'shy' ? `M${xs[0]! - 2.6} 26.8 L${xs[0]! + 2.6} 25.6 M${xs[1]! - 2.6} 25.6 L${xs[1]! + 2.6} 26.8` : `M${xs[0]! - 3} ${26.4 + raise} Q${xs[0]} ${24.9 + raise} ${xs[0]! + 2.8} ${25.9 + raise} M${xs[1]! - 2.8} ${25.9 + raise} Q${xs[1]} ${24.9 + raise} ${xs[1]! + 3} ${26.4 + raise}`, b, 1.35));
      head.push(line(side ? 'M70.5 34.5 L72 37 L70 37.4' : 'M63.8 35 Q65.6 37.2 63.4 37.4', dark(skin, 0.26), 1.1));
    }
    const mx = 64 + s, my = animal ? 39.6 : 42, lip = animal ? '#35303A' : mix(skin, '#8E2F3A', 0.62);
    const beak = l.kind === 'penguin' || l.kind === 'chick';
    if (!beak) {
      if (options.cheer || l.face === 'grin' || l.face === 'sparkle') head.push(shape(`M${mx - 4.2} ${my - 1.2} Q${mx} ${my - 0.2} ${mx + 4.2} ${my - 1.2} Q${mx + 3.4} ${my + 3.6} ${mx} ${my + 3.6} Q${mx - 3.4} ${my + 3.6} ${mx - 4.2} ${my - 1.2} Z`, '#8E3842') + shape(`M${mx - 3.6} ${my - 0.95} Q${mx} ${my - 0.1} ${mx + 3.6} ${my - 0.95} L${mx + 3.2} ${my + 0.5} Q${mx} ${my + 1.1} ${mx - 3.2} ${my + 0.5} Z`, '#FFFFFF'));
      else if (l.face === 'surprised') head.push(oval(mx, my + 0.8, 1.7, 2.2, '#8E3842'));
      else if (l.face === 'tongue') head.push(shape(`M${mx - 0.8} ${my + 0.9} L${mx + 3} ${my + 0.5} Q${mx + 3.2} ${my + 4} ${mx + 1.1} ${my + 4} Q${mx - 0.8} ${my + 4} ${mx - 0.8} ${my + 0.9} Z`, '#DF7F8B') + line(`M${mx - 3.4} ${my} Q${mx} ${my + 2.2} ${mx + 3.6} ${my - 0.2}`, lip, 1.4));
      else if (l.face === 'kitty') head.push(line(`M${mx - 3.4} ${my - 0.4} Q${mx - 1.7} ${my + 2} ${mx} ${my - 0.4} Q${mx + 1.7} ${my + 2} ${mx + 3.4} ${my - 0.4}`, lip, 1.3));
      else if (l.face === 'calm' || l.face === 'sleepy') head.push(line(`M${mx - 2.4} ${my + 0.4} L${mx + 2.4} ${my + 0.4}`, lip, 1.4));
      else if (frog) head.push(line(`M${mx - 9} 33 Q${mx} 41 ${mx + 9} 33`, dark(fur, 0.6), 1.5));
      else head.push(line(`M${mx - 3.4} ${my - 0.4} Q${mx} ${my + 2.6} ${mx + 3.4} ${my - 0.4}`, lip, 1.4));
    }
    const blush = l.accessory === 'blush' || l.face === 'shy' ? 0.55 : 0.2;
    head.push([51.5 + s * 1.4, 76.5 + s * 0.5].map(x => oval(x, 38, 3.2, 2, '#E2735F', ` opacity="${animal ? blush * 0.9 : blush}"`)).join(''));
    if (l.accessory === 'freckles') head.push([-11.5, -8.5, 8.5, 11.5].map((x, i) => dot(mx + x, i % 3 ? 37.4 : 36.4, 0.6, dark(skin, 0.4))).join(''));
    if (l.accessory === 'star') over.push(shape(`M${75 + s * 0.5} 34.6 l1.2 2.5 2.7 .3 -2 1.9 .5 2.7 -2.4 -1.3 -2.4 1.3 .5 -2.7 -2 -1.9 2.7 -.3 Z`, '#EDC670'));
    if (l.accessory === 'glasses') over.push(xs.map(x => `<circle cx="${x}" cy="${ey + 0.3}" r="5.2" fill="#FFFFFF" fill-opacity="0.16" stroke="#3B3E47" stroke-width="1.5"/>`).join('') + line(`M${xs[0]! + 5.2} ${ey - 0.4} Q${(xs[0]! + xs[1]!) / 2} ${ey - 1.8} ${xs[1]! - 5.2} ${ey - 0.4}`, '#3B3E47', 1.5));
    if (l.accessory === 'sunglasses') over.push(xs.map(x => shape(`M${x - 5.6} ${ey - 3.4} L${x + 5.6} ${ey - 3.4} Q${x + 5.8} ${ey + 4.4} ${x} ${ey + 4.4} Q${x - 5.8} ${ey + 4.4} ${x - 5.6} ${ey - 3.4} Z`, '#2B2E38') + line(`M${x - 3} ${ey - 1.2} L${x - 0.6} ${ey - 1.6}`, '#7F8796', 1.1)).join('') + line(`M${xs[0]! + 5} ${ey - 2.6} L${xs[1]! - 5} ${ey - 2.6}`, '#2B2E38', 1.7));
    if (l.accessory === 'heart') over.push(xs.map(x => shape(`M${x} ${ey + 5} C${x - 8.5} ${ey - 0.6} ${x - 4.6} ${ey - 6} ${x} ${ey - 2.6} C${x + 4.6} ${ey - 6} ${x + 8.5} ${ey - 0.6} ${x} ${ey + 5} Z`, '#C74E6A', ' fill-opacity="0.72"')).join('') + line(`M${xs[0]! + 4.4} ${ey - 2.4} L${xs[1]! - 4.4} ${ey - 2.4}`, '#A83C57', 1.4));
  }

  /* ---- Hats ---- */
  const felt = l.topColor === 'white' || l.topColor === 'cream' ? '#3E5377' : mix(top, '#2E3D5C', 0.18), fd = dark(felt, 0.2);
  switch (l.hat) {
    case 'cap': over.push(shape('M43.5 23 C43 10.5 51 4.6 64 4.6 C77 4.6 85 10.5 84.5 23 Q64 18 43.5 23 Z', felt), back ? shape('M56 20.6 Q64 13 72 20.6 Q64 19.4 56 20.6 Z', fd) : side ? shape('M64 19.5 C74 17 84 18 95 22.6 C96 24.6 94 25 92 24.8 C82 23 73 23 64 23.5 Z', fd) : shape('M47 21.5 C56 17 72 17 81 21.5 C83 25.5 82 26 80 25.2 C70 22 58 22 48 25.2 C46 26 45 25.5 47 21.5 Z', fd), line('M64 5 L64 12', fd, 1)); break;
    case 'beanie': over.push(shape('M43.6 24 C42.5 9 51 2.5 64 2.5 C77 2.5 85.5 9 84.4 24 Z', felt), `<rect x="42" y="17.5" width="44" height="7.4" rx="3" fill="${light(felt, 0.14)}"/>`, line('M49 19 L49 23.5 M55 19 L55 23.5 M61 19 L61 23.5 M67 19 L67 23.5 M73 19 L73 23.5 M79 19 L79 23.5', fd, 0.9)); break;
    case 'bucket': over.push(shape('M48 16 L50.5 5.5 Q64 2.5 77.5 5.5 L80 16 Z', felt), shape('M47.5 14.5 Q64 18.5 80.5 14.5 L89 24.5 Q64 31 39 24.5 Z', light(felt, 0.1)), line('M43.5 21.8 Q64 27 84.5 21.8', fd, 0.9)); break;
    case 'beret': over.push(line('M66 4 L67.5 1', '#8E3842', 2), shape('M43 20 C38 10 52 3 67 4 C83 5 91 13 85.5 19.5 C74 15.5 54 15.5 43 20 Z', '#B9434A'), shape('M85.5 19.5 C74 15.5 54 15.5 43 20 C44 22 45 22.4 46 22.2 C58 18.5 72 18.5 83 21.8 C85 21.5 85.5 20.5 85.5 19.5 Z', '#98343B')); break;
    case 'earmuffs': over.push(line('M45 31 C43.5 13 52 5.4 64 5.4 C76 5.4 84.5 13 83 31', '#3B3E47', 3.2), side ? `<rect x="49.5" y="26" width="9" height="15" rx="4.4" fill="${felt}"/>` : both(`<rect x="40.5" y="26" width="7.5" height="14.5" rx="3.7" fill="${felt}"/>`)); break;
    case 'party': over.push(shape('M54 12 L64 -4.5 L74 12 Q64 15.5 54 12 Z', '#EDC670'), line('M58.5 4.5 L69.5 7.5 M61.5 -1.5 L67.5 0.5', '#C74E6A', 2.2), dot(64, -4.5, 2.6, '#C74E6A')); break;
    case 'sprout': over.push(line('M64 9 L64 2', '#5E8F4A', 1.8), shape('M64 3.5 C57 4 53 0.5 53 -3 C60 -4 64 -1 64 3.5 Z', '#7FB069'), shape('M64 2.5 C65 -3 70 -5 75 -3.5 C74 1.5 70 3.6 64 2.5 Z', '#94C47D')); break;
    case 'ribbon': over.push(`<g transform="rotate(${back ? 0 : 16} ${back ? 64 : 76} 13)">${[back ? 64 : 76].map(x => shape(`M${x} 13 L${x - 8} 8.5 Q${x - 9.5} 13 ${x - 8} 17.5 Z M${x} 13 L${x + 8} 8.5 Q${x + 9.5} 13 ${x + 8} 17.5 Z`, '#C74E6A') + `<rect x="${x - 2}" y="10.6" width="4" height="4.8" rx="1.4" fill="#A83C57"/>`).join('')}</g>`); break;
    case 'flower': over.push([0, 72, 144, 216, 288].map(a => dot(+(77 + 3.5 * Math.sin(a * Math.PI / 180)).toFixed(1), +(16 - 3.5 * Math.cos(a * Math.PI / 180)).toFixed(1), 2.9, '#F0C4CC')).join('') + dot(77, 16, 2.1, '#EDC670')); break;
    case 'crown': over.push(shape('M51 12 L50 -1 L57 5 L64 -3.5 L71 5 L78 -1 L77 12 Q64 15.5 51 12 Z', '#E5B94F'), shape('M51 12 L50.7 8.5 Q64 12 77.3 8.5 L77 12 Q64 15.5 51 12 Z', '#C99A35'), dot(64, 5.4, 1.5, '#C74E49')); break;
    case 'straw': over.push(shape('M49 17 C49 6 54 2.5 64 2.5 C74 2.5 79 6 79 17 Z', '#E6CB91'), shape('M48.8 12.5 Q64 16.5 79.2 12.5 L79.5 17.5 Q64 21 48.5 17.5 Z', '#3E5377'), shape('M48.5 16.5 Q64 20.5 79.5 16.5 C90 17.5 98 20 98 22 C88 27 40 27 30 22 C30 20 38 17.5 48.5 16.5 Z', '#E6CB91'), line('M36 22.6 Q64 27 92 22.6', '#C9A968', 0.9)); break;
  }

  /* ---- Together ---- */
  const H = [64, 50] as const, B = [64, 84] as const;
  const at = (part: Part, joint: Layer['joint'], pivot: readonly [number, number], svg: string): Layer => ({ part, joint, pivot, neck: H, svg });
  const legs = [at('legL', 'legL', [hips[0], 84], leg(hips[0], side)), at('legR', 'legR', [hips[1], 84], leg(hips[1], false))];
  const arms = [at('armL', 'armL', [shoulders[0], 61], arm(shoulders[0], -1, side)), at('armR', 'armR', [shoulders[1], 61], arm(shoulders[1], 1, false))];
  const fallen = at('head', 'head', H, hairBack.join(''));
  const heads = [{ ...at('head', 'head', H, head.join('')), face: true }, at('eyes', 'head', [64, frog ? 12 : 31], eyes.join('')), at('top', 'head', H, over.join(''))];
  const trunk = at('body', 'body', B, body.join(''));
  const list = side ? [at('behind', 'body', B, behind.join('')), fallen, arms[0]!, ...legs, trunk, ...heads, arms[1]!]
    : back ? [at('behind', 'body', B, behind.join('')), ...legs, ...arms, trunk, fallen, ...heads]
      : [at('behind', 'body', B, behind.join('')), fallen, ...legs, ...(options.up ? [trunk, ...heads, ...arms] : [...arms, trunk, ...heads])];
  return list.filter(layer => layer.svg).map(layer => ({ ...layer, pivot: [fit(layer.pivot[0], 64), fit(layer.pivot[1], 118)] as const, neck: [fit(H[0], 64), fit(H[1], 118)] as const,
    svg: `<g transform="translate(${+(64 * (1 - FIT)).toFixed(2)} ${+(118 * (1 - FIT)).toFixed(2)}) scale(${FIT})">${layer.svg}</g>` }));
}

/** How far each joint turns in a fixed pose: degrees, then a shift. */
export function posed(pose: Pose, view: View, joint: Layer['joint']): [turn: number, y: number] {
  const step = pose === 'stepA' ? 1 : pose === 'stepB' ? -1 : 0, side = view === 'side';
  if (joint === 'legL') return side ? [step * 24, 0] : pose === 'jump' ? [12, 0] : [0, step > 0 ? -4 : 0];
  if (joint === 'legR') return side ? [step * -24, 0] : pose === 'jump' ? [-12, 0] : [0, step < 0 ? -4 : 0];
  const up = pose === 'cheer' || pose === 'jump';
  if (joint === 'armL') return up ? [raised(joint, view), 0] : [side ? step * -26 : step * 9, 0];
  if (joint === 'armR') return up ? [raised(joint, view), 0] : [side ? step * 26 : step * 9, 0];
  return [0, 0];
}

const svg = (inner: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">${inner}</svg>`;
export const layerSvg = (layer: Layer) => svg(layer.svg);
export const shadowSvg = (wide = 24) => `<ellipse cx="64" cy="117.5" rx="${wide}" ry="${(wide * 0.19).toFixed(1)}" fill="#1E2340" opacity="0.16"/>`;

/** The whole traveller in one picture, holding a pose. */
export function characterSvg(look: Look | null | undefined, options: SvgOptions = {}): string {
  const pose = options.pose ?? 'stand', view = options.view ?? 'front', up = pose === 'cheer' || pose === 'jump';
  const lift = pose === 'jump' ? -9 : pose === 'stepA' || pose === 'stepB' ? -1 : 0;
  const inner = characterLayers(look, view, { up, cheer: pose === 'cheer', blink: options.blink }).map(layer => {
    const [turn, y] = posed(pose, view, layer.joint);
    return turn || y ? `<g transform="translate(0 ${y}) rotate(${turn} ${layer.pivot[0]} ${layer.pivot[1]})">${layer.svg}</g>` : layer.svg;
  }).join('');
  return svg((options.shadow === false ? '' : shadowSvg(pose === 'jump' ? 17 : 24)) + (lift ? `<g transform="translate(0 ${lift})">${inner}</g>` : inner));
}
