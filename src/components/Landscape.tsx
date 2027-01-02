import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useColors } from '@/stores/appearance';
import { light } from '@/theme/tokens';

/** A bay with a dotted way from one pin to the next. */
export function Landscape() {
  const c = useColors(), day = c === light;
  const [sky, far, hill, sea, sand, glow] = day
    ? ['#CFE6FB', '#9CC7EE', '#5E9FDC', '#3F8CDB', '#FFE7B8', '#FFD15C'] : ['#14233F', '#1F3A63', '#25508A', '#1A4A80', '#C9A867', '#F3D9A0'];
  return (
    <Svg width="100%" height="100%" viewBox="0 0 360 236" preserveAspectRatio="xMidYMid slice">
      <Rect width="360" height="236" fill={sky} />
      <Circle cx="276" cy="62" r="27" fill={glow} />
      <Path d="M36 62q0-11 12-11 4-11 16-9 11-3 15 9 12 0 12 11zM178 42q0-8 9-8 4-9 13-7 9-2 12 7 9 0 9 8z" fill={day ? '#FFFFFF' : '#2C4368'} />
      <Path d="M0 132Q52 84 104 112T214 100 360 118V236H0Z" fill={far} />
      <Path d="M0 156Q70 112 142 142T286 132 360 142V236H0Z" fill={hill} />
      <Path d="M0 170Q96 150 190 170T360 162V236H0Z" fill={sea} />
      <Path d="M28 184h34m22 8h22m148-12h40m-92 14h24" stroke={day ? '#BBDDFA' : '#4C7FB5'} strokeWidth={2.5} strokeLinecap="round" fill="none" />
      <Path d="M0 204Q82 176 172 202T360 190V236H0Z" fill={sand} />
      <Path d="M0 222Q110 200 214 220T360 212V236H0Z" fill={c.bg} />
      <Path d="M74 190C112 158 150 214 196 180S246 128 268 140" stroke="#FFFFFF" strokeWidth={4} strokeLinecap="round" strokeDasharray="1 10" fill="none" />
      <Path d="M74 192s-13-12-13-23a13 13 0 0 1 26 0c0 11-13 23-13 23z" fill="#2B8453" stroke="#FFFFFF" strokeWidth={2.5} />
      <Path d="M68.500 169l4 4 7-8" stroke="#FFFFFF" strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <Path d="M268 142s-16-15-16-28a16 16 0 0 1 32 0c0 13-16 28-16 28z" fill="#FF7F5C" stroke="#FFFFFF" strokeWidth={2.5} />
      <Circle cx="268" cy="114" r="5.500" fill="#FFFFFF" />
    </Svg>
  );
}
