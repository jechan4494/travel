import { router } from 'expo-router';
import { View } from 'react-native';
import { Text } from '@/components/Text';
import { color, radius, spacing, type } from '@/theme/tokens';
import { Btn, Meter, P } from '@/features/world/ui';
import { useGame } from '@/features/world/game';
import { useExpedition, useTraveler } from './api';
import { nextAction } from './words';

/** The map tab, opened: who I am as a traveller, and the one next step of my expedition. */
export function HomeCard() {
  const game = useGame();
  const t = useTraveler().data;
  const trip = game.ready?.trip.id;
  const e = useExpedition(trip, game.ready?.data).data;
  if (!t) return null;
  const next = e && nextAction(e);
  const go = (view: string) => router.push({ pathname: '/expedition', params: { trip: trip!, view } });
  return <View style={{ gap: spacing.sm, padding: spacing.lg, borderRadius: radius.lg, backgroundColor: color.accentSoft }}>
    <Text accessibilityRole="header" style={{ color: color.text, ...type.heading }}>{`Lv.${t.level} ${t.rank}`}</Text>
    <View style={{ flexDirection: 'row' }}><Meter value={(t.xp - t.floor) / (t.next - t.floor)} color={color.accent} /></View>
    <P soft>{`다음 레벨까지 ${(t.next - t.xp).toLocaleString('ko-KR')} XP`}</P>
    {e && next && <>
      <P bold>{[e.city + ' 원정', `퀘스트 ${e.quests.filter(q => q.done).length}/${e.quests.length}`, e.earned ? `+${e.earned} XP` : ''].filter(Boolean).join(' · ')}</P>
      <Btn icon={next.view === 'quests' ? 'flag' : next.view === 'start' ? 'play' : 'trophy'} label={next.label} onPress={() => next.view === 'quests' ? game.setTab('quests') : go(next.view)} />
      {e.home === 'none' && e.open && next.view !== 'start' && <Btn small tone="plain" icon="pin" label="출발지 정하고 거리 보상 받기" onPress={() => go('start')} />}
    </>}
  </View>;
}
