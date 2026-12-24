// Pretendard (SIL OFL 1.1, assets/fonts/OFL.txt): one Korean/Latin family for all UI text, in four weights.
// The files are the project's own KS X 1001 subset, so a rare syllable falls back to the system font per glyph.
// Native platforms need one family name per weight; the web build (fonts.web.ts) registers one family with weights.
export const fontFiles = {
  'Pretendard-Medium': require('../../assets/fonts/Pretendard-Medium.otf'),
  'Pretendard-SemiBold': require('../../assets/fonts/Pretendard-SemiBold.otf'),
  'Pretendard-Bold': require('../../assets/fonts/Pretendard-Bold.otf'),
  'Pretendard-ExtraBold': require('../../assets/fonts/Pretendard-ExtraBold.otf'),
};

type Weight = string | number | undefined;
const numeric = (w: Weight) => (w === 'bold' ? 700 : w == null || w === 'normal' ? 500 : Number(w) || 500);

/** The face for a weight: 100–500 Medium, 600 SemiBold, 700 Bold, 800–900 ExtraBold. */
export function faceFor(weight: Weight): { fontFamily: string; fontWeight: 'normal' | '500' | '600' | '700' | '800' } {
  const n = numeric(weight);
  const name = n >= 800 ? 'ExtraBold' : n >= 700 ? 'Bold' : n >= 600 ? 'SemiBold' : 'Medium';
  // A custom face already carries its weight; asking iOS for another one would fall back to the system font.
  return { fontFamily: 'Pretendard-' + name, fontWeight: 'normal' };
}

export function installWebFonts() {}
