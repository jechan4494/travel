import { View } from 'react-native';
import { Text } from '@/components/Text';
import { Icon } from '@/components/Icon';
import { useColors } from '@/stores/appearance';
import type { Draft } from '@/features/trips/model';
import { useForecast } from './api';
import { slotIcons } from './words';

/** While making a trip: how far it is, the quests that come with it and what it could earn. */
export function ForecastCard({ draft }: { draft: Draft }) {
  const c = useColors();
  const ready = !!draft.city.trim() && !!draft.country.trim() && !!draft.start_date && !!draft.end_date;
  const f = useForecast(draft, ready).data;
  if (!ready || !f) return null;
  const line = { color: c.muted, fontSize: 13, lineHeight: 19 } as const;
  return <View style={{ gap: 8, padding: 16, borderRadius: 18, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line }}>
    {!!f.theme && <Text style={{ color: c.accent, fontWeight: '800', fontSize: 14 }}>{f.theme}</Text>}
    <Text style={{ color: c.ink, fontWeight: '800', fontSize: 16 }}>이번 원정에서 최대 +{f.max_xp} XP</Text>
    <Text style={line}>{!f.home ? '마이 탭에서 사는 도시를 정하면 거리 보상도 계산해요.' : !f.known ? '이 도시의 위치를 몰라서 거리는 다녀온 뒤에 계산해요.'
      : `집에서 직선으로 ${f.km!.toLocaleString('ko-KR')}km · 거리 보상 +${f.distance_xp} XP`}</Text>
    {(f.first_country || f.first_city) && <Text style={{ color: c.accent, fontWeight: '700', fontSize: 13 }}>{f.first_country ? '처음 가는 나라예요!' : '처음 가는 도시예요!'} +{f.first_xp} XP</Text>}
    {f.quests.map(q => <View key={q.slot} style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
      <Icon name={slotIcons[q.slot]} size={16} color={c.ink} />
      <Text style={{ flex: 1, color: c.ink, fontSize: 14 }}>{q.name}</Text><Text style={line}>+{q.xp}</Text></View>)}
    <Text style={line}>네 개를 모두 마치면 +{f.all_bonus} XP</Text>
    <Text style={line}>실제 보상은 다녀와서 남긴 기록에 따라 달라져요.</Text>
  </View>;
}
