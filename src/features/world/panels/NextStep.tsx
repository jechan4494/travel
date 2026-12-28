import { View } from 'react-native';
import { Icon } from '@/components/Icon';
import { Text } from '@/components/Text';
import { color, radius } from '@/theme/tokens';
import type { Quest } from '@/types/adventure';
import { located } from '../dex';
import { useGame } from '../game';
import { needOf, type Phase } from '../quests';
import { Btn, Press } from '../ui';

/** The single most useful action for the quest's phase: a compact square, or a full-width button (`wide`). */
export function NextStep({ quest, phase, here, wide }: { quest: Quest; phase: Phase; here?: boolean; wide?: boolean }) {
  const game = useGame();
  const place = game.savedPlace(quest.saved_id);
  const busy = game.ready?.busy || game.stage.busy;
  const go = () => place && located(place) && game.headTo({ quest, name: place.label || place.name || '장소',
    lat: place.lat, lng: place.lng, saved: place.id });
  let label: string; let icon: string; let press: () => void;
  const need = game.ready ? needOf(quest, game.ready.data, game.me) : null;
  // Arrived only by preview or a manual stamp: the real arrival is still to come.
  if (phase === 'arrived' && need === 'arrival') { label = '도착 확인'; icon = 'pin'; press = () => void (place && game.arrive(place.id, false)); }
  else if (phase === 'arrived') { label = need === 'photo' ? '사진 완료' : '완료'; icon = need === 'photo' ? 'camera' : 'check';
    press = () => void game.complete(quest); }
  // Standing at the place (real GPS) always offers arrival, even if the quest was never started.
  else if (here || (phase === 'moving' && game.live)) {
    label = '도착'; icon = 'pin'; press = () => void (place && game.arrive(place.id, false));
  } else if (phase === 'moving' && game.goal?.quest === quest.id) {
    label = '미리보기'; icon = 'play'; press = () => game.preview();
  } else if (place && located(place)) { label = phase === 'moving' ? '경로' : '목적지로'; icon = 'navigate'; press = () => void go(); }
  else { label = '완료'; icon = 'check'; press = () => void game.complete(quest); }
  const warm = phase === 'arrived' || here;
  if (wide) return <View style={{ flexDirection: 'row', flexGrow: 1 }}><Btn grow label={label} icon={icon} tone={warm ? 'butter' : 'pink'} disabled={busy} onPress={press} /></View>;
  return (
    <View style={{ opacity: busy ? 0.45 : 1 }}>
      <Press label={label} disabled={busy} onPress={press} scaleTo={0.93}
        style={{ alignItems: 'center', justifyContent: 'center', gap: 1, minWidth: 68, height: 58, paddingHorizontal: 10,
          borderRadius: radius.md + 2, backgroundColor: warm ? color.secondary : color.primary,
          borderBottomWidth: 3, borderBottomColor: warm ? '#D9773A' : color.primaryInk }}>
        <Icon name={icon} size={20} color={warm ? color.text : color.onPrimary} active filled={icon === 'play'} />
        <Text style={{ color: warm ? color.text : color.onPrimary, fontWeight: '800', fontSize: 13 }}>{label}</Text>
      </Press>
    </View>
  );
}
