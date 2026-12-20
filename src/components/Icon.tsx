import Svg, { Path } from 'react-native-svg';
import type { ColorValue } from 'react-native';

/**
 * One rounded line-icon set (24×24, 1.9px stroke) for the whole app. The same path
 * strings are drawn into MapLibre pin images on the web (map-icons.ts via Path2D),
 * so a quest type looks identical in lists and on the map.
 */
export const iconPaths = {
  // Existing navigation names (settings screen and older screens)
  index: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M17 7l-3 7-7 3 3-7z',
  quests: 'M5 22V3m0 1c6-5 9 4 15 0v10c-6 4-9-5-15 0',
  itinerary: 'M4 5h16v16H4zM4 10h16M8 3v4m8-4v4M8 14h2m4 0h2M8 17h2',
  expenses: 'M20 8H5a2 2 0 0 1 0-4h13v4M3 6v12q0 2 2 2h15V8M21 12h-5v4h5z',
  collection: 'M12 6Q7 2 2 5v15q5-3 10 1 5-4 10-1V5q-5-3-10 1v15',
  settings: 'M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM19.4 13.5l1.6 1.2-2 3.4-1.9-.7a7 7 0 0 1-2 1.2L14.8 21h-4l-.4-2.4a7 7 0 0 1-2-1.2l-1.9.7-2-3.4 1.6-1.2a7 7 0 0 1 0-3L4.5 9.3l2-3.4 1.9.7a7 7 0 0 1 2-1.2L10.8 3h4l.3 2.4a7 7 0 0 1 2 1.2l1.9-.7 2 3.4-1.6 1.2a7 7 0 0 1 0 3z',
  close: 'M6 6l12 12M18 6 6 18',
  check: 'M4 12l5 5L20 6',
  // Tabs
  map: 'M9 4 3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5zM9 4v13.5M15 6.5V20',
  flag: 'M5 21V4m0 0h11l-2 4 2 4H5',
  memory: 'M4 7h3l1.5-2h7L17 7h3v12H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  heart: 'M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10C19.5 15.4 12 20 12 20z',
  // Map tools
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5 20 20',
  locate: 'M12 19a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 2v3m0 14v3M2 12h3m14 0h3',
  navigate: 'M4 11 20 4l-7 16-2-7z',
  route: 'M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM6 15V9a3 3 0 0 1 3-3h3m6 5v4a3 3 0 0 1-3 3h-5',
  pin: 'M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  follow: 'M12 3v4m0 10v4M3 12h4m10 0h4M12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  // Quest types
  food: 'M7 3v8m-2.5-8v5a2.5 2.5 0 0 0 5 0V3M7 11v10M16.5 21V3c-2 1-3.5 3.5-3.5 7v3h3.5',
  camera: 'M4 7.5h3.2L8.8 5h6.4l1.6 2.5H20V19H4zM12 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  cup: 'M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10.5h1.5a2.5 2.5 0 0 1 0 5H16M8 3.5v2.5M11.5 3.5v2.5',
  bag: 'M5 8h14l-1 12H6zM9 8V6.5a3 3 0 0 1 6 0V8',
  ticket: 'M4 7h16v3.2a1.8 1.8 0 0 0 0 3.6V17H4v-3.2a1.8 1.8 0 0 0 0-3.6zM13 7v2m0 3v1m0 3v1',
  sparkle: 'M12 3c.6 4.2 2.8 6.4 7 7-4.2.6-6.4 2.8-7 7-.6-4.2-2.8-6.4-7-7 4.2-.6 6.4-2.8 7-7zM19 16c.2 1.4.8 2 2 2.2-1.2.2-1.8.8-2 2-.2-1.2-.8-1.8-2-2 1.2-.2 1.8-.8 2-2.2z',
  // Actions and states
  plus: 'M12 5v14M5 12h14',
  back: 'M15 5l-7 7 7 7',
  chevron: 'M9 5l7 7-7 7',
  up: 'M6 15l6-6 6 6',
  down: 'M6 9l6 6 6-6',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
  trash: 'M5 7h14M10 7V4.5h4V7M6.5 7l1 13h9l1-13M10 11v6m4-6v6',
  play: 'M8 5v14l11-7z',
  pause: 'M8 5v14M16 5v14',
  skip: 'M6 5v14l9-7zM18 5v14',
  star: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.8z',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  calendar: 'M4 6h16v14H4zM4 10.5h16M8.5 3.5v4m7-4v4',
  hold: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM10 9v6m4-6v6',
  undo: 'M9 7 4.5 11.5 9 16M5 11.5h9a5 5 0 0 1 0 10h-3',
  external: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  users: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.3c1.8.8 3 2.9 3 5.7',
  share: 'M12 15V3m0 0L8 7m4-4 4 4M5 12v8h14v-8',
  trophy: 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H4.5a3 3 0 0 0 3.5 4M16 6h3.5a3 3 0 0 1-3.5 4M12 13v4m-4 3h8l-1-3H9z',
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2.5v2m0 15v2M2.5 12h2m15 0h2M5.3 5.3l1.4 1.4m10.6 10.6 1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4',
  moon: 'M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z',
  stamp: 'M9 13V9.5a3 3 0 1 1 6 0V13M5 13h14v4H5zM7 20h10',
  album: 'M4 4h16v16H4zM4 15l4.5-4.5L13 15m-1-1 2.5-2.5L20 17M15.5 9a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z',
  list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  door: 'M14 4h5v16h-5M10 16l4-4-4-4M14 12H4',
  wifiOff: 'M3 3l18 18M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 5.5-2.8M19 13a10 10 0 0 0-3-2M2 9.5a15 15 0 0 1 4.5-2.8M22 9.5A15 15 0 0 0 11 5.5M12 20h.01',
} as const;
export type IconName = keyof typeof iconPaths;

export function Icon({ name, color, active, size = 24, filled }: {
  name: IconName | string;
  color: ColorValue;
  active?: boolean;
  size?: number;
  /** Fill the shape too (hearts, stars, play). */
  filled?: boolean;
}) {
  const d = iconPaths[name as IconName] ?? iconPaths.sparkle;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d={d} stroke={color} fill={filled ? color : 'none'} strokeWidth={active ? 2.4 : 1.9}
        strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
