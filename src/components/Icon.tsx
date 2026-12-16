import Svg, { Path } from 'react-native-svg';
import type { ColorValue } from 'react-native';

const paths = {
  index: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M17 7l-3 7-7 3 3-7z',
  quests: 'M5 22V3m0 1c6-5 9 4 15 0v10c-6 4-9-5-15 0',
  itinerary: 'M4 5h16v16H4zM4 10h16M8 3v4m8-4v4M8 14h2m4 0h2M8 17h2',
  expenses: 'M20 8H5a2 2 0 0 1 0-4h13v4M3 6v12q0 2 2 2h15V8M21 12h-5v4h5z',
  collection: 'M12 6Q7 2 2 5v15q5-3 10 1 5-4 10-1V5q-5-3-10 1v15',
  settings: 'M3 7h4m4 0h10M3 17h10m4 0h4M7 5h4v4H7zM13 15h4v4h-4z',
  close: 'M6 6l12 12M18 6 6 18',
  check: 'M4 12l5 5L20 6',
};

export function Icon({ name, color, active }: {
  name: keyof typeof paths;
  color: ColorValue;
  active?: boolean;
}) {
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24">
      <Path d={paths[name]} stroke={color} fill="none" strokeWidth={active ? 2.4 : 1.7}
        strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
