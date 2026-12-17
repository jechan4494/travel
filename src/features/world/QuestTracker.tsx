import { Pressable, Text, View } from 'react-native';
import { currentQuest, located } from './dex';
import { useGame } from './game';
import { metres } from './motion';
import { categories } from './places';
import { font, g } from './ui';

export function QuestTracker({ nearby }: { nearby: string | null }) {
  const game = useGame();
  const ready = game.ready;
  if (!ready) {
    return <Pressable accessibilityRole="button" onPress={() => game.open({ type: 'home' })} style={bar}>
      <Text style={{ fontSize: 22 }}>🗺️</Text>
      <Text style={{ fontFamily: font, color: g.ink, fontSize: 15, flex: 1 }}>
        {game.me ? '여행을 골라 모험을 시작해요' : '로그인하고 둘만의 모험을 시작해요'}</Text>
      <Text style={{ fontFamily: font, color: '#B07A00' }}>열기 ▲</Text>
    </Pressable>;
  }
  const { data } = ready;
  const me = game.stage.get(game.me)?.point ?? null;
  const quest = currentQuest(data.quests, data.places, me);
  const place = game.savedPlace(quest?.saved_id);
  const away = place && located(place) && me ? metres(me, [place.lng, place.lat]) : null;
  const total = data.quests.length;
  const done = data.quests.filter(q => q.status === 'COMPLETED').length;
  if (!quest) {
    return <View style={bar}>
      <Text style={{ fontSize: 22 }}>✨</Text>
      <Text style={{ fontFamily: font, color: g.ink, fontSize: 15, flex: 1 }}>
        {total ? `퀘스트 ${done}/${total} 완료! 새 모험을 찾아볼까요?` : '지도에서 장소를 눌러 첫 퀘스트를 만들어요'}</Text>
      <Small label="🔍 찾기" onPress={() => game.open({ type: 'home' })} />
    </View>;
  }
  const here = nearby === quest.saved_id;
  return (
    <View style={[bar, here && { borderColor: '#7ACFAB', backgroundColor: '#EAF8F0' }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={'퀘스트 ' + quest.name} style={{ flex: 1, gap: 1 }}
        onPress={() => place ? game.open({ type: 'place', saved: place.id }) : game.open({ type: 'quests' })}>
        <Text numberOfLines={1} style={{ fontFamily: font, color: '#B07A00', fontSize: 12 }}>
          {quest.status === 'IN_PROGRESS' ? '⭐ 진행 중' : '📜 다음 퀘스트'} · {done}/{total}
          {here ? '  · 🎯 도착!' : away != null ? `  · ${away < 1000 ? Math.round(away) + 'm' : (away / 1000).toFixed(1) + 'km'}` : ''}
        </Text>
        <Text numberOfLines={1} style={{ fontFamily: font, color: g.ink, fontSize: 16 }}>
          {place ? categories[place.category].emoji + ' ' : ''}{quest.name}</Text>
      </Pressable>
      {place && located(place) && !here && <Small label="🧭 이동" onPress={() => quest.status === 'IN_PROGRESS'
        ? game.travelTo({ name: place.label || place.name || '장소', lat: place.lat, lng: place.lng, saved: place.id })
        : game.begin(quest)} />}
      <Small label="✅ 완료" tone onPress={() => game.complete(quest)} />
    </View>
  );
}

const bar = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, backgroundColor: '#FFFDF6', borderRadius: 16,
  borderWidth: 2, borderColor: '#4E3D55', paddingHorizontal: 10, paddingVertical: 7 };

function Small({ label, onPress, tone }: { label: string; onPress: () => void; tone?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
    style={({ pressed }) => ({ backgroundColor: tone ? '#7ACFAB' : g.butter, borderRadius: 12, paddingHorizontal: 10,
      paddingVertical: 7, borderBottomWidth: pressed ? 1 : 3, borderColor: tone ? '#4FA883' : '#E3AE33' })}>
    <Text style={{ fontFamily: font, color: tone ? '#FFF' : g.ink, fontSize: 13 }}>{label}</Text>
  </Pressable>;
}
