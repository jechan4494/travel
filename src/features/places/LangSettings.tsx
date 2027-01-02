import { Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import { useColors } from '@/stores/appearance';
import { languages, langs } from './lang';
import { setBaseLang, useBaseLang } from './store';

/** Settings: the language names, addresses and introductions of places are shown in, on this device. */
export function LangSettings() {
  const c = useColors(), base = useBaseLang();
  return <>
    <Text style={{ color: c.ink, fontSize: 20, fontWeight: '800' }}>장소 정보 언어</Text>
    <Text style={{ color: c.muted }}>장소 이름, 소개, 주소를 이 언어로 보여 줘요. 함께 여행하는 사람은 각자 고른 언어로 봐요.</Text>
    <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {langs.map(l => <Pressable key={l} accessibilityRole="radio" accessibilityLabel={languages[l].label} accessibilityState={{ checked: base === l }} onPress={() => setBaseLang(l)}
        style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 14, justifyContent: 'center', backgroundColor: base === l ? c.tint : c.surface }}>
        <Text style={{ color: c.ink, fontWeight: base === l ? '800' : '600', fontSize: 15 }}>{languages[l].label}</Text></Pressable>)}
    </View>
  </>;
}
