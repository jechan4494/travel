import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Path, Rect, Text as SvgText } from 'react-native-svg';
import { P, Segments } from '@/features/world/ui';
import { radius, spacing } from '@/theme/tokens';
import { frameOf, labelsOf, maps, project, world, type StampCard } from './collection';
import { shapes } from './world-shape';

/** The world with the countries I have been to filled in, and a dot for every city. */
export function Atlas({ stamps, theme = '' }: { stamps: StampCard[]; theme?: string }) {
  const cities = stamps.flatMap(s => s.kind === 'city' && s.lat != null && s.lng != null ? [{ ...project(s.lat, s.lng), name: s.name }] : []);
  const [view, setView] = useState<'mine' | 'world'>('mine');
  const c = maps[theme] ?? maps['']!, been = new Set(stamps.map(s => s.code));
  const v = view === 'mine' ? frameOf(cities) : world, unit = v.w / 340;
  return <View style={{ gap: spacing.md }}>
    {cities.length > 0 && <Segments value={view} onChange={setView} options={[{ id: 'mine', label: '내 발자취' }, { id: 'world', label: '세계' }]} />}
    <View testID="atlas" accessible accessibilityRole="image" accessibilityLabel={`탐험 지도. 나라 ${been.size}곳, 도시 ${cities.length}곳`}
      style={{ width: '100%', aspectRatio: v.w / v.h, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: c.sea }}>
      <Svg width="100%" height="100%" viewBox={`${v.x} ${v.y} ${v.w} ${v.h}`}>
        <Rect x={v.x} y={v.y} width={v.w} height={v.h} fill={c.sea} />
        {Object.entries(shapes).map(([code, d]) => <Path key={code} d={d} fill={been.has(code) ? c.been : c.land} stroke={c.line} strokeWidth={unit * 0.7} />)}
        {cities.map(p => <Circle key={p.name + p.x} cx={p.x} cy={p.y} r={unit * (view === 'mine' ? 5 : 3)} fill={c.dot} stroke="#FFFFFF" strokeWidth={unit * 1.3} />)}
        {view === 'mine' && labelsOf(cities, unit).map(p => <SvgText key={p.name + p.y} x={p.x} y={p.y - unit * 9} fontSize={unit * 12} fontWeight="700" fill={c.ink} textAnchor="middle">{p.name}</SvgText>)}
      </Svg>
    </View>
    <P soft>{stamps.length ? '칠해진 나라와 점이 찍힌 도시가 다녀온 곳이에요. 다녀온 기록을 도시 단위로만 보여 줘요.' : '원정을 마치면 다녀온 나라가 칠해져요.'}</P>
  </View>;
}
