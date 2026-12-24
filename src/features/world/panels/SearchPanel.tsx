import { Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import { Icon } from '@/components/Icon';
import { color, radius, spacing, type } from '@/theme/tokens';
import { useGame } from '../game';
import { metres } from '../motion';
import { categories } from '../places';
import { distanceLabel } from '../quests';
import { Btn, P } from '../ui';

/** Search results from OpenStreetMap (Photon). Each one opens the place sheet. */
export function SearchPanel() {
  const game = useGame();
  const rows = game.results;
  const from = game.stage.get(game.me)?.point ?? game.center;
  if (!rows.length) return <P soft>결과가 없어요. 다른 이름이나 현지어(예: 道頓堀)로 찾아보세요.</P>;
  return <>
    {rows.map(r => {
      const cat = categories[r.category];
      const saved = r.osm_ref ? game.ready?.data.places.find(p => p.osm_ref === r.osm_ref) : undefined;
      return (
        <Pressable key={(r.osm_ref ?? '') + r.name + r.lat} accessibilityRole="button" accessibilityLabel={r.name}
          onPress={() => {
            game.focus([r.lng, r.lat], 17);
            game.open(saved ? { type: 'place', saved: saved.id } : { type: 'place', picked: r }, 'half');
          }}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md,
            backgroundColor: pressed ? color.primarySoft : color.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: color.line })}>
          <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: cat.color, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={cat.icon} size={20} color="#FFFFFF" active />
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text numberOfLines={1} style={{ color: color.text, ...type.body, fontWeight: '800' }}>{r.name}</Text>
            <Text numberOfLines={1} style={{ color: color.muted, ...type.caption }}>
              {[cat.label, r.address, from ? distanceLabel(metres(from, [r.lng, r.lat])) : ''].filter(Boolean).join(' · ')}</Text>
          </View>
          {saved ? <Icon name="check" size={18} color={color.secondaryInk} /> : <Icon name="chevron" size={18} color={color.muted} />}
        </Pressable>
      );
    })}
    <Btn small tone="plain" label="검색 결과 지우기" icon="close" onPress={() => { game.showResults([]); game.setTab('map'); }} />
    <P soft>장소 정보: © OpenStreetMap 기여자 (Photon · Nominatim). 한글 검색어는 MyMemory로 현지어·영어로도 번역해 함께 찾아요.</P>
  </>;
}
