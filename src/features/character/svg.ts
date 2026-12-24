// The layered SD character as SVG markup. One pure function draws every part in a fixed layer order, so a
// new item is one more case here and a row in the catalogue. The same string is used by the web map
// (DOM marker), native screens (react-native-svg SvgXml) and Node tests.
//
// Canvas: 128 x 128, feet on y = 118 (the pixel sprites' CELL and BASELINE), so both kinds of character
// share one marker layout. Poses: stand, stepA/stepB (walk cycle), jump, cheer.
import { valueOf } from './catalog';
import { complete, type Look } from './look';

export type Pose = 'stand' | 'stepA' | 'stepB' | 'jump' | 'cheer';
const INK = '#3B2F35';
const W = 'stroke="' + INK + '" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"';

function shade(hex: string, amount: number) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v + amount * (amount < 0 ? v : 255 - v))));
  const r = f((n >> 16) & 255), g = f((n >> 8) & 255), b = f(n & 255);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1).toUpperCase();
}

export type SvgOptions = { pose?: Pose; /** add class names so CSS can animate limbs (web map) */ classes?: boolean;
  /** draw the ground shadow */ shadow?: boolean };

export function characterSvg(look: Look | null | undefined, options: SvgOptions = {}): string {
  const l = complete(look);
  const pose = options.pose ?? 'stand';
  const skin = valueOf('skin', l.skin)!;
  const hair = valueOf('hairColor', l.hairColor)!;
  const top = valueOf('topColor', l.topColor)!;
  const bottom = l.bottom === 'jeans' ? '#5B7DB1' : valueOf('bottomColor', l.bottomColor)!;
  const cls = (name: string) => options.classes ? ` class="${name}"` : '';
  const lift = pose === 'jump' ? -10 : pose === 'stepA' || pose === 'stepB' ? -1.5 : 0;
  const legA = pose === 'stepA' ? -3 : pose === 'stepB' ? 3 : 0;
  const parts: string[] = [];

  if (options.shadow !== false) parts.push(`<ellipse cx="64" cy="117" rx="${pose === 'jump' ? 15 : 21}" ry="5" fill="rgba(55,35,55,.28)"/>`);
  parts.push(`<g${cls('tqx-body')} transform="translate(0 ${lift})">`);

  // Hair that falls behind the head and body.
  if (l.hair === 'long') parts.push(`<path d="M37 50 Q34 92 46 96 L82 96 Q94 92 91 50 Z" fill="${hair}" ${W}/>`);
  if (l.hair === 'ponytail') parts.push(`<path d="M86 40 Q104 50 96 78 Q92 86 88 76 Q94 58 82 48 Z" fill="${hair}" ${W}/>`);
  if (l.hair === 'twin') parts.push(`<path d="M38 50 Q22 62 28 84 Q32 90 36 82 Q34 66 44 56 Z" fill="${hair}" ${W}/>`
    + `<path d="M90 50 Q106 62 100 84 Q96 90 92 82 Q94 66 84 56 Z" fill="${hair}" ${W}/>`);
  if (l.bag === 'backpack') parts.push(`<rect x="40" y="74" width="48" height="26" rx="9" fill="${shade(top, -0.35)}" ${W}/>`);

  // Legs and shoes.
  const shoe = { sneakers: '#FFFFFF', boots: '#7A5240', sandals: '#E0A872', loafers: '#4A3A35' }[l.shoes] ?? '#FFFFFF';
  const leg = (x: number, dy: number, name: string) => {
    const bare = l.bottom === 'shorts' || l.bottom === 'skirt' || l.top === 'dress';
    const fill = bare ? skin : bottom;
    return `<g${cls(name)}><rect x="${x}" y="${96 + dy}" width="11" height="${17 - dy}" rx="4" fill="${fill}" ${W}/>`
      + (l.shoes === 'boots' ? `<rect x="${x - 1}" y="${104}" width="13" height="10" rx="3" fill="${shoe}" ${W}/>` : '')
      + `<ellipse cx="${x + 5.5}" cy="114" rx="8" ry="4.6" fill="${shoe}" ${W}/>`
      + (l.shoes === 'sandals' ? `<path d="M${x + 1} 111 L${x + 10} 111" ${W}/>` : '') + '</g>';
  };
  parts.push(leg(51, legA, 'tqx-legL'), leg(66, -legA, 'tqx-legR'));

  // Bottoms over the hips.
  if (l.top !== 'dress') {
    if (l.bottom === 'skirt') parts.push(`<path d="M48 90 L80 90 L86 106 L42 106 Z" fill="${bottom}" ${W}/>`);
    else if (l.bottom === 'shorts') parts.push(`<path d="M48 90 L80 90 L81 104 L66 104 L64 98 L62 104 L47 104 Z" fill="${bottom}" ${W}/>`);
    else parts.push(`<path d="M48 90 L80 90 L80 99 L48 99 Z" fill="${bottom}" ${W}/>`);
  }

  // Arms behind the torso edges, then the torso.
  const armUp = pose === 'cheer' || pose === 'jump';
  const swing = pose === 'stepA' ? 4 : pose === 'stepB' ? -4 : 0;
  const sleeve = l.top === 'tee' || l.top === 'dress' ? skin : top;
  const arm = (side: -1 | 1, name: string) => {
    const x = side < 0 ? 38 : 80;
    if (armUp) {
      return `<g${cls(name)}><rect x="${x + (side < 0 ? 2 : 0)}" y="58" width="10" height="22" rx="5" fill="${sleeve}" ${W}`
        + ` transform="rotate(${side * 22} ${x + 5} 78)"/><circle cx="${x + 5 + side * 6}" cy="58" r="5.5" fill="${skin}" ${W}/></g>`;
    }
    return `<g${cls(name)} transform="rotate(${side * -6 + (side < 0 ? swing : -swing)} ${x + 5} 78)">`
      + `<rect x="${x}" y="76" width="10" height="20" rx="5" fill="${sleeve}" ${W}/>`
      + `<circle cx="${x + 5}" cy="97" r="5" fill="${skin}" ${W}/></g>`;
  };
  parts.push(arm(-1, 'tqx-armL'), arm(1, 'tqx-armR'));
  if (l.top === 'dress') parts.push(`<path d="M47 74 Q64 70 81 74 L88 106 L40 106 Z" fill="${top}" ${W}/>`);
  else parts.push(`<rect x="46" y="72" width="36" height="${l.top === 'jacket' || l.top === 'hoodie' ? 24 : 22}" rx="10" fill="${top}" ${W}/>`);
  if (l.top === 'shirt') parts.push(`<path d="M58 73 L64 80 L70 73" fill="#FFFFFF" ${W}/><circle cx="64" cy="86" r="1.4" fill="${INK}"/>`);
  if (l.top === 'hoodie') parts.push(`<path d="M52 74 Q64 84 76 74" fill="none" ${W}/><path d="M60 80 L60 88 M68 80 L68 88" ${W}/>`);
  if (l.top === 'sweater') parts.push(`<path d="M47 90 L81 90" ${W}/><path d="M56 72 Q64 77 72 72" fill="none" ${W}/>`);
  if (l.top === 'jacket') parts.push(`<path d="M64 74 L64 96" ${W}/><path d="M56 73 L62 84 M72 73 L66 84" ${W}/>`
    + `<rect x="58" y="74" width="12" height="9" fill="${shade(top, 0.6)}" stroke="none"/>`);
  if (l.top === 'tee') parts.push(`<path d="M56 73 Q64 78 72 73" fill="none" ${W}/>`);

  // Bags worn in front.
  if (l.bag === 'backpack') parts.push(`<path d="M52 74 L52 92 M76 74 L76 92" stroke="${shade(top, -0.45)}" stroke-width="3.5"/>`);
  if (l.bag === 'crossbody') parts.push(`<path d="M50 74 L78 94" stroke="#7A5240" stroke-width="3"/><rect x="74" y="90" width="13" height="11" rx="4" fill="#C98B5E" ${W}/>`);
  if (l.bag === 'tote') parts.push(`<path d="M84 86 Q90 76 96 86" fill="none" ${W}/><rect x="82" y="86" width="16" height="16" rx="3" fill="#F3E3C3" ${W}/>`);
  if (l.bag === 'camera') parts.push(`<path d="M52 74 Q64 84 76 74" fill="none" stroke="#4A3A35" stroke-width="2.4"/>`
    + `<rect x="57" y="80" width="14" height="10" rx="3" fill="#4A4A52" ${W}/><circle cx="64" cy="85" r="3" fill="#8EC5F0" ${W}/>`);

  // Head.
  parts.push(`<g${cls('tqx-head')}>`);
  if (l.hair === 'bun') parts.push(`<circle cx="64" cy="20" r="10" fill="${hair}" ${W}/>`);
  if (l.hair === 'curly') parts.push([30, 44, 64, 84, 98].map((x, i) => `<circle cx="${x}" cy="${[46, 30, 24, 30, 46][i]}" r="11" fill="${hair}" ${W}/>`).join(''));
  parts.push(`<ellipse cx="64" cy="50" rx="30" ry="28" fill="${skin}" ${W}/>`);
  parts.push(`<ellipse cx="34.5" cy="54" rx="4" ry="5.5" fill="${skin}" ${W}/><ellipse cx="93.5" cy="54" rx="4" ry="5.5" fill="${skin}" ${W}/>`);

  // Face.
  const eye = (x: number) => `<ellipse cx="${x}" cy="55" rx="3.6" ry="4.4" fill="${INK}"/><circle cx="${x + 1.2}" cy="53.4" r="1.3" fill="#FFFFFF"/>`;
  const closed = (x: number, up = true) => `<path d="M${x - 4} 55 Q${x} ${up ? 51 : 59} ${x + 4} 55" fill="none" ${W}/>`;
  // Open eyes sit in their own group so the map can make them blink now and then (CSS on .tqx-eyes).
  const blinking = (svg: string) => `<g${cls('tqx-eyes')}>${svg}</g>`;
  switch (l.face) {
    case 'grin': parts.push(closed(52), closed(76), `<path d="M57 63 Q64 72 71 63 Z" fill="#E86A6A" ${W}/>`); break;
    case 'wink': parts.push(blinking(eye(52)), closed(76), `<path d="M59 64 Q64 68 69 64" fill="none" ${W}/>`); break;
    case 'calm': parts.push(`<path d="M48 55 L56 55 M72 55 L80 55" ${W}/>`, `<path d="M60 65 L68 65" ${W}/>`); break;
    case 'sleepy': parts.push(closed(52, false), closed(76, false), `<ellipse cx="64" cy="66" rx="2.5" ry="2" fill="${INK}"/>`); break;
    case 'surprised': parts.push(blinking(eye(52) + eye(76)), `<ellipse cx="64" cy="66" rx="3.4" ry="4.2" fill="#E86A6A" ${W}/>`); break;
    default: parts.push(blinking(eye(52) + eye(76)), `<path d="M59 63 Q64 68 69 63" fill="none" ${W}/>`);
  }
  if (pose === 'cheer' && l.face !== 'grin') parts.push(`<path d="M59 64 Q64 70 69 64" fill="none" ${W}/>`);
  const blush = l.accessory === 'blush' ? 0.75 : 0.35;
  parts.push(`<ellipse cx="45" cy="63" rx="5" ry="3" fill="#FF8FAB" opacity="${blush}"/><ellipse cx="83" cy="63" rx="5" ry="3" fill="#FF8FAB" opacity="${blush}"/>`);

  // Hair in front (fringe) per style.
  switch (l.hair) {
    case 'buzz': parts.push(`<path d="M36 42 Q64 14 92 42 Q78 32 64 32 Q50 32 36 42 Z" fill="${hair}" ${W}/>`); break;
    case 'bob': parts.push(`<path d="M33 60 Q28 22 64 20 Q100 22 95 60 Q92 46 86 40 Q72 46 54 36 Q46 44 40 46 Q36 52 33 60 Z" fill="${hair}" ${W}/>`); break;
    case 'curly': parts.push(`<path d="M36 44 Q46 30 56 40 Q64 30 72 40 Q82 30 92 44 Q80 24 64 24 Q48 24 36 44 Z" fill="${hair}" ${W}/>`); break;
    case 'long': case 'twin': case 'ponytail': case 'bun':
      parts.push(`<path d="M34 54 Q30 22 64 20 Q98 22 94 54 Q88 40 78 36 Q70 44 58 40 Q48 46 40 44 Q36 48 34 54 Z" fill="${hair}" ${W}/>`); break;
    default: parts.push(`<path d="M34 50 Q32 20 64 18 Q96 20 94 50 Q88 34 76 32 L72 38 L66 31 Q52 40 40 38 Q36 42 34 50 Z" fill="${hair}" ${W}/>`);
  }
  if (l.hair === 'twin') parts.push(`<circle cx="38" cy="50" r="3" fill="${shade(top, -0.1)}" ${W}/><circle cx="90" cy="50" r="3" fill="${shade(top, -0.1)}" ${W}/>`);

  // Accessories on the face.
  if (l.accessory === 'glasses') parts.push(`<circle cx="52" cy="55" r="7.5" fill="rgba(255,255,255,.25)" ${W}/><circle cx="76" cy="55" r="7.5" fill="rgba(255,255,255,.25)" ${W}/><path d="M59.5 55 L68.5 55" ${W}/>`);
  if (l.accessory === 'sunglasses') parts.push(`<rect x="43" y="49" width="17" height="11" rx="5" fill="${INK}"/><rect x="68" y="49" width="17" height="11" rx="5" fill="${INK}"/><path d="M60 53 L68 53" ${W}/>`);
  if (l.accessory === 'star') parts.push(`<path d="M86 60 l2 4 4 .6 -3 2.8 .8 4.2 -3.8 -2 -3.8 2 .8 -4.2 -3 -2.8 4 -.6z" fill="#FFC857" ${W}/>`);

  // Hats on top.
  const band = shade(top, -0.15);
  switch (l.hat) {
    case 'cap': parts.push(`<path d="M36 38 Q38 14 64 14 Q90 14 92 38 Z" fill="${band}" ${W}/><path d="M86 36 Q104 36 108 42 L88 42 Z" fill="${band}" ${W}/><circle cx="64" cy="15" r="3" fill="${band}" ${W}/>`); break;
    case 'beanie': parts.push(`<path d="M35 40 Q36 10 64 10 Q92 10 93 40 Z" fill="${band}" ${W}/><rect x="33" y="34" width="62" height="9" rx="4" fill="${shade(band, 0.3)}" ${W}/><circle cx="64" cy="9" r="6" fill="#FFFFFF" ${W}/>`); break;
    case 'ribbon': parts.push(`<path d="M76 24 L66 16 L66 32 Z M76 24 L86 16 L86 32 Z" fill="#FF6F91" ${W}/><circle cx="76" cy="24" r="3.5" fill="#FF6F91" ${W}/>`); break;
    case 'flower': parts.push([0, 72, 144, 216, 288].map(a => `<circle cx="${80 + 5 * Math.cos(a * Math.PI / 180)}" cy="${28 + 5 * Math.sin(a * Math.PI / 180)}" r="4" fill="#FFB3C7" ${W}/>`).join('') + `<circle cx="80" cy="28" r="3" fill="#FFC857" ${W}/>`); break;
    case 'crown': parts.push(`<path d="M46 26 L50 8 L58 18 L64 4 L70 18 L78 8 L82 26 Z" fill="#FFC857" ${W}/><circle cx="64" cy="18" r="2.4" fill="#FF6F91"/>`); break;
    case 'straw': parts.push(`<ellipse cx="64" cy="34" rx="42" ry="9" fill="#F1D58A" ${W}/><path d="M42 34 Q44 12 64 12 Q84 12 86 34 Z" fill="#F1D58A" ${W}/><path d="M43 29 L85 29" stroke="#FF8A80" stroke-width="4"/>`); break;
  }
  parts.push('</g></g>');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">${parts.join('')}</svg>`;
}

/** Walk cycle frames for platforms that swap whole images (native). */
export const walkCycle: Pose[] = ['stepA', 'stand', 'stepB', 'stand'];
