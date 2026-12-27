import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import { Icon } from '@/components/Icon';
import { useActive } from '@/features/trips/useAdventure';
import { useColors } from '@/stores/appearance';
import { begin } from './engine';
import { guides } from './guides';
import { openGuide, useTutorialBook } from './store';

/** Closes settings; `at` makes it a new request to open the map tab. */
const toMap = () => router.replace({ pathname: '/', params: { tab: 'map', at: String(Date.now()) } });

/** Settings: see how the app works again, from the start or where it was closed. Each guide can be opened by itself. */
export function TutorialAgain() {
  const c = useColors();
  const { trip, id } = useActive();
  const book = useTutorialBook(id);
  if (!id) return null;
  const show = (guide: (typeof guides)[number], resume: boolean) => {
    if (!trip) return;
    const run = book.runs[guide.id];
    openGuide(id, guide.id, resume && run ? { ...run, trip: trip.id, status: 'running' } : begin(guide, trip.id, true));
    toMap();
  };
  const row = (key: string, label: string, hint: string, onPress: () => void) => <Pressable key={key} accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={{ disabled: !trip }} disabled={!trip} onPress={onPress} style={{ padding: 18, borderRadius: 16, flexDirection: 'row',
      alignItems: 'center', gap: 10, backgroundColor: c.surface, opacity: trip ? 1 : 0.5 }}>
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={{ color: c.ink, fontWeight: '600', fontSize: 17 }}>{label}</Text>
      <Text style={{ color: c.muted, fontSize: 13 }}>{hint}</Text>
    </View>
    <Icon name="chevron" color={c.muted} />
  </Pressable>;
  return <>
    <Text style={{ color: c.ink, fontSize: 20, fontWeight: '800' }}>도움말</Text>
    {guides.map(g => {
      const paused = book.runs[g.id]?.status === 'paused' && book.runs[g.id]!.reached !== g.steps[0]!.id;
      return [
        paused && row(g.id + '-on', `${g.title} 이어서 보기`, '지난번에 멈춘 곳부터 계속해요', () => show(g, true)),
        row(g.id, g.id === 'basics' ? '앱 사용법 다시 보기' : g.title, g.about, () => show(g, false)),
      ];
    })}
    {!trip && <Text style={{ color: c.muted }}>여행을 만들면 지도에서 함께 해 볼 수 있어요.</Text>}
  </>;
}
