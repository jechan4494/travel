import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useColors } from '@/stores/appearance';
import { light } from '@/theme/tokens';

export function Landscape() {
  const day = useColors() === light;
  return (
    <Svg width="100%" height="100%" viewBox="0 0 360 236" preserveAspectRatio="xMidYMid slice">
      <Rect width="360" height="236" fill={day ? '#DDEBE2' : '#143D3D'} />
      <Circle cx="243" cy="78" r="45" fill="#EEC574" />
      <Path d="M0 130L95 66 188 131 278 73 360 134V236H0Z" fill={day ? '#98BBAA' : '#30605A'} />
      <Path d="M0 175L142 55 270 183 360 110V236H0Z" fill="#477D6B" />
      <Path d="M97 93L142 55 182 95 149 80 135 89 126 81Z" fill="#FFF5D9" />
      <Path d="M0 132Q105 204 205 164T360 136V236H0Z" fill="#225747" />
      <Path d="M93 236Q210 184 143 184T211 164Q174 173 206 178T186 236" fill="#E7C682" />
      <Path d="M0 168L120 236H0ZM360 169L240 236H360Z" fill="#0A3832" />
      {[13, 36, 64, 295, 328, 353].map((x, i) => (
        <Path key={x} transform={`translate(${x} ${130 + (i % 3) * 15})`}
          d="M0 0l-13 37h6l-14 30h17v23h8V67h17L7 37h6Z" fill="#0A3832" />
      ))}
      <Path d="M42 53q8-1 12 6 5-7 13-6M70 41q6 0 9 4 4-4 9-4" stroke="#38665A"
        strokeWidth={2} fill="none" />
    </Svg>
  );
}
