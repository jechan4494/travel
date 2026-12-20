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

/**
 * TripQuest design language: warm travel-diary paper, coral for "us", teal for the way
 * forward, butter for rewards. Contrast is checked against white text and the light map:
 * primaryInk and secondaryInk are the darker shades used for text on light surfaces.
 */
export const color = {
  primary: '#FF766D', primaryInk: '#C7443B', primarySoft: '#FFE6E2',
  secondary: '#58BCA9', secondaryInk: '#2C7C6D', secondarySoft: '#DDF2EC',
  accent: '#FFC857', accentInk: '#8A5A00', accentSoft: '#FFF2D3',
  bg: '#FFF9F1', surface: '#FFFFFF', raised: '#FFFDF9',
  text: '#292B35', muted: '#6B6E7B', faint: '#A3A5AE',
  line: '#EFE6DA', lineStrong: '#E1D5C6',
  scrim: 'rgba(41,43,53,0.38)', hold: '#9AA0AE', holdSoft: '#EEF0F3',
  plan: '#58BCA9', walk: '#FF766D', gps: '#3D8BD9',
} as const;

export const spacing = { xxs: 4, xs: 6, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28 } as const;
export const radius = { sm: 10, md: 14, lg: 20, xl: 28, pill: 999 } as const;

/** Jua is the rounded display face (OFL); body copy uses the system font for legibility. */
export const type = {
  display: { fontFamily: 'Jua', fontSize: 24, lineHeight: 30 },
  title: { fontFamily: 'Jua', fontSize: 19, lineHeight: 25 },
  heading: { fontFamily: 'Jua', fontSize: 16, lineHeight: 22 },
  body: { fontSize: 15, lineHeight: 21, fontWeight: '500' as const },
  label: { fontSize: 13, lineHeight: 17, fontWeight: '700' as const },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '500' as const },
} as const;

export const shadow = {
  card: { shadowColor: '#5A3E2B', shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 2 },
  float: { shadowColor: '#5A3E2B', shadowOpacity: 0.16, shadowRadius: 14, shadowOffset: { width: 0, height: 5 }, elevation: 6 },
  sheet: { shadowColor: '#5A3E2B', shadowOpacity: 0.14, shadowRadius: 18, shadowOffset: { width: 0, height: -4 }, elevation: 12 },
} as const;

/** Durations in ms. Everything animated also respects the system "reduce motion" setting. */
export const motion = { fast: 140, base: 220, slow: 360, spring: { damping: 22, stiffness: 240, mass: 0.9 } } as const;

/** Minimum touch target (Apple HIG). */
export const touch = 44;
