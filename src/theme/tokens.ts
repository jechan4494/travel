export const modes = ['시스템', '라이트', '다크'] as const;
export type Mode = (typeof modes)[number];

export const space = { sm: 8, md: 16, lg: 24, xl: 32 };
// The account and trip-list screens share the map's warm paper, coral and ink (see `color` below), so moving
// between them does not feel like another app. Text contrast (WCAG): ink on bg 13.5:1, onAction on action 5.4:1, muted 4.8:1.
export const light = {
  bg: '#FFF9F1', surface: '#FFFFFF', ink: '#292B35', muted: '#6B6E7B',
  line: '#EFE6DA', accent: '#C7443B', tint: '#FFF2D3',
  action: '#FF766D', onAction: '#292B35',
};
// Dark: the same warm hues at night (ink on bg 15.7:1, onAction on action 6.2:1, muted 9.5:1).
const dark = {
  bg: '#1E1B20', surface: '#2A262D', ink: '#FFF4EA', muted: '#CBBFB6',
  line: '#433C45', accent: '#FFC857', tint: '#3A3036',
  action: '#FF8A80', onAction: '#292B35',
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
