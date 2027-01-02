// Where my position goes and where my mates are, in one glance on the map. Tapping it puts right what is wrong, or opens
// the page that explains it.
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Icon } from '@/components/Icon';
import { Text } from '@/components/Text';
import { color, radius, shadow } from '@/theme/tokens';
import { member } from '@/types/adventure';
import { useGame } from './game';
import { mateLocation, type MyLocation } from './location-state';
import { Press } from './ui';

export const toneColor: Record<MyLocation['tone'], string> = { on: '#1F9D6B', wait: '#E2A03A', problem: '#D9694A', off: '#A3ADBE' };

/** The time now, re-read so that "3분 전" stays true. */
export function useNow(every = 10_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), every); return () => clearInterval(timer); }, [every]);
  return now;
}

export function useMates() {
  const game = useGame();
  const now = useNow();
  const data = game.ready?.data;
  return (data?.members ?? []).filter(m => m.user_id !== game.me).map(m => {
    const heard = game.partners.includes(m.user_id) ? game.heardAt(m.user_id) : null;
    const spot = game.spots.find(s => s.user_id === m.user_id);
    const actor = game.stage.get(m.user_id);
    return { id: m.user_id, name: member(data!, m.user_id), person: m,
      point: heard ? actor?.target ?? actor?.point ?? null : spot ? [spot.lng, spot.lat] as [number, number] : null,
      ...mateLocation({ heard, spotAt: spot?.at ?? null, together: game.where === 'together', sharing: m.sharing }, now) };
  });
}

export function LocationChip() {
  const game = useGame();
  const mine = game.location;
  const mates = useMates();
  // Alone, or while planning, there is something to say only when the position is on or fails.
  if (mine.id === 'ended' || mine.id === 'planning' || mine.id === 'off' && !mates.length) return null;
  const urgent = mine.tone === 'problem' && mine.fix;
  const seen = mates.slice(0, 2);
  return <View pointerEvents="box-none" style={{ flexDirection: 'row' }}>
    <Press label={mine.id === 'paused' ? '위치 공유 이어서 보내기' : `${mine.label}. 메이트와 위치 보기`} scaleTo={0.97}
      onPress={() => urgent ? game.fixLocation(mine.fix!.do) : game.open({ type: 'location' }, 'half')}
      style={{ flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingLeft: 12, paddingRight: 10, paddingVertical: 6,
        borderRadius: radius.md, backgroundColor: 'rgba(251,252,254,0.97)', ...shadow.float }}>
      <View style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: toneColor[mine.tone] }} />
      <View style={{ flexShrink: 1 }}>
        <Text accessibilityLiveRegion="polite" numberOfLines={1} style={{ color: color.text, fontSize: 13, lineHeight: 18, fontWeight: '800' }}>{mine.label}</Text>
        {urgent ? <Text numberOfLines={1} style={{ color: '#A8432A', fontSize: 12, lineHeight: 16, fontWeight: '700' }}>눌러서 {mine.fix!.label}</Text>
          : seen.length > 0 && game.phase === 'ACTIVE' && <Text numberOfLines={1} style={{ color: color.muted, fontSize: 12, lineHeight: 16, fontWeight: '700' }}>
            {seen.map(m => `${m.name} ${m.label}`).join(' / ')}{mates.length > 2 ? ` 외 ${mates.length - 2}명` : ''}</Text>}
      </View>
      <Icon name="chevron" size={14} color={color.muted} />
    </Press>
  </View>;
}
