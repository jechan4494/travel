/* eslint-disable @typescript-eslint/no-require-imports -- font files are bundled assets */
// Web: one "Pretendard" family with four @font-face weights (WOFF2 subsets, about 270 KB each), so ordinary
// fontWeight values pick the right face and the browser never synthesises a fake bold. Text falls back to the
// system font until the files arrive (font-display: swap). License: SIL OFL 1.1, assets/fonts/OFL.txt.
import { Asset } from 'expo-asset';

const files = {
  500: require('../../assets/fonts/Pretendard-Medium.woff2'),
  600: require('../../assets/fonts/Pretendard-SemiBold.woff2'),
  700: require('../../assets/fonts/Pretendard-Bold.woff2'),
  800: require('../../assets/fonts/Pretendard-ExtraBold.woff2'),
} as const;
export const fontFiles = {};
export const FAMILY = 'Pretendard, -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Malgun Gothic", system-ui, sans-serif';

type Weight = string | number | undefined;
const numeric = (w: Weight) => (w === 'bold' ? 700 : w == null || w === 'normal' ? 500 : Number(w) || 500);

export function faceFor(weight: Weight): { fontFamily: string; fontWeight: 'normal' | '500' | '600' | '700' | '800' } {
  const n = numeric(weight);
  return { fontFamily: FAMILY, fontWeight: n >= 800 ? '800' : n >= 700 ? '700' : n >= 600 ? '600' : '500' };
}

export function installWebFonts() {
  if (typeof document === 'undefined' || document.getElementById('tq-fonts')) return;
  const style = document.createElement('style');
  style.id = 'tq-fonts';
  style.textContent = Object.entries(files).map(([weight, module]) =>
    `@font-face{font-family:Pretendard;font-weight:${weight};font-display:swap;src:url(${Asset.fromModule(module).uri}) format('woff2')}`)
    .join('\n') + `\nbody{font-family:${FAMILY};-webkit-font-smoothing:antialiased}`;
  document.head.appendChild(style);
}
