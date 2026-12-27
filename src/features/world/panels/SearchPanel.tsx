import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import { Icon } from '@/components/Icon';
import { color, radius, spacing, type } from '@/theme/tokens';
import { useGame } from '../game';
import { metres } from '../motion';
import { categories, savedMatch } from '../places';
import { distanceLabel } from '../quests';
import { Btn, Input, P } from '../ui';
import { useDraft } from '../drafts';

/** Search results from OpenStreetMap (Photon). Each one opens the place sheet. */
export function SearchPanel() {
  const game = useGame();
  const rows = game.results;
  const from = game.stage.get(game.me)?.point ?? game.center;
  const stay = game.picking === 'stay';
  const [text, setText] = useDraft('search:' + (stay ? 'stay' : 'place'), '');
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'failed'>('idle');
  const run = async () => {
    if (text.trim().length < 2 || state === 'busy') return;
    setState('busy');
    try { await game.search(text); setState('done'); } catch { setState('failed'); }
  };
  return <>
    {(game.picking || !rows.length) && <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm }}>
      <View style={{ flex: 1 }}><Input label={stay ? '호텔·묵을곳 이름' : '장소 이름'} value={text} onChangeText={setText} autoFocus={!rows.length} maxLength={100}
        placeholder={stay ? '예: 호텔 포르자 오사카 난바' : '예: 도톤보리, 라멘'} returnKeyType="search" onSubmitEditing={() => void run()} /></View>
      <View style={{ paddingBottom: 1 }}><Btn icon="search" label="찾기" disabled={state === 'busy' || text.trim().length < 2} onPress={() => void run()} /></View>
    </View>}
    {state === 'busy' && <ActivityIndicator color={color.primary} />}
    {state === 'failed' && <P soft>검색하지 못했어요. 연결을 확인하고 다시 시도해 주세요.</P>}
    {state !== 'busy' && !rows.length && state !== 'failed' && <P soft>{state === 'done' ? '결과가 없어요. 다른 이름이나 현지어(예: 道頓堀)로 찾아보세요.'
      : stay ? '찾은 곳을 고르면 지도에 표시되고, 이름과 주소를 확인한 뒤 정할 수 있어요.' : '한글로 찾아도 현지 이름까지 함께 찾아요.'}</P>}
    {rows.map(r => {
      const cat = categories[r.category];
      const saved = savedMatch(game.ready?.data.places ?? [], r);
      return (
        <Pressable key={(r.osm_ref ?? '') + r.name + r.lat} accessibilityRole="button" accessibilityLabel={r.name}
          onPress={() => {
            game.focus([r.lng, r.lat], 17, true);
            const type = stay ? 'stay' as const : 'place' as const;
            game.open(saved ? { type, saved: saved.id } : { type, picked: r }, 'half');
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
    {rows.length > 0 && !game.picking && <Btn small tone="plain" label="검색 결과 지우기" icon="close" onPress={() => { game.showResults([]); game.setTab('map'); }} />}
    <P soft>장소 정보: © OpenStreetMap 기여자 (Photon · Nominatim). 한글 검색어는 MyMemory로 현지어·영어로도 번역해 함께 찾아요.</P>
  </>;
}
