// The tutorial's closing popup, led by the characters, and the bar shown while choosing a place on the map.
import { Pressable, View } from 'react-native';
import Animated, { FadeIn, FadeOut, SlideInDown, SlideOutDown } from 'react-native-reanimated';
import { Text } from '@/components/Text';
import { useCalm } from '@/lib/calm';
import { Icon } from '@/components/Icon';
import { color, radius, shadow, spacing, type } from '@/theme/tokens';
import { avatarOf } from './characters';
import { CharacterSprite } from './CharacterSprite';
import type { Action } from './character-anim';
import { useGame } from './game';
import { Btn, type Tone } from './ui';

export type GuideAction = { label: string; icon?: string; tone?: Tone; run: () => void };

/** Characters stand on the card's top edge and say it; buttons sit at the bottom, within reach of a thumb. */
export function GuidePopup({ title, body, actions, onClose, mood = 'idle', bottom }: { title: string; body?: string; actions: GuideAction[];
  onClose: () => void; mood?: Action; bottom: number }) {
  const game = useGame();
  const reduced = useCalm();
  const members = game.ready?.data.members ?? [];
  const cast = [...members].sort((a, b) => Number(b.user_id === game.me) - Number(a.user_id === game.me)).slice(0, 2);
  return <View accessibilityViewIsModal role="dialog" aria-label={title} testID="guide-popup" style={{ position: 'absolute', inset: 0, justifyContent: 'flex-end' }}>
    <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(140)} style={{ position: 'absolute', inset: 0 }}>
      <Pressable accessibilityLabel="바깥을 눌러 닫기" onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(23,32,28,0.34)' }} />
    </Animated.View>
    <Animated.View entering={reduced ? FadeIn : SlideInDown.duration(320)} exiting={reduced ? FadeOut : SlideOutDown.duration(200)}
      style={{ width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: spacing.md, paddingBottom: bottom + spacing.md }}>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 2, marginBottom: -14, zIndex: 1 }} pointerEvents="none">
        {cast.map((m, i) => { const look = avatarOf(m);
          return <CharacterSprite key={m.user_id} who={look.model} look={look.look} action={mood} facing={i ? 'left' : cast.length > 1 ? 'right' : 'front'} scale={0.85} />; })}
      </View>
      <View style={{ backgroundColor: color.bg, borderRadius: radius.xl, padding: spacing.xl, paddingTop: spacing.xl + 6, gap: spacing.md, ...shadow.sheet }}>
        <Pressable accessibilityRole="button" accessibilityLabel="닫기" onPress={onClose} hitSlop={6}
          style={{ position: 'absolute', right: 8, top: 8, width: 44, height: 44, alignItems: 'center', justifyContent: 'center', zIndex: 2 }}>
          <Icon name="close" size={18} color={color.muted} />
        </Pressable>
        <View style={{ gap: 4, paddingHorizontal: 20 }}>
          <Text accessibilityRole="header" style={{ color: color.text, ...type.display, fontSize: 21, lineHeight: 28, textAlign: 'center' }}>{title}</Text>
          {!!body && <Text style={{ color: color.muted, ...type.body, textAlign: 'center' }}>{body}</Text>}
        </View>
        <View style={{ gap: spacing.sm }}>
          {/* Btn sizes itself along a row; one row per action keeps every button full width. */}
          {actions.map((a, i) => <View key={a.label} style={{ flexDirection: 'row' }}>
            <Btn grow label={a.label} icon={a.icon} tone={a.tone ?? (i ? 'plain' : 'pink')} onPress={a.run} /></View>)}
        </View>
      </View>
    </Animated.View>
  </View>;
}

const pickText = {
  stay: { title: '묵을 건물을 눌러 주세요', hint: '호텔 아이콘이나 건물을 누르면 돼요', icon: 'bed' },
  quest: { title: '가고 싶은 장소를 눌러 주세요', hint: '가게 아이콘이나 건물을 누르면 돼요', icon: 'pin' },
} as const;

/** Takes the sheet's place while choosing: the map stays free, the way out is always there. */
export function PickBar({ kind, bottom }: { kind: 'stay' | 'quest'; bottom: number }) {
  const game = useGame();
  const t = pickText[kind];
  return <Animated.View entering={FadeIn.duration(180)} style={{ position: 'absolute', left: 12, right: 12, bottom: bottom + 12, maxWidth: 520, alignSelf: 'center',
    backgroundColor: color.bg, borderRadius: radius.xl, padding: spacing.lg, gap: spacing.md, ...shadow.sheet }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
      <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: kind === 'stay' ? '#D9694A' : color.secondary, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={t.icon} size={21} color="#FFFFFF" active />
      </View>
      <View style={{ flex: 1 }} accessibilityLiveRegion="polite">
        <Text style={{ color: color.text, ...type.heading }}>{t.title}</Text>
        <Text style={{ color: color.muted, ...type.caption }}>{t.hint}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="고르기 그만두기" onPress={game.stopPick} hitSlop={8}
        style={{ width: 40, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="close" size={18} color={color.muted} /></Pressable>
    </View>
    <View style={{ flexDirection: 'row', gap: spacing.sm }}>
      <Btn small grow tone="mint" icon="search" label="장소 검색하기" onPress={() => game.startPick(kind, true)} />
      {kind === 'quest' && <Btn small grow tone="plain" icon="edit" label="장소 없이 만들기" onPress={() => game.open({ type: 'quest-quick' }, 'half')} />}
    </View>
  </Animated.View>;
}
