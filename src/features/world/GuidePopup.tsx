// The guide after a trip is made: one character-led popup at a time over the map (where we sleep, the first quest, what
// next after a quest), the bar shown while choosing a place on the map, and the small 묵을곳 reminder.
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { FadeIn, FadeOut, SlideInDown, SlideOutDown, useReducedMotion } from 'react-native-reanimated';
import { Text } from '@/components/Text';
import { Icon } from '@/components/Icon';
import { anchor } from '@/features/tutorial/anchors';
import { color, radius, shadow, spacing, type } from '@/theme/tokens';
import { avatarOf } from './characters';
import { CharacterSprite } from './CharacterSprite';
import type { Action } from './character-anim';
import { useGame } from './game';
import { Btn, Press, type Tone } from './ui';

export type GuideAction = { label: string; icon?: string; tone?: Tone; run: () => void };

/** Characters stand on the card's top edge and say it; buttons sit at the bottom, within reach of a thumb. */
export function GuidePopup({ title, body, actions, onClose, mood = 'idle', bottom }: { title: string; body?: string; actions: GuideAction[];
  onClose: () => void; mood?: Action; bottom: number }) {
  const game = useGame();
  const reduced = useReducedMotion();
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

/** "나중에 정하기" is not forgotten: a small, dismissible prompt on the trip map until every night has a 묵을곳. */
export function StayReminder({ nights, none, bottom, onHide }: { nights: number; none: boolean; bottom: number; onHide?: () => void }) {
  const game = useGame();
  return <Animated.View ref={anchor('stay-pick')} entering={FadeIn.duration(180)} exiting={FadeOut.duration(120)} style={{ position: 'absolute', left: 12, bottom, flexDirection: 'row',
    alignItems: 'center', backgroundColor: color.surface, borderRadius: radius.md, ...shadow.float }}>
    <Press label="묵을곳 정하기" scaleTo={0.96} onPress={() => none ? game.startPick('stay') : game.open({ type: 'stay' }, 'full')}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 46, paddingLeft: 10, paddingRight: onHide ? 4 : 14 }}>
      <View style={{ width: 28, height: 28, borderRadius: 9, backgroundColor: '#D9694A', alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="bed" size={16} color="#FFFFFF" active /></View>
      <Text style={{ color: color.text, fontSize: 13, fontWeight: '800' }}>{none ? '묵을곳을 정해 볼까요?' : nights ? `묵을곳이 없는 밤 ${nights}박` : '우리의 묵을곳 보기'}</Text>
    </Press>
    {onHide && <Pressable accessibilityRole="button" accessibilityLabel="묵을곳 알림 숨기기" onPress={onHide}
      style={{ width: 40, height: 46, alignItems: 'center', justifyContent: 'center' }}><Icon name="close" size={14} color={color.muted} /></Pressable>}
  </Animated.View>;
}

/** I agreed to share, but this phone is not reading its position, so mates see nothing new. */
export function NotSending({ bottom, onPress }: { bottom: number; onPress: () => void }) {
  return <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(120)} style={{ position: 'absolute', left: 12, right: 76, bottom,
    alignItems: 'flex-start' }}>
    <Press label="위치 공유 이어서 보내기" scaleTo={0.96} onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48,
      paddingLeft: 10, paddingRight: 14, paddingVertical: 6, backgroundColor: color.surface, borderRadius: radius.md, ...shadow.float }}>
      <View style={{ width: 28, height: 28, borderRadius: 9, backgroundColor: '#D9694A', alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="locate" size={16} color="#FFFFFF" active /></View>
      <View style={{ flexShrink: 1 }}>
        <Text style={{ color: color.text, fontSize: 13, fontWeight: '800' }}>내 위치를 보내지 않고 있어요</Text>
        <Text style={{ color: color.muted, fontSize: 12, fontWeight: '700' }}>눌러서 GPS 켜기</Text>
      </View>
    </Press>
  </Animated.View>;
}

export type Added = { id: string; name: string };
/** "새로운 퀘스트가 등록됐어요!" with what to do next; the map behind has not moved. */
export function AddedPopup({ added, bottom, onClose }: { added: Added; bottom: number; onClose: () => void }) {
  const game = useGame();
  const { stage } = game;
  useEffect(() => { stage.perform(stage.frame().actors.map(a => a.id), 'love', 1400); }, [added.id, stage]);
  return <GuidePopup mood="celebrate" bottom={bottom} title="새로운 퀘스트가 등록됐어요!" body={added.name} onClose={onClose} actions={[
    { label: '다른 퀘스트 추가하기', icon: 'plus', run: () => { onClose(); game.startPick('quest'); } },
    { label: '이 퀘스트 추적하기', icon: 'star', tone: 'mint', run: () => { onClose(); game.track(added.id, true); } },
    { label: '지도 돌아가기', icon: 'map', run: onClose },
  ]} />;
}
