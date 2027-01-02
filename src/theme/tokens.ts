export const modes = ['시스템', '라이트', '다크'] as const;
export type Mode = (typeof modes)[number];

export const space = { sm: 8, md: 16, lg: 24, xl: 32 };
// The account and trip-list screens share the map's paper, ocean blue and ink (see `color` below), so moving between
// them does not feel like another app. tests/theme.test.mjs holds every text pair to WCAG AA (4.5:1).
export const light = {
  bg: '#F4F7FB', surface: '#FFFFFF', ink: '#17233A', muted: '#55627A',
  line: '#E1E8F1', accent: '#114A96', tint: '#E6EFFB',
  action: '#1B66C9', onAction: '#FFFFFF',
};
// Dark: a night sea, not black.
export const dark = {
  bg: '#0F1624', surface: '#192234', ink: '#EEF3FA', muted: '#AAB6C8',
  line: '#2A364B', accent: '#FFB199', tint: '#1F2B41',
  action: '#8FBEFF', onAction: '#0B1E3A',
};
export function palette(mode: Mode, systemDark: boolean) {
  return mode === '다크' || (mode === '시스템' && systemDark) ? dark : light;
}

/**
 * TripQuest design language ("Clear Day"): cool white paper, ocean blue for the way forward and every primary action,
 * coral for "us" and quests, sun yellow for rewards. Green is kept for one thing: been there. One accent per meaning.
 * Ink variants are the darker shades for text on light surfaces; white text sits only on primary, primaryInk and done.
 * faint is decoration only, never the sole carrier of information.
 */
export const color = {
  primary: '#1B66C9', primaryInk: '#114A96', primarySoft: '#E2EEFC', onPrimary: '#FFFFFF',
  secondary: '#FF7F5C', secondaryInk: '#AD3A19', secondarySoft: '#FFEAE3',
  accent: '#FFD15C', accentInk: '#7A5200', accentSoft: '#FFF3D1',
  bg: '#F4F7FB', surface: '#FFFFFF', raised: '#FBFCFE', sunken: '#EAEFF6',
  text: '#17233A', muted: '#55627A', faint: '#A3ADBE',
  line: '#E1E8F1', lineStrong: '#CBD5E3',
  scrim: 'rgba(16,26,46,0.42)', hold: '#8592A6', holdSoft: '#ECF0F5',
  danger: '#D2483E', dangerSoft: '#FDE8E5', done: '#2B8453',
  plan: '#0E8C86', walk: '#FF7F5C', gps: '#3D8BD9',
} as const;

export const spacing = { xxs: 4, xs: 6, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28 } as const;
/** Softly rounded, not pill-shaped: pills are kept for chips and tags only. */
export const radius = { sm: 10, md: 14, lg: 20, xl: 28, pill: 999 } as const;

/**
 * Pretendard for all interface text (see theme/fonts and components/Text): weight carries the hierarchy, size
 * steps are few. Jua, the rounded game face, is kept only for game moments (level, XP, rewards): `game` below.
 */
export const type = {
  display: { fontSize: 24, lineHeight: 31, fontWeight: '800' as const, letterSpacing: -0.4 },
  title: { fontSize: 19, lineHeight: 25, fontWeight: '800' as const, letterSpacing: -0.3 },
  heading: { fontSize: 16, lineHeight: 22, fontWeight: '700' as const, letterSpacing: -0.2 },
  body: { fontSize: 15, lineHeight: 22, fontWeight: '500' as const },
  label: { fontSize: 13, lineHeight: 18, fontWeight: '700' as const },
  caption: { fontSize: 12, lineHeight: 17, fontWeight: '600' as const },
  eyebrow: { fontSize: 12, lineHeight: 16, fontWeight: '700' as const, letterSpacing: 0.2 },
  game: { fontFamily: 'Jua', fontSize: 16, lineHeight: 21 },
} as const;

/** Cool, low shadows: one for resting cards, one for floating map controls, one for the sheet. */
export const shadow = {
  card: { shadowColor: '#1B2B4A', shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
  float: { shadowColor: '#14233F', shadowOpacity: 0.14, shadowRadius: 14, shadowOffset: { width: 0, height: 4 }, elevation: 5 },
  sheet: { shadowColor: '#14233F', shadowOpacity: 0.12, shadowRadius: 20, shadowOffset: { width: 0, height: -4 }, elevation: 12 },
} as const;

/** Durations in ms. Everything animated also respects the system "reduce motion" setting. */
export const motion = {
  fast: 140, base: 220, slow: 360,
  spring: { damping: 22, stiffness: 240, mass: 0.9 },
  /** Buttons and chips: a quick, slightly bouncy squeeze. */
  press: { damping: 18, stiffness: 420, mass: 0.6 },
} as const;

/** Minimum touch target (Apple HIG). */
export const touch = 44;
