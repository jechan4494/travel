export const modes = ['시스템', '라이트', '다크'] as const;
export type Mode = (typeof modes)[number];

export const space = { sm: 8, md: 16, lg: 24, xl: 32 };
export const light = {
  bg: '#FAF8EF', surface: '#FFFFFF', ink: '#103E35', muted: '#53685E',
  line: '#DDE4DA', accent: '#825911', tint: '#E4EEE3',
  action: '#125544', onAction: '#FFFFFF',
};
const dark = {
  bg: '#0C211D', surface: '#15302B', ink: '#FBF7E7', muted: '#B6CBC1',
  line: '#325047', accent: '#F1CA78', tint: '#224339',
  action: '#ECCA82', onAction: '#152F28',
};
export function palette(mode: Mode, systemDark: boolean) {
  return mode === '다크' || (mode === '시스템' && systemDark) ? dark : light;
}
