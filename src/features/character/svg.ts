// The traveller as SVG markup: a soft toy, round and lit from the upper left, with no ink outline. One pure
// function draws every part in a fixed layer order, so a new item is one more case here and a row in the catalogue.
// The same string is used by the web map (DOM marker), native screens (react-native-svg SvgXml) and Node tests,
// so only what all of them draw is used: paths, gradients and opacity, no filters or masks.
//
// Canvas: 128 x 128, feet on y = 118 (the pixel sprites' CELL and BASELINE), so both kinds of character
// share one marker layout. Poses: stand, stepA/stepB (walk cycle), jump, cheer.
import { valueOf } from './catalog';
import { complete, type Look } from './look';

export type Pose = 'stand' | 'stepA' | 'stepB' | 'jump' | 'cheer';
/** front; side = turned to the viewer's right (mirror it for left); back = walking away. */
export type View = 'front' | 'side' | 'back';
export type SvgOptions = { pose?: Pose; view?: View;
  /** add class names so CSS can animate limbs (web map) */ classes?: boolean;
  /** draw the ground shadow */ shadow?: boolean; /** eyes closed for a moment */ blink?: boolean;
  /** Starts every gradient id. Two pictures in one page need different ones unless they are the same picture. */ id?: string };

const INK = '#4A3440';
const rgb = (hex: string) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255] as const; };
/** `amount` of the way from one colour to another. */
function mix(from: string, to: string, amount: number) {
  const a = rgb(from), b = rgb(to);
  return '#' + a.map((v, i) => Math.round(v + (b[i]! - v) * amount).toString(16).padStart(2, '0')).join('').toUpperCase();
}
// Shadows lean to plum and lights to cream: grey shading is what makes a flat drawing look hard.
const dark = (hex: string, amount: number) => mix(hex, '#5B2F5E', amount);
const light = (hex: string, amount: number) => mix(hex, '#FFFBEF', amount);

function hash(text: string) {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

export function characterSvg(look: Look | null | undefined, options: SvgOptions = {}): string {
  const l = complete(look);
  const pose = options.pose ?? 'stand', view = options.view ?? 'front';
  const back = view === 'back', side = view === 'side';
  const animal = l.kind !== 'human';
  const fur = valueOf('fur', l.fur)!;
  const skin = animal ? l.kind === 'panda' ? '#FFF8F0' : fur : valueOf('skin', l.skin)!;
  const limb = l.kind === 'panda' ? '#4B4A5A' : skin;
  const hair = valueOf('hairColor', l.hairColor)!;
  const top = valueOf('topColor', l.topColor)!;
  const bottom = l.bottom === 'jeans' ? '#6C8FC4' : valueOf('bottomColor', l.bottomColor)!;
  const cls = (name: string) => options.classes ? ` class="${name}"` : '';

  // Gradients, made once per colour.
  const key = options.id ?? 'q' + hash(JSON.stringify(l) + pose + view + (options.shadow ?? true) + (options.blink ?? false));
  const defs = new Map<string, string>();
  const paint = (name: string, markup: (id: string) => string) => {
    const id = key + name.replace('#', '');
    if (!defs.has(id)) defs.set(id, markup(id));
    return `url(#${id})`;
  };
  /** A rounded thing: lit at the upper left, turning away at the lower right. */
  const ball = (hex: string) => paint('b' + hex, id => `<radialGradient id="${id}" cx="0.36" cy="0.26" r="0.86"><stop offset="0" stop-color="${light(hex, 0.42)}"/>`
    + `<stop offset="0.48" stop-color="${hex}"/><stop offset="1" stop-color="${dark(hex, 0.27)}"/></radialGradient>`);
  /** Cloth and limbs: lighter above. */
  const fold = (hex: string) => paint('f' + hex, id => `<linearGradient id="${id}" x1="0.25" y1="0" x2="0.7" y2="1"><stop offset="0" stop-color="${light(hex, 0.3)}"/>`
    + `<stop offset="0.5" stop-color="${hex}"/><stop offset="1" stop-color="${dark(hex, 0.24)}"/></linearGradient>`);
  const glow = (hex: string, opacity: number) => paint('g' + hex + Math.round(opacity * 100), id => `<radialGradient id="${id}" cx="0.5" cy="0.5" r="0.5">`
    + `<stop offset="0" stop-color="${hex}" stop-opacity="${opacity}"/><stop offset="0.45" stop-color="${hex}" stop-opacity="${(opacity * 0.6).toFixed(2)}"/>`
    + `<stop offset="1" stop-color="${hex}" stop-opacity="0"/></radialGradient>`);
  const rim = (hex: string, width = 1.1) => `stroke="${dark(hex, 0.42)}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"`;
  const line = (hex: string, width = 1.8) => `fill="none" stroke="${hex}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"`;
  const blob = (d: string, hex: string, how = ball) => `<path d="${d}" fill="${how(hex)}" ${rim(hex)}/>`;
  const oval = (cx: number, cy: number, rx: number, ry: number, hex: string, more = '') => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${ball(hex)}" ${rim(hex)}${more}/>`;
  const shine = (d: string, width = 3, opacity = 0.45) => `<path d="${d}" fill="none" stroke="#FFFFFF" stroke-opacity="${opacity}" stroke-width="${width}" stroke-linecap="round"/>`;
  const mirror = (svg: string) => `<g transform="translate(128 0) scale(-1 1)">${svg}</g>`;
  const both = (svg: string) => svg + mirror(svg);

  const out: string[] = [];
  const lift = pose === 'jump' ? -10 : pose === 'stepA' || pose === 'stepB' ? -1.5 : 0;
  if (options.shadow !== false) out.push(`<ellipse cx="64" cy="117" rx="${pose === 'jump' ? 19 : 28}" ry="${pose === 'jump' ? 4.5 : 6.5}" fill="${glow('#3A2440', 0.42)}"/>`);
  out.push(`<g${cls('tqx-body')}><g transform="translate(0 ${lift})${pose === 'stepA' ? ' rotate(3.5 64 116)' : pose === 'stepB' ? ' rotate(-3.5 64 116)' : ''}">`);

  /* ---- Behind the body ---- */
  const tail = (): string => {
    switch (l.kind) {
      case 'cat': return `<path d="M82 99 C100 102 104 88 97 78" fill="none" stroke="${dark(fur, 0.3)}" stroke-width="8.5" stroke-linecap="round"/><path d="M82 99 C100 102 104 88 97 78" fill="none" stroke="${fur}" stroke-width="6.5" stroke-linecap="round"/>`;
      case 'fox': return blob('M80 98 C94 108 112 98 107 78 C102 84 92 82 80 90 Z', fur) + blob('M108.5 86 C109 79 107 76 107 76 C103 82 99 83 97 84.5 C100 90 105 90 108.5 86 Z', '#FFF6EA');
      case 'puppy': return blob('M82 97 C92 98 98 90 95 82 C91 81 86 87 80 89 Z', fur);
      case 'rabbit': return oval(84, 97, 6.5, 6.5, '#FFFFFF');
      case 'chick': case 'penguin': return blob('M80 94 L93 98 L81 102 Z', fur);
      default: return '';
    }
  };
  const suitcase = l.bag === 'suitcase' ? `<path d="M98 92 L98 76 L106 76 L106 92" ${line('#8A7F92', 2)}/><rect x="91" y="90" width="22" height="24" rx="6" fill="${fold('#F2A65A')}" ${rim('#F2A65A')}/>`
    + `<path d="M97 93 L97 111 M102 93 L102 111 M107 93 L107 111" ${line('#FFFFFF', 1.2)} stroke-opacity="0.5"/><circle cx="95.5" cy="115.5" r="2.2" fill="#5A4A58"/><circle cx="108.5" cy="115.5" r="2.2" fill="#5A4A58"/>` : '';
  const balloon = l.bag === 'balloon' ? `<path d="M92 92 C99 74 104 62 108 42" ${line('#B9A9BD', 1.1)}/><path d="M108 40 l-3 4 l6 0 Z" fill="#E8615F"/>${oval(109, 25, 12.5, 15, '#FF7F8E')}${shine('M102 21 Q104 14 109 13.5', 3, 0.7)}` : '';
  out.push(suitcase, balloon);
  if (!back) out.push(tail());

  const hairBack = (): string => {
    if (animal) return '';
    switch (l.hair) {
      case 'long': return blob('M31 50 C26 78 30 97 42 99 L86 99 C98 97 102 78 97 50 Z', hair, fold);
      case 'hime': return blob('M30 50 C27 74 28 92 32 97 L96 97 C100 92 101 74 98 50 Z', hair, fold);
      case 'wavy': return blob('M31 48 C20 62 30 70 25 80 C22 92 34 99 42 95 C50 101 78 101 86 95 C94 99 106 92 103 80 C98 70 108 62 97 48 Z', hair, fold);
      case 'bob': return blob('M29 48 C25 66 28 80 38 81 L90 81 C100 80 103 66 99 48 Z', hair, fold);
      case 'ponytail': return back ? '' : blob('M88 30 C108 32 112 58 101 80 C97 84 94 80 95 75 C99 60 94 50 84 44 Z', hair);
      case 'twin': return both(blob('M35 42 C15 46 13 70 23 86 C27 89 31 86 30 81 C28 68 33 58 42 54 Z', hair));
      case 'braids': return both(oval(29, 68, 6.8, 6.6, hair) + oval(27.5, 78, 6.2, 6, hair) + oval(28.5, 87, 5.2, 5.2, hair) + `<circle cx="29" cy="92" r="2.6" fill="${ball('#FF7F8E')}"/>` + blob('M26 94 Q29 102 32 94 Z', hair));
      default: return '';
    }
  };
  out.push(back ? '' : hairBack());
  const pack = l.bag === 'backpack' ? mix(top, '#8A5A44', 0.55) : '';
  if (pack && !back) out.push(`<rect x="38" y="76" width="52" height="27" rx="12" fill="${ball(pack)}" ${rim(pack)}/>`);

  /* ---- Legs ---- */
  const shoe = { sneakers: '#FFFFFF', boots: '#A8704F', sandals: '#E8B07C', loafers: '#6B4A42' }[l.shoes] ?? '#FFFFFF';
  const long = l.top === 'dress' || l.top === 'hanbok';
  const bare = l.bottom === 'shorts' || l.bottom === 'skirt' || long;
  const leg = (x: number, name: string, turn: number, raise: number) => {
    const cloth = bare ? limb : bottom;
    return `<g${cls(name)}><g transform="translate(0 ${-raise}) rotate(${turn} ${x} 99)"><rect x="${x - 6.2}" y="95" width="12.4" height="19" rx="6" fill="${fold(cloth)}" ${rim(cloth)}/>`
      + (l.shoes === 'boots' ? `<rect x="${x - 7}" y="104" width="14" height="11" rx="5" fill="${fold(shoe)}" ${rim(shoe)}/>` : '')
      + `<path d="M${x - 8} 115.5 C${x - 9} 108.5 ${x - 4} 107.5 ${x} 107.5 C${x + 5} 107.5 ${x + 9.5} 109 ${x + 8.8} 115.5 C${x + 8} 118 ${x - 7} 118 ${x - 8} 115.5 Z" fill="${ball(shoe)}" ${rim(shoe)}/>`
      + (l.shoes === 'sneakers' ? `<path d="M${x - 7.6} 115 Q${x} 117.4 ${x + 8.4} 115" ${line(mix(top, '#FFFFFF', 0.15), 2)}/>` : '')
      + (l.shoes === 'sandals' ? `<path d="M${x - 5} 110.5 Q${x} 113 ${x + 5.5} 110.5" ${line('#A8704F', 2.2)}/>` : '') + '</g></g>';
  };
  // It waddles: one foot up at a time, the whole body leaning over the other.
  const splay = pose === 'jump' ? 14 : 0;
  out.push(leg(56, 'tqx-legL', pose === 'stepA' ? 10 : splay, pose === 'stepA' ? 5 : 0), leg(72, 'tqx-legR', pose === 'stepB' ? -10 : -splay, pose === 'stepB' ? 5 : 0));

  /* ---- Arms: the far pair first, the sleeves over the shirt later ---- */
  const up = pose === 'cheer' || pose === 'jump';
  const swing = pose === 'stepA' ? 20 : pose === 'stepB' ? -20 : 0;
  const bareArm = l.top === 'tee' || l.top === 'overalls' || l.top === 'stripe';
  const sleeveHex = l.top === 'overalls' ? '#FFFDF6' : l.top === 'hanbok' ? light(top, 0.35) : top;
  const wing = l.kind === 'penguin' || l.kind === 'chick';
  const arm = (s: -1 | 1, name: string) => {
    const x = 64 + s * 17.5, turn = up ? s * -128 : s * -24 + (s < 0 ? swing : -swing);
    const wide = l.top === 'padding' || l.top === 'hanbok' ? 1.5 : 0;
    return `<g${cls(name)}><g transform="rotate(${turn} ${x} 82)">`
      + (wing ? oval(x, 99, 6, 6.5, limb) : oval(x, 98.5, 5.2, 5.2, limb))
      + (bareArm ? `<rect x="${x - 4.8}" y="79" width="9.6" height="19" rx="4.8" fill="${fold(limb)}"/><rect x="${x - 5.8}" y="76.5" width="11.6" height="12.5" rx="5.6" fill="${fold(sleeveHex)}" ${rim(sleeveHex)}/>`
        : `<rect x="${x - 5.7 - wide}" y="76.5" width="${11.4 + wide * 2}" height="21" rx="5.7" fill="${fold(sleeveHex)}" ${rim(sleeveHex)}/>`) + '</g></g>';
  };
  if (!up) out.push(arm(-1, 'tqx-armL'), arm(1, 'tqx-armR'));

  /* ---- Clothes ---- */
  const torso = 'M46 84 C46 75 54 72 64 72 C74 72 82 75 82 84 L83.5 97 C83.5 102 74 103.5 64 103.5 C54 103.5 44.5 102 44.5 97 Z';
  if (!long) {
    if (l.bottom === 'skirt') out.push(blob('M47 91 L81 91 C85 97 88 102 88 105 C80 109.5 48 109.5 40 105 C40 102 43 97 47 91 Z', bottom, fold), `<path d="M54 97 L51 106 M64 97 L64 107.5 M74 97 L77 106" ${line(dark(bottom, 0.3), 1)} stroke-opacity="0.6"/>`);
    else if (l.bottom === 'shorts') out.push(blob('M45 90 L83 90 C85 94 85.5 98 84 101.5 C78 103.5 70 103 64 99.5 C58 103 50 103.5 44 101.5 C42.5 98 43 94 45 90 Z', bottom, fold));
    else out.push(blob('M45 92 L83 92 C85 98 85 103 82 106 C77 108 70 107 64 103.5 C58 107 51 108 46 106 C43 103 43 98 45 92 Z', bottom, fold));
  }
  const shirt = (hex: string) => blob('M46 84 C46 75 54 72 64 72 C74 72 82 75 82 84 L83 95 C80 99.5 48 99.5 45 95 Z', hex, ball);
  const trim = dark(top, 0.34);
  switch (l.top) {
    case 'dress': out.push(blob('M47 83 C47 75 55 72 64 72 C73 72 81 75 81 83 C83 92 90 100 90 105 C82 110 46 110 38 105 C38 100 45 92 47 83 Z', top), back ? '' : `<path d="M56 74 Q60 81 64 76.5 Q68 81 72 74" fill="#FFFFFF" ${rim('#FFFFFF', 0.9)}/>`, `<path d="M40 103.5 Q64 111 88 103.5" ${line('#FFFFFF', 2)} stroke-opacity="0.65"/>`); break;
    case 'hanbok': {
      const skirt = bottom;
      out.push(blob('M47 86 C50 80 78 80 81 86 C84 94 92 100 92 106 C82 111 46 111 36 106 C36 100 44 94 47 86 Z', skirt), `<path d="M54 91 L47 106 M64 91 L64 108 M74 91 L81 106" ${line(dark(skirt, 0.3), 1)} stroke-opacity="0.5"/>`,
        blob('M46 83 C46 75 54 72 64 72 C74 72 82 75 82 83 L82 88 C76 91 52 91 46 88 Z', top));
      if (!back) out.push(`<path d="M56 73 L66 84 L73 73" ${line('#FFFFFF', 2.8)}/><path d="M65 84 C60 84 58 88 61 89 C64 90 66 86 65 84 C68 90 69 96 67 101 M65 84 C66 91 64 95 62 99" ${line('#E8615F', 2.4)}/>`);
      break;
    }
    case 'overalls': out.push(shirt('#FFFDF6'), blob('M52 84 C56 82 72 82 76 84 L82 92 C84 97 84 102 82 105 C76 107.5 70 106 64 103 C58 106 52 107.5 46 105 C44 102 44 97 46 92 Z', top, fold), `<path d="M53.5 85 L52 74.5 M74.5 85 L76 74.5" ${line(top, 4)}/>`,
      back ? '' : `<circle cx="54" cy="86" r="1.8" fill="#FFD66B"/><circle cx="74" cy="86" r="1.8" fill="#FFD66B"/><rect x="58" y="88" width="12" height="8.5" rx="3" fill="${light(top, 0.22)}" ${rim(top, 0.8)}/>`); break;
    case 'padding': out.push(blob('M43 84 C43 75 53 71 64 71 C75 71 85 75 85 84 C88 88 87 91 85 92 C88 97 86 101 82 102 C72 105 56 105 46 102 C42 101 40 97 43 92 C41 91 40 88 43 84 Z', top), `<path d="M43 83.5 Q64 89 85 83.5 M42.5 92.5 Q64 98 85.5 92.5" ${line(trim, 1.2)} stroke-opacity="0.6"/>`, back ? '' : `<path d="M64 73 L64 103" ${line(trim, 1.4)}/>`, shine('M49 78 Q55 75 60 75', 2.4, 0.6)); break;
    case 'raincoat': out.push(blob('M46 83 C46 75 54 72 64 72 C74 72 82 75 82 83 C84 92 88 98 88 102 C80 107 48 107 40 102 C40 98 44 92 46 83 Z', top), back ? '' : `<path d="M64 76 L64 105" ${line(trim, 1.3)}/><circle cx="60.5" cy="85" r="1.5" fill="#FFFFFF"/><circle cx="60.5" cy="92" r="1.5" fill="#FFFFFF"/>`, shine('M50 80 Q49 88 47 95', 2.4, 0.5)); break;
    default:
      out.push(shirt(top));
      if (l.top === 'stripe') out.push(`<path d="M46 84 Q64 88.5 82 84 M45.3 90.5 Q64 95 82.7 90.5" ${line(l.topColor === 'white' ? '#8EC5F0' : '#FFFFFF', 2.8)} stroke-opacity="0.85"/>`);
      if (l.top === 'sweater') out.push(`<path d="M45.5 94 Q64 99 82.5 94" ${line(trim, 2.6)} stroke-opacity="0.45"/><path d="M54 80 l0 9 M60 81 l0 10 M68 81 l0 10 M74 80 l0 9" ${line(light(top, 0.5), 1.4)} stroke-opacity="0.8"/>`);
      if (back) { if (l.top === 'hoodie') out.push(blob('M50 74 C50 90 78 90 78 74 Z', top)); break; }
      if (l.top === 'shirt') out.push(`<path d="M64 75 L64 97" ${line(trim, 1)} stroke-opacity="0.6"/><path d="M55 73 L61 81 L64 76 L67 81 L73 73" fill="#FFFFFF" ${rim('#FFFFFF', 0.9)}/><circle cx="64" cy="86" r="1.3" fill="${trim}"/><circle cx="64" cy="92" r="1.3" fill="${trim}"/>`);
      if (l.top === 'hoodie') out.push(`<path d="M50 75 Q64 88 78 75" ${line(light(top, 0.2), 5)}/><path d="M50 76.5 Q64 90 78 76.5" ${line(trim, 1)} stroke-opacity="0.5"/><path d="M60 83 L59.5 90 M68 83 L68.5 90" ${line('#FFFFFF', 1.5)}/><path d="M54 97 C55 92 73 92 74 97" ${line(trim, 1.1)} stroke-opacity="0.6"/>`);
      if (l.top === 'jacket') out.push(blob('M58 72.5 L70 72.5 L68.5 98 L59.5 98 Z', '#FFFDF6', fold), `<path d="M57 73 L60 84 L59 98 M71 73 L68 84 L69 98" ${line(trim, 1.3)}/>`);
      if (l.top === 'tee') out.push(`<path d="M56 74 Q64 80.5 72 74" ${line(light(top, 0.45), 2.2)}/>`);
  }
  // The head's shade falls on the chest, which is what lifts it off the body.
  out.push(`<ellipse cx="64" cy="76" rx="19" ry="6.5" fill="${glow('#5B2F5E', 0.38)}"/>`);

  /* ---- Bags in front ---- */
  if (pack) out.push(back ? `<rect x="45" y="75" width="38" height="29" rx="12" fill="${ball(pack)}" ${rim(pack)}/><rect x="52" y="88" width="24" height="12" rx="5.5" fill="${ball(light(pack, 0.16))}" ${rim(pack, 0.9)}/><circle cx="64" cy="94" r="1.6" fill="#FFD66B"/>`
    : `<path d="M52.5 75 Q50 84 51.5 94 M75.5 75 Q78 84 76.5 94" ${line(pack, 4)}/>`);
  if (l.bag === 'crossbody') out.push(`<path d="M50 76 L79 95" ${line('#A8704F', 2.4)}/>`, back ? '' : `<rect x="72" y="91" width="15" height="12.5" rx="5" fill="${ball('#D99A68')}" ${rim('#D99A68')}/><path d="M73 96 Q79.5 100 86 96" ${line('#A8704F', 1.1)}/>`);
  if (l.bag === 'tote') out.push(`<path d="M85 92 Q90.5 80 96 92" ${line('#D9BE8C', 2.2)}/><rect x="81.5" y="91" width="18" height="17" rx="4.5" fill="${ball('#FFF1D2')}" ${rim('#F0D9A8')}/><path d="M90.5 102.5 C86 99 87.5 96 90.5 98 C93.5 96 95 99 90.5 102.5 Z" fill="#FF8FA3"/>`);
  if (l.bag === 'camera') out.push(back ? `<path d="M54 74 Q64 80 74 74" ${line('#6B4A42', 2)}/>` : `<path d="M53 75 L58 86 M75 75 L70 86" ${line('#6B4A42', 2)}/><rect x="55" y="84" width="18" height="12.5" rx="4" fill="${ball('#5C5868')}" ${rim('#5C5868')}/><circle cx="64" cy="90.5" r="4.3" fill="#F7F2F7"/><circle cx="64" cy="90.5" r="3" fill="${ball('#6FA8DC')}"/><circle cx="69.6" cy="86.6" r="1.1" fill="#FFD66B"/>`);
  if (back) out.push(tail());

  /* ---- Head ---- */
  out.push(`<g${cls('tqx-head')}>`);
  const pink = '#FFB3BE';
  const ears = (): string => {
    switch (l.kind) {
      case 'bear': return both(oval(38, 27, 9.5, 9.5, fur) + (back ? '' : `<circle cx="38.5" cy="28" r="5" fill="${light(mix(fur, pink, 0.35), 0.3)}"/>`));
      case 'panda': return both(oval(38, 27, 9.5, 9.5, '#4B4A5A'));
      case 'koala': return both(oval(32, 33, 14, 13, fur) + (back ? '' : `<ellipse cx="32.5" cy="34.5" rx="8.5" ry="7.8" fill="${light(mix(fur, pink, 0.45), 0.35)}"/>`));
      case 'hamster': return both(oval(40, 27, 8, 7.6, fur) + (back ? '' : `<circle cx="40.5" cy="28" r="4.4" fill="${pink}"/>`));
      case 'rabbit': return [-9, 9].map((turn, i) => `<g transform="rotate(${turn} ${i ? 76 : 52} 30)">${oval(i ? 76 : 52, 17, 7.6, 17, fur)}${back ? '' : `<ellipse cx="${i ? 76 : 52}" cy="19" rx="3.9" ry="12" fill="${pink}" opacity="0.85"/>`}</g>`).join('');
      case 'cat': case 'fox': return both(blob('M34 40 C31 24 32 14 36 12 C41 11 51 19 56 26 Z', fur) + (back ? '' : `<path d="M38 32 C36.5 24 37 19 38.5 18.5 C41 18.5 46 23 49 27 Z" fill="${l.kind === 'fox' ? '#6B4A42' : pink}" opacity="0.8"/>`));
      default: return '';
    }
  };
  const turn = side ? 5 : 0;
  out.push(ears());
  if (!animal) {
    if (l.hair === 'bun') out.push(oval(64, 14, 11, 10, hair), shine('M58 10 Q61 7 65 7', 2.4));
    if (l.hair === 'buns') out.push(both(oval(39, 20, 10.5, 10, hair) + `<path d="M34 17 Q37 13 41 13.5" stroke="#FFFFFF" stroke-opacity="0.4" stroke-width="2.4" stroke-linecap="round" fill="none"/>`));
    if (l.hair === 'curly') out.push([[32, 50], [33, 36], [43, 24], [57, 17], [72, 17], [85, 24], [95, 36], [96, 50]].map(([x, y]) => oval(x!, y!, 10.5, 10.5, hair)).join(''));
    out.push(both(oval(31.5, 55, 4.4, 5.4, skin)));
  }
  const face = 'M31 50 C31 31 45 21 64 21 C83 21 97 31 97 50 C97 68 84 78 64 78 C44 78 31 68 31 50 Z';
  out.push(blob(face, skin));
  if (l.kind === 'hamster' && !back) out.push(both(`<path d="M32.5 58 C36 53 47 55 48 63 C48.5 69 43 72 38.5 68.5 C35 65.5 33 62 32.5 58 Z" fill="${light(fur, 0.75)}"/>`));

  const drawFace = (): string => {
    const f: string[] = [];
    const muzzle = (hex: string, rx = 12, ry = 8.5) => `<ellipse cx="64" cy="64.5" rx="${rx}" ry="${ry}" fill="${ball(hex)}"/>`;
    const nose = (hex = '#5A3D48', w = 3.6) => `<path d="M${64 - w} 59 Q64 57 ${64 + w} 59 Q64 64.5 ${64 - w} 59 Z" fill="${hex}"/><ellipse cx="62.8" cy="59.3" rx="1.1" ry="0.7" fill="#FFFFFF" opacity="0.7"/>`;
    switch (l.kind) {
      case 'bear': f.push(muzzle(light(fur, 0.6)), nose()); break;
      case 'puppy': f.push(`<ellipse cx="78" cy="51" rx="11" ry="11.5" fill="${dark(mix(fur, '#8A5A3C', 0.45), 0.08)}" opacity="0.55"/>`, muzzle('#FFFDF8', 12.5, 9), nose()); break;
      case 'panda': f.push(`<ellipse cx="49" cy="55.5" rx="9" ry="10" transform="rotate(24 49 55.5)" fill="${ball('#4B4A5A')}"/><ellipse cx="79" cy="55.5" rx="9" ry="10" transform="rotate(-24 79 55.5)" fill="${ball('#4B4A5A')}"/>`, nose()); break;
      case 'koala': f.push(`<ellipse cx="64" cy="59" rx="5.4" ry="7.6" fill="${ball('#5A4A58')}"/><ellipse cx="62.2" cy="55" rx="1.6" ry="2" fill="#FFFFFF" opacity="0.55"/>`); break;
      case 'fox': f.push(`<path d="M32 56 C40 50 54 56 64 62 C74 56 88 50 96 56 C94 70 82 77.5 64 77.5 C46 77.5 34 70 32 56 Z" fill="#FFF8EE"/>`, nose()); break;
      case 'penguin': f.push(`<path d="M64 42 C58 30 37 34 37 54 C37 69 50 76.5 64 76.5 C78 76.5 91 69 91 54 C91 34 70 30 64 42 Z" fill="${ball('#FFFBF5')}"/>`, `<path d="M57.5 61 Q64 56 70.5 61 Q64 68.5 57.5 61 Z" fill="${ball('#FFB347')}" ${rim('#FFB347', 0.9)}/>`); break;
      case 'chick': f.push(`<path d="M56.5 61 Q64 55.5 71.5 61 Q64 69 56.5 61 Z" fill="${ball('#FF9F45')}" ${rim('#FF9F45', 0.9)}/>`); break;
      case 'cat': f.push(muzzle(light(fur, 0.55), 11.5, 7.5), nose('#F08A9B', 2.8), both(`<path d="M30 60 L41 61.5 M31 66.5 L41 65.5" ${line(dark(fur, 0.35), 1.1)} stroke-opacity="0.6"/>`), `<path d="M58 25 L59 33 M64 23.5 L64 33 M70 25 L69 33" ${line(dark(fur, 0.35), 2.6)} stroke-opacity="0.55"/>`); break;
      case 'rabbit': case 'hamster': f.push(nose('#F08A9B', 2.6)); break;
    }
    const beak = l.kind === 'penguin' || l.kind === 'chick';
    const dy = animal ? 0 : 1.5;
    const ex = l.kind === 'frog' ? 18 : 14.5, ey = l.kind === 'frog' ? 27 : 55 + dy;
    const iris = l.kind === 'panda' ? '#2F2733' : INK;
    const open = (x: number, big = 1) => `<ellipse cx="${x}" cy="${ey}" rx="${4.5 * big}" ry="${5.9 * big}" fill="${paint('eye' + iris, id => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(iris, '#1E1420', 0.5)}"/><stop offset="1" stop-color="${mix(iris, '#B5806A', 0.55)}"/></linearGradient>`)}"/>`
      + `<circle cx="${x + 1.5 * big}" cy="${ey - 2.4 * big}" r="${1.9 * big}" fill="#FFFFFF"/><circle cx="${x - 1.6 * big}" cy="${ey + 2.3 * big}" r="${0.95 * big}" fill="#FFFFFF" opacity="0.85"/>`;
    const ink = l.kind === 'panda' ? '#FFFFFF' : INK;
    const smile = (x: number) => `<path d="M${x - 4.6} ${ey + 1.6} Q${x} ${ey - 4.8} ${x + 4.6} ${ey + 1.6}" ${line(ink, 2.4)}/>`;
    const shut = (x: number) => `<path d="M${x - 4.6} ${ey} Q${x} ${ey + 4.6} ${x + 4.6} ${ey}" ${line(ink, 2.3)}/>`;
    const L = 64 - ex, R = 64 + ex;
    const eyes = (svg: string) => `<g${cls('tqx-eyes')}>${svg}</g>`;
    if (options.blink && !['grin', 'sleepy', 'calm'].includes(l.face)) f.push(shut(L), shut(R));
    else switch (l.face) {
      case 'grin': f.push(smile(L), smile(R)); break;
      case 'wink': f.push(eyes(open(L)), smile(R)); break;
      case 'calm': case 'sleepy': f.push(shut(L), shut(R)); break;
      case 'surprised': f.push(eyes(open(L, 1.12) + open(R, 1.12))); break;
      case 'sparkle': f.push(eyes([L, R].map(x => open(x, 1.2) + `<path d="M${x - 1.4} ${ey - 5} l1 2.2 2.2 1 -2.2 1 -1 2.2 -1 -2.2 -2.2 -1 2.2 -1 Z" fill="#FFFFFF"/>`).join(''))); break;
      case 'shy': f.push(eyes(open(L, 0.95) + open(R, 0.95))); break;
      default: f.push(eyes(open(L) + open(R)));
    }
    // Mouth: under the nose on an animal, and part of the beak on a bird.
    const my = animal ? 64.5 : 64;
    const laugh = `<path d="M58.5 ${my} Q64 ${my + 1.8} 69.5 ${my} Q69 ${my + 8} 64 ${my + 8} Q59 ${my + 8} 58.5 ${my} Z" fill="#D9586B"/><ellipse cx="64" cy="${my + 6.4}" rx="3" ry="1.7" fill="#FF9BA8"/>`;
    const omega = `<path d="M58.6 ${my} Q61.3 ${my + 4} 64 ${my} Q66.7 ${my + 4} 69.4 ${my}" ${line(INK, 1.8)}/>`;
    if (!beak) {
      if (pose === 'cheer' || l.face === 'grin' || l.face === 'sparkle') f.push(laugh);
      else if (l.face === 'surprised') f.push(`<ellipse cx="64" cy="${my + 3}" rx="2.8" ry="3.6" fill="#D9586B"/>`);
      else if (l.face === 'tongue') f.push(`<path d="M62 ${my + 2} L68 ${my + 1.4} Q68.4 ${my + 7.4} 65 ${my + 7.4} Q62 ${my + 7} 62 ${my + 2} Z" fill="#FF8C9C"/><path d="M58.8 ${my} Q64 ${my + 4} 69.4 ${my}" ${line(INK, 1.9)}/>`);
      else if (l.face === 'sleepy') f.push(`<ellipse cx="64" cy="${my + 2.6}" rx="2" ry="1.7" fill="#B5566B"/>`);
      else if (l.face === 'kitty' || (animal && l.kind !== 'frog')) f.push(omega);
      else if (l.kind === 'frog') f.push(`<path d="M52 59 Q64 69 76 59" ${line(INK, 2)}/>`);
      else if (l.face === 'shy') f.push(`<path d="M61 ${my + 1} Q64 ${my + 3} 67 ${my + 1}" ${line(INK, 1.8)}/>`);
      else f.push(`<path d="M59.4 ${my} Q64 ${my + 4.6} 68.6 ${my}" ${line(INK, 1.9)}/>`);
    }
    const blush = l.accessory === 'blush' || l.face === 'shy' ? 0.95 : 0.6;
    f.push(both(`<ellipse cx="41" cy="${animal ? 64.5 : 65}" rx="7" ry="4.8" fill="${glow('#FF7F96', blush)}"/>`));
    if (l.accessory === 'freckles') f.push(both(`<circle cx="39" cy="62" r="0.9" fill="#B5705A"/><circle cx="43" cy="61" r="0.9" fill="#B5705A"/><circle cx="41.5" cy="64.6" r="0.9" fill="#B5705A"/>`));
    if (l.accessory === 'star') f.push(`<path d="M84 60 l1.9 3.8 4.2 .6 -3 3 .7 4.1 -3.8 -2 -3.8 2 .7 -4.1 -3 -3 4.2 -.6 Z" fill="${ball('#FFCF4D')}" ${rim('#FFCF4D', 0.9)}/>`);
    const gy = l.kind === 'frog' ? 28 : 56;
    if (l.accessory === 'glasses') f.push([L, R].map(x => `<circle cx="${x}" cy="${gy}" r="9" fill="#FFFFFF" fill-opacity="0.18" stroke="#6B4A42" stroke-width="2"/>${shine(`M${x - 5} ${gy - 3} Q${x - 3} ${gy - 6} ${x} ${gy - 6}`, 1.6, 0.8)}`).join('') + `<path d="M${L + 9} ${gy - 1} Q64 ${gy - 4} ${R - 9} ${gy - 1}" ${line('#6B4A42', 2)}/>`);
    if (l.accessory === 'sunglasses') f.push([L, R].map(x => `<rect x="${x - 10}" y="${gy - 7.5}" width="20" height="14.5" rx="7" fill="${ball('#4B3D55')}" ${rim('#4B3D55')}/>${shine(`M${x - 5} ${gy - 3.5} L${x - 1} ${gy - 4.5}`, 2, 0.6)}`).join('') + `<path d="M${L + 9} ${gy - 2} L${R - 9} ${gy - 2}" ${line('#4B3D55', 2.4)}/>`);
    if (l.accessory === 'heart') f.push([L, R].map(x => `<path d="M${x} ${gy + 8.5} C${x - 15} ${gy - 1} ${x - 8} ${gy - 11} ${x} ${gy - 4.5} C${x + 8} ${gy - 11} ${x + 15} ${gy - 1} ${x} ${gy + 8.5} Z" fill="#FF6F91" fill-opacity="0.55" stroke="#E84C78" stroke-width="1.8" stroke-linejoin="round"/>`).join('') + `<path d="M${L + 8} ${gy - 3} L${R - 8} ${gy - 3}" ${line('#E84C78', 2)}/>`);
    return f.join('');
  };
  // A frog's eyes stand on top of its head.
  if (l.kind === 'frog') out.push(both(oval(46, 27, 10.5, 10.5, fur) + (back ? '' : `<circle cx="46" cy="27" r="7.6" fill="#FFFFFF"/>`)));
  if (!back) out.push(`<g transform="translate(${turn} 0)">${drawFace()}</g>`);
  if (l.kind === 'puppy') out.push(both(blob('M40 27 C27 24 20 38 24 54 C26 61 33 61 35 54 C37 45 39 38 45 32 Z', mix(fur, '#8A5A3C', 0.5))));
  if (l.kind === 'chick' && (l.hat === 'none' || l.hat === 'flower' || l.hat === 'ribbon')) out.push(blob('M61 23 C54 14 58 8 62 12 C62 5 69 5 67.5 12 C73 9 75 16 67 23 Z', fur));
  if (animal) out.push(shine('M41 35 Q47 27.5 56 26', 3.4, l.fur === 'snow' ? 0.8 : 0.34));

  /* ---- Hair in front ---- */
  const cap = 'M28.5 56 C24 30 41 15 64 15 C87 15 104 30 99.5 56';
  const fringe = (edge: string) => blob(cap + edge, hair);
  if (!animal) {
    if (back) {
      const full = { long: 'C102 82 98 97 88 99 L40 99 C30 97 26 82 28.5 56 Z', hime: 'C101 78 100 92 97 97 L31 97 C28 92 27 78 28.5 56 Z', wavy: 'C108 66 99 72 103 82 C105 93 94 99 86 95 C78 101 50 101 42 95 C34 99 23 93 25 82 C29 72 20 66 28.5 56 Z', bob: 'C103 70 100 80 90 81 L38 81 C28 80 25 70 28.5 56 Z', buzz: 'C94 66 80 70 64 70 C48 70 34 66 28.5 56 Z' }[l.hair] ?? 'C96 69 84 77 64 77 C44 77 32 69 28.5 56 Z';
      if (l.hair === 'twin' || l.hair === 'braids') out.push(hairBack());
      out.push(fringe(' ' + full));
      if (l.hair === 'ponytail') out.push(blob('M54 30 C48 52 52 74 64 84 C76 74 80 52 74 30 Z', hair), `<ellipse cx="64" cy="31" rx="9" ry="4" fill="${ball('#FF7F8E')}"/>`);
      if (l.hair === 'bun') out.push(`<path d="M54 22 Q64 27 74 22" ${line(dark(hair, 0.35), 1.4)}/>`);
    } else {
      const edge = {
        buzz: ' C97 43 88 34 76 32.5 C68 31.5 60 31.5 52 32.5 C40 34 31 43 28.5 56 Z',
        bob: ' C101 66 99 72 95 73 C93 62 92 52 86 44 C72 46 58 42 51 35 C48 44 38 50 35.5 54 C34 62 35 68 33 73 C29 72 27 66 28.5 56 Z',
        hime: ' C100 70 99 78 95 80 C93 66 94 54 92 47 L79 48 L78 46 L65 48.5 L63 46.5 L50 48 L49 46 L36 47 C34 54 35 66 33 80 C29 78 28 70 28.5 56 Z',
        long: ' C100 64 99 70 96 73 C95 60 90 46 76 35 C70 43 52 48 40 46 C35 52 33 62 32 73 C29 70 28 64 28.5 56 Z',
        wavy: ' C102 64 98 70 99 76 C93 72 95 56 86 45 C78 46 72 42 69 35 C60 45 48 48 39 47 C34 54 36 68 29 76 C30 70 26 64 28.5 56 Z',
        curly: ' C95 50 92 47 90 41 C86 46 79 45 76 39 C72 45 63 45 60 38 C56 44 48 45 45 39 C43 46 38 49 34.5 48 C32 51 30 53 28.5 56 Z',
        sidepart: ' C97 50 93 43 86 39 C74 42 56 40 47 31 C45 40 38 46 33.5 49 C31 51 29.5 53 28.5 56 Z',
        spiky: ' C97 50 95 46 92 42 L86 48 L81 37 L73 47 L66 36 L58 47 L52 37 L44 48 L40 41 C35 46 31 50 28.5 56 Z',
        ponytail: ' C97 49 92 42 84 38 C80 45 70 46 64 41 C60 46 46 48 40 44 C34 48 31 51 28.5 56 Z',
        bun: ' C97 50 92 42 82 37 C76 40 70 40 64 34.5 C58 40 52 40 46 37 C36 42 31 50 28.5 56 Z',
        buns: ' C97 50 93 44 88 42 C82 46 74 46 70 41 C66 46 60 46 56 41 C52 46 44 46 40 42 C35 44 31 50 28.5 56 Z',
        twin: ' C97 50 92 42 82 37 C76 40 70 40 64 34.5 C58 40 52 40 46 37 C36 42 31 50 28.5 56 Z',
        braids: ' C97 49 92 42 84 38 C76 46 62 46 54 37 C50 44 42 47 37 46 C33 49 30 52 28.5 56 Z',
      }[l.hair] ?? ' C97 50 94 45 89 42 C86 46 80 46 77 40 C72 46 62 45 58 37 C54 44 45 47 39 44 C35 47 31 51 28.5 56 Z';
      out.push(fringe(edge));
      if (l.hair === 'spiky') out.push(blob('M42 24 L36 12 L50 17 L54 6 L64 15 L74 6 L78 17 L92 12 L86 24 C74 17 54 17 42 24 Z', hair));
      if (l.hair === 'twin') out.push(both(`<circle cx="35" cy="45" r="4" fill="${ball('#FF7F8E')}"/>`));
      if (l.hair === 'ponytail') out.push(`<circle cx="92" cy="33" r="4" fill="${ball('#FF7F8E')}"/>`);
      // Fine strands.
      if (l.hair !== 'buzz') out.push(`<path d="M64 18 Q58 24 57 32 M78 20 Q83 26 84 33" ${line(dark(hair, 0.32), 1)} stroke-opacity="0.35"/>`);
    }
    out.push(shine('M39 33 Q46 23.5 58 21.5', 4, 0.36), shine('M64 20.8 L67 20.7', 4, 0.3));
  }

  /* ---- Worn on top ---- */
  if (l.accessory === 'scarf') out.push(blob('M44 73 C52 79 76 79 84 73 C88 77 87 82 82 84 C72 88 56 88 46 84 C41 82 40 77 44 73 Z', '#F2786F'), back ? '' : blob('M74 82 L83 81 L85 97 L76 98 Z', '#F2786F', fold) + `<path d="M76 93 L84.6 92" ${line('#FFFFFF', 1.8)} stroke-opacity="0.8"/>`);
  const cloth = l.topColor === 'white' || l.topColor === 'cream' ? '#F2A0A8' : mix(top, '#FFFFFF', 0.06);
  switch (l.hat) {
    case 'cap': out.push(blob('M31 38 C31 17 46 8 64 8 C82 8 97 17 97 38 C86 32 42 32 31 38 Z', cloth), back ? `<path d="M52 33 Q64 24 76 33" ${line(dark(cloth, 0.4), 2)}/>` : blob(`M${36 + turn} 37 C46 28 82 28 ${92 + turn} 37 C${88 + turn} 44 ${40 + turn} 44 ${36 + turn} 37 Z`, dark(cloth, 0.12)), `<circle cx="64" cy="8.6" r="2.8" fill="${ball(cloth)}"/>`, shine('M40 24 Q46 14 57 12.5', 3.4)); break;
    case 'beanie': out.push(oval(64, 6.5, 7, 6.5, '#FFFFFF'), blob('M31 37 C30 17 46 8.5 64 8.5 C82 8.5 98 17 97 37 Z', cloth), `<path d="M48 13 Q44 23 44 33 M64 10 L64 33 M80 13 Q84 23 84 33" ${line(dark(cloth, 0.3), 1.2)} stroke-opacity="0.5"/>`, `<rect x="28.5" y="30" width="71" height="11.5" rx="5.7" fill="${ball(light(cloth, 0.3))}" ${rim(cloth)}/>`, shine('M39 23 Q44 15 53 13', 3)); break;
    case 'bucket': out.push(blob('M38 30 C38 13 48 8 64 8 C80 8 90 13 90 30 Z', cloth), blob('M38 27 C50 32 78 32 90 27 C96 32 103 39 103 42 C88 48 40 48 25 42 C25 39 32 32 38 27 Z', light(cloth, 0.12)), shine('M45 20 Q49 13 57 12', 3)); break;
    case 'beret': out.push(`<path d="M66 8 Q67 3 71 3" ${line(dark('#E8615F', 0.3), 3)}/>`, blob('M30 32 C24 15 46 6 68 7 C92 8 106 20 98 31 C88 27 46 27 30 32 Z', '#E8615F'), shine('M42 18 Q50 12.5 60 12', 3.4)); break;
    case 'earmuffs': { const band = animal ? 'M31 49 C29 26 45 18.5 64 18.5 C83 18.5 99 26 97 49' : 'M29 49 C27 22 44 12.5 64 12.5 C84 12.5 101 22 99 49'; out.push(`<path d="${band}" ${line('#F7F2F7', 5)}/><path d="${band}" ${line('#D9CCDD', 1)} stroke-opacity="0.8"/>`, both(oval(30, 51, 9, 10.5, '#FFA9B8') + shine('M25.5 47 Q27 43.5 30 43', 2.6, 0.7))); break; }
    case 'party': out.push(blob('M48 27 L64 -2 L80 27 C72 31 56 31 48 27 Z', '#FFCF4D', fold), `<path d="M55 17 L72 24 M60 8 L70 12" ${line('#FF7F8E', 3)}/>`, oval(64, 0, 4.6, 4.6, '#FF7F8E')); break;
    case 'sprout': out.push(`<path d="M64 20 Q63 12 64.5 7" ${line('#6FA857', 2.6)}/>`, blob('M64 9 C54 10 48 4 48 -1 C57 -3 64 2 64 9 Z', '#8FD06F'), blob('M65 8 C66 0 74 -3 81 0 C80 7 73 10 65 8 Z', '#A6DD7F')); break;
    case 'ribbon': out.push(`<g transform="rotate(14 84 24)">${blob('M84 24 C76 14 69 15 69 24 C69 33 76 34 84 24 Z', '#FF7F9C')}${blob('M84 24 C92 14 99 15 99 24 C99 33 92 34 84 24 Z', '#FF7F9C')}${oval(84, 24, 4, 4.4, '#FF5F85')}</g>`); break;
    case 'flower': out.push([0, 72, 144, 216, 288].map(a => oval(+(86 + 6 * Math.sin(a * Math.PI / 180)).toFixed(1), +(27 - 6 * Math.cos(a * Math.PI / 180)).toFixed(1), 4.8, 4.8, '#FFC1D2')).join('') + `<circle cx="86" cy="27" r="3.6" fill="${ball('#FFCF4D')}"/>`); break;
    case 'crown': out.push(blob('M44 24 C42 16 42 10 43 6 C47 9 51 13 54 15 C57 10 61 4 64 1 C67 4 71 10 74 15 C77 13 81 9 85 6 C86 10 86 16 84 24 C74 28 54 28 44 24 Z', '#FFCF4D'), `<circle cx="64" cy="18" r="2.8" fill="${ball('#FF6F91')}"/><circle cx="53" cy="20" r="1.9" fill="${ball('#6FC3DF')}"/><circle cx="75" cy="20" r="1.9" fill="${ball('#6FC3DF')}"/>`); break;
    case 'straw': out.push(blob('M43 28 C43 12 51 6 64 6 C77 6 85 12 85 28 Z', '#F6D88F'), `<path d="M43 25 C52 30 76 30 85 25" ${line('#FF8A80', 5)}/>`, blob('M43 27 C52 32 76 32 85 27 C98 29 109 34 109 37 C98 45 30 45 19 37 C19 34 30 29 43 27 Z', '#F6D88F'), `<path d="M30 37.5 Q64 44 98 37.5" ${line('#D9B063', 1.1)} stroke-opacity="0.6"/>`, shine('M49 18 Q52 11 59 10', 2.8, 0.6)); break;
  }
  out.push('</g>');
  // Raised arms pass in front of the cheeks.
  if (up) out.push(arm(-1, 'tqx-armL'), arm(1, 'tqx-armR'));
  out.push('</g></g>');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128"><defs>${[...defs.values()].join('')}</defs>${out.join('')}</svg>`;
}

/** Walk cycle frames for platforms that swap whole images (native). */
export const walkCycle: Pose[] = ['stepA', 'stand', 'stepB', 'stand'];
