// Original "mochi" explorer characters drawn as SVG sprite frames.
// No value imports: the same strings feed CSS sprites on the web and SvgXml on native.
import type { Avatar, Hat, Member } from '../../types/adventure';
import type { Pose } from './motion';

export const FRAME_W = 48;
export const FRAME_H = 60;
export const FRAMES: Record<Pose, { count: number; ms: number }> = {
  idle: { count: 2, ms: 1100 },
  walk: { count: 4, ms: 520 },
  run: { count: 4, ms: 360 },
  arrive: { count: 4, ms: 900 },
  joy: { count: 4, ms: 800 },
};

export const bodies = ['#FFD6A5', '#FFC6D9', '#BDE0FE', '#CDEAC0', '#E2D1F9', '#FFF1A8'];
export const accents = ['#7FB3D5', '#FF8FAB', '#F4A261', '#6CC4A1', '#9D8DF1', '#E76F51'];
export const hats: { id: Hat; label: string }[] = [
  { id: 'cap', label: '모자' }, { id: 'ribbon', label: '리본' }, { id: 'flower', label: '꽃' },
  { id: 'beanie', label: '비니' }, { id: 'crown', label: '왕관' }, { id: 'none', label: '없음' },
];
const defaults: Avatar[] = [
  { body: '#FFD6A5', accent: '#7FB3D5', hat: 'cap' },
  { body: '#FFC6D9', accent: '#FF8FAB', hat: 'ribbon' },
  { body: '#BDE0FE', accent: '#6CC4A1', hat: 'beanie' },
  { body: '#CDEAC0', accent: '#9D8DF1', hat: 'flower' },
];

const HEX = /^#[0-9A-Fa-f]{6}$/;
export function avatarOf(member: Pick<Member, 'avatar'> | undefined, index: number): Avatar {
  const base = defaults[index % defaults.length]!;
  const a = member?.avatar;
  if (!a) return base;
  return {
    body: HEX.test(a.body) ? a.body : base.body,
    accent: HEX.test(a.accent) ? a.accent : base.accent,
    hat: hats.some(h => h.id === a.hat) ? a.hat : base.hat,
  };
}

const INK = '#5B4A5E';

function shade(hex: string, amount: number) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * (1 - amount))));
  return '#' + [f(n >> 16), f((n >> 8) & 255), f(n & 255)].map(v => v.toString(16).padStart(2, '0')).join('');
}

function hat(kind: Hat, color: string, top: number) {
  const y = top;
  switch (kind) {
    case 'cap':
      return `<path d="M12 ${y + 6} Q24 ${y - 8} 36 ${y + 6} Z" fill="${color}" stroke="${INK}" stroke-width="1.5"/>` +
        `<path d="M30 ${y + 5} Q38 ${y + 4} 42 ${y + 7} L30 ${y + 8} Z" fill="${shade(color, 0.2)}" stroke="${INK}" stroke-width="1.2"/>` +
        `<circle cx="24" cy="${y - 1}" r="1.8" fill="${shade(color, 0.3)}"/>`;
    case 'ribbon':
      return `<path d="M29 ${y + 1} L22 ${y - 5} L23 ${y + 6} Z M31 ${y + 1} L38 ${y - 5} L37 ${y + 6} Z" fill="${color}" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>` +
        `<circle cx="30" cy="${y + 1}" r="2.6" fill="${shade(color, 0.15)}" stroke="${INK}" stroke-width="1.1"/>`;
    case 'flower':
      return [0, 72, 144, 216, 288].map(d => {
        const r = d * Math.PI / 180;
        return `<circle cx="${(28 + Math.cos(r) * 3.6).toFixed(1)}" cy="${(y + Math.sin(r) * 3.6).toFixed(1)}" r="2.8" fill="${color}" stroke="${INK}" stroke-width="0.9"/>`;
      }).join('') + `<circle cx="28" cy="${y}" r="2.2" fill="#FFE27A"/>` +
        `<path d="M28 ${y + 4} Q27 ${y + 7} 25 ${y + 8}" stroke="#6CC4A1" stroke-width="1.5" fill="none"/>`;
    case 'beanie':
      return `<path d="M11 ${y + 7} Q24 ${y - 10} 37 ${y + 7} Z" fill="${color}" stroke="${INK}" stroke-width="1.5"/>` +
        `<rect x="10" y="${y + 4}" width="28" height="5" rx="2.5" fill="${shade(color, 0.18)}" stroke="${INK}" stroke-width="1.2"/>` +
        `<circle cx="24" cy="${y - 4}" r="3.4" fill="#FFFFFF" stroke="${INK}" stroke-width="1.2"/>`;
    case 'crown':
      return `<path d="M15 ${y + 6} L16 ${y - 4} L20 ${y + 1} L24 ${y - 6} L28 ${y + 1} L32 ${y - 4} L33 ${y + 6} Z" fill="#FFD166" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/>` +
        `<circle cx="24" cy="${y + 2}" r="1.6" fill="${color}"/>`;
    default:
      return '';
  }
}

type Frame = { dy: number; squash: number; lean: number; lf: number; rf: number; lift: number;
  arms: 'down' | 'swing' | 'up'; happy: boolean; heart: number | null };

function framePose(pose: Pose, i: number): Frame {
  const base: Frame = { dy: 0, squash: 1, lean: 0, lf: 0, rf: 0, lift: 0, arms: 'down', happy: false, heart: null };
  switch (pose) {
    case 'idle': return { ...base, dy: i ? 1 : 0, squash: i ? 0.97 : 1 };
    case 'walk': return { ...base, dy: [0, -2, 0, -2][i]!, lf: [3, 0, -3, 0][i]!, rf: [-3, 0, 3, 0][i]!,
      lift: [0, 2, 0, 2][i]!, arms: 'swing' };
    case 'run': return { ...base, dy: [-1, -5, -1, -5][i]!, lean: 9, lf: [5, 0, -5, 0][i]!, rf: [-5, 0, 5, 0][i]!,
      lift: [1, 3, 1, 3][i]!, arms: 'swing' };
    case 'arrive': return { ...base, dy: [-2, -12, -7, 0][i]!, squash: [1, 1.04, 1.02, 0.88][i]!, arms: i === 1 || i === 2 ? 'up' : 'down' };
    case 'joy': return { ...base, dy: [0, -3, 0, -3][i]!, arms: 'up', happy: true, heart: [0, -3, -6, -9][i]! };
  }
}

/** One 48x60 frame, facing right. */
function drawFrame(a: Avatar, pose: Pose, i: number) {
  const f = framePose(pose, i);
  const foot = shade(a.body, 0.25);
  const cy = 36 + f.dy;
  const ry = 14 * f.squash;
  const top = cy - ry - 3;
  const armY = cy + 1;
  const swing = f.arms === 'swing' ? (i % 2 ? 2 : -2) : 0;
  const arms = f.arms === 'up'
    ? `<ellipse cx="9" cy="${armY - 9}" rx="3.2" ry="5" transform="rotate(-25 9 ${armY - 9})" fill="${a.body}" stroke="${INK}" stroke-width="1.4"/>` +
      `<ellipse cx="39" cy="${armY - 9}" rx="3.2" ry="5" transform="rotate(25 39 ${armY - 9})" fill="${a.body}" stroke="${INK}" stroke-width="1.4"/>`
    : `<ellipse cx="${10 + swing}" cy="${armY}" rx="3.2" ry="4.6" fill="${a.body}" stroke="${INK}" stroke-width="1.4"/>` +
      `<ellipse cx="${38 - swing}" cy="${armY}" rx="3.2" ry="4.6" fill="${a.body}" stroke="${INK}" stroke-width="1.4"/>`;
  const eyes = f.happy
    ? `<path d="M24 ${cy - 3} q2.2 -3 4.4 0 M31 ${cy - 3} q2.2 -3 4.4 0" stroke="${INK}" stroke-width="1.8" fill="none" stroke-linecap="round"/>`
    : `<ellipse cx="26" cy="${cy - 3}" rx="1.9" ry="2.5" fill="${INK}"/><ellipse cx="33" cy="${cy - 3}" rx="1.9" ry="2.5" fill="${INK}"/>` +
      `<circle cx="26.7" cy="${cy - 4}" r="0.7" fill="#FFFFFF"/><circle cx="33.7" cy="${cy - 4}" r="0.7" fill="#FFFFFF"/>`;
  const heart = f.heart === null ? '' :
    `<path transform="translate(35 ${13 + f.heart}) scale(0.5)" d="M0 4 C0 -2 8 -2 8 4 C8 -2 16 -2 16 4 C16 10 8 14 8 16 C8 14 0 10 0 4 Z" fill="#FF6B8B" stroke="${INK}" stroke-width="1.6"/>`;
  return `<g transform="rotate(${f.lean} 24 ${cy + 10})">` +
    `<ellipse cx="${18 + f.lf}" cy="${50 - f.lift}" rx="4.6" ry="3.2" fill="${foot}" stroke="${INK}" stroke-width="1.3"/>` +
    `<ellipse cx="${30 + f.rf}" cy="${50 - (f.lift ? 0 : 0)}" rx="4.6" ry="3.2" fill="${foot}" stroke="${INK}" stroke-width="1.3"/>` +
    arms +
    `<ellipse cx="24" cy="${cy}" rx="15" ry="${ry.toFixed(1)}" fill="${a.body}" stroke="${INK}" stroke-width="1.7"/>` +
    `<path d="M11 ${cy + 5} Q24 ${cy + 11} 37 ${cy + 5} L37 ${cy + 8} Q24 ${cy + 14} 11 ${cy + 8} Z" fill="${a.accent}" stroke="${INK}" stroke-width="1.2"/>` +
    `<path d="M15 ${cy + 8} l-3 7 l5 -1 Z" fill="${a.accent}" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"/>` +
    eyes +
    `<ellipse cx="22" cy="${cy + 1.5}" rx="2.6" ry="1.5" fill="#FF9EB5" opacity="0.7"/><ellipse cx="37" cy="${cy + 1.5}" rx="2.3" ry="1.5" fill="#FF9EB5" opacity="0.7"/>` +
    (f.happy ? `<path d="M28 ${cy + 1} q2 3 4 0" stroke="${INK}" stroke-width="1.4" fill="#FF8FAB"/>`
      : `<path d="M28.5 ${cy + 1.2} q1.5 1.6 3 0" stroke="${INK}" stroke-width="1.3" fill="none" stroke-linecap="round"/>`) +
    hat(a.hat, a.accent, top + 2) +
    `</g>` + heart;
}

export function frameSvg(a: Avatar, pose: Pose, i: number) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${FRAME_W}" height="${FRAME_H}" viewBox="0 0 ${FRAME_W} ${FRAME_H}">` +
    drawFrame(a, pose, i % FRAMES[pose].count) + '</svg>';
}

/** Horizontal sprite strip for CSS steps() animation. */
export function stripSvg(a: Avatar, pose: Pose) {
  const n = FRAMES[pose].count;
  const frames = Array.from({ length: n }, (_, i) => `<g transform="translate(${i * FRAME_W} 0)">${drawFrame(a, pose, i)}</g>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${FRAME_W * n}" height="${FRAME_H}" viewBox="0 0 ${FRAME_W * n} ${FRAME_H}">` +
    frames.join('') + '</svg>';
}

export const dataUri = (svg: string) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
