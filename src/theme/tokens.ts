export const modes = ['시스템', '라이트', '다크'] as const;
export type Mode = (typeof modes)[number];

export const space = { sm: 8, md: 16, lg: 24, xl: 32 };
// The account and trip-list screens share the map's cream paper, forest green and ink (see `color` below), so moving
// between them does not feel like another app. Text contrast (WCAG): ink on bg 12.7:1, onAction on action 4.9:1, muted 5.4:1.
export const light = {
  bg: '#FFFAF2', surface: '#FFFFFF', ink: '#25332E', muted: '#5E6B65',
  line: '#EEE6D9', accent: '#2F6B58', tint: '#EEF6EF',
  action: '#397D67', onAction: '#FFFFFF',
};
// Dark: a warm night forest, not black (ink on bg 15.3:1, onAction on action 9.2:1, muted 9.3:1).
const dark = {
  bg: '#141B18', surface: '#1E2723', ink: '#F4EFE6', muted: '#B5BFB9',
  line: '#2E3A35', accent: '#FFB37A', tint: '#22312B',
  action: '#8FD3B6', onAction: '#10261E',
};
export function palette(mode: Mode, systemDark: boolean) {
  return mode === '다크' || (mode === '시스템' && systemDark) ? dark : light;
}

/**
 * TripQuest design language ("Cozy Adventure"): cream travel-journal paper, forest green for the way forward and
 * every primary action, warm orange for "us" and quests, butter for rewards. One accent per meaning, never more.
 * Ink variants are the darker shades for text on light surfaces; white text sits only on primary and primaryInk.
 * Contrast: white on primary 4.9:1 (7.2:1 on primaryInk), primaryInk on primarySoft 6.2:1, secondaryInk on secondarySoft 5.2:1,
 * muted on bg 5.4:1 and on sunken 4.8:1. faint (2.2:1) is decoration only, never the sole carrier of information.
 */
export const color = {
  primary: '#397D67', primaryInk: '#2B6150', primarySoft: '#DDF3E7', onPrimary: '#FFFFFF',
  secondary: '#FF9955', secondaryInk: '#A24A14', secondarySoft: '#FFEBDC',
  accent: '#FFD978', accentInk: '#8A5A00', accentSoft: '#FFF4D2',
  bg: '#FFFAF2', surface: '#FFFFFF', raised: '#FFFDF8', sunken: '#F5EEE2',
  text: '#25332E', muted: '#5E6B65', faint: '#A5AEA9',
  line: '#EEE6D9', lineStrong: '#E1D6C5',
  scrim: 'rgba(23,32,28,0.42)', hold: '#9AA3A0', holdSoft: '#EEF0EE',
  danger: '#D2483E', dangerSoft: '#FDE8E5',
  plan: '#397D67', walk: '#FF9955', gps: '#3D8BD9',
} as const;

export const spacing = { xxs: 4, xs: 6, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28 } as const;
/** Softly rounded, not pill-shaped: pills are kept for chips and tags only. */
export const radius = { sm: 10, md: 14, lg: 18, xl: 26, pill: 999 } as const;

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

/** Warm, low shadows: one for resting cards, one for floating map controls, one for the sheet. */
export const shadow = {
  card: { shadowColor: '#4A3A20', shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
  float: { shadowColor: '#3A2E18', shadowOpacity: 0.14, shadowRadius: 14, shadowOffset: { width: 0, height: 4 }, elevation: 5 },
  sheet: { shadowColor: '#3A2E18', shadowOpacity: 0.12, shadowRadius: 20, shadowOffset: { width: 0, height: -4 }, elevation: 12 },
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
