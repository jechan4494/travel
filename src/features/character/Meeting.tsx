import { useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon } from '@/components/Icon';
import { Text } from '@/components/Text';
import { useUser } from '@/features/auth/user';
import { saveProfile, socialProblem, useProfile } from '@/features/social/api';
import { CharacterSprite } from '@/features/world/CharacterSprite';
import type { Action } from '@/features/world/character-anim';
import { Btn, Failed, Loading, P } from '@/features/world/ui';
import { useCalm } from '@/lib/calm';
import { notify } from '@/lib/dialog';
import { color, radius, spacing, type } from '@/theme/tokens';
import { useCouple, useCoupleDay, useCoupleDaySeen, useCoupleSeen, type CoupleDay } from './couple';
import { blank, lookOf } from './look';

const WALK = 2200, LINE = 1700;
type Line = { who: 'boy' | 'girl'; text: string };
const names = { boy: '찬', girl: '찌스' };
type Story = { title: string; under: string; lines: Line[]; /** What each does at the end. */ end: Record<'boy' | 'girl', Action> };
const meeting = (alone: boolean): Story => ({ title: '찬과 찌스를 만났어요!', under: '이 여행을 처음 시작한 두 사람', end: { boy: 'love', girl: 'love' },
  lines: [{ who: 'boy', text: alone ? '벌써 세 번째 여행이네?' : '어? 너희도 둘이서 걷고 있네!' }, { who: 'girl', text: '우리도 이렇게 여행을 시작했어!' }] });
function party({ kind, years }: NonNullable<CoupleDay>): Story {
  if (kind === 'met') return { title: '찬과 찌스가 처음 만난 날', under: years ? `함께한 지 ${years}년이 되었어요` : '오늘은 두 사람의 기념일이에요', end: { boy: 'love', girl: 'love' },
    lines: [{ who: 'boy', text: '오늘이 우리가 처음 만난 날이야.' }, { who: 'girl', text: '앞으로도 같이 걷자!' }] };
  const other = kind === 'boy' ? 'girl' : 'boy';
  return { title: `오늘은 ${names[kind]}의 생일이에요!`, under: '함께 축하해 주세요', end: { boy: 'celebrate', girl: 'celebrate' },
    lines: [{ who: other, text: `${names[kind]}, 생일 축하해!` }, { who: kind, text: '고마워! 올해도 같이 여행하자.' }] };
}
const leave = () => { if (router.canGoBack()) router.back(); else router.replace('/'); };

/** The two walk in from either side, greet, and can be travelled as from then on. */
export default function CoupleScreen() {
  const couple = useCouple();
  const now = couple.data;
  const { day } = useLocalSearchParams<{ day?: string }>();
  const today = useCoupleDay(!!day && !!now?.met), seen = useCoupleSeen(), daySeen = useCoupleDaySeen();
  return <SafeAreaView style={{ flex: 1, backgroundColor: color.bg }}>
    <View style={{ height: 56, paddingHorizontal: spacing.sm, justifyContent: 'center' }}>
      <Pressable accessibilityRole="button" accessibilityLabel="닫기" onPress={leave} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="close" color={color.text} /></Pressable>
    </View>
    <View style={{ flex: 1, width: '100%', maxWidth: 600, alignSelf: 'center', padding: spacing.lg }}>
      {day && now?.met && today.isPending ? <Loading />
        : day && now?.met && today.data ? <Scene story={party(today.data)} fresh={today.data.fresh} onSeen={daySeen} celebrating />
        : now?.met ? <Scene story={meeting(now.via === 'alone')} fresh={!!now.fresh} onSeen={seen} />
        : now ? <P soft>아직 만나지 못했어요. 둘이서 걷다 보면 만날지도 몰라요.</P>
          : couple.isError ? <Failed title="불러오지 못했어요" busy={couple.isFetching} onRetry={() => void couple.refetch()} /> : <Loading />}
    </View>
  </SafeAreaView>;
}

function Bubble({ name, text, side }: { name: string; text: string; side: 'left' | 'right' }) {
  return <View accessibilityLiveRegion="polite" style={{ alignSelf: side === 'left' ? 'flex-start' : 'flex-end', maxWidth: '86%', backgroundColor: color.surface, borderRadius: radius.lg,
    [side === 'left' ? 'borderBottomLeftRadius' : 'borderBottomRightRadius']: 4, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: 2 }}>
    <Text style={{ color: color.primaryInk, ...type.caption, fontWeight: '800' }}>{name}</Text>
    <Text style={{ color: color.text, ...type.body, fontWeight: '700' }}>{text}</Text>
  </View>;
}

function Scene({ story, fresh, onSeen, celebrating = false }: { story: Story; fresh: boolean; onSeen: () => unknown; celebrating?: boolean }) {
  const user = useUser();
  const client = useQueryClient();
  const profile = useProfile();
  const calm = useCalm();
  const window = useWindowDimensions();
  const [busy, setBusy] = useState(false);
  // 0 walking in, 1 one speaks, 2 the other answers, 3 together.
  const [step, setStep] = useState(calm ? 3 : 0);
  const [far] = useState(() => new Animated.Value(calm ? 0 : 1));
  useEffect(() => {
    if (calm) return;
    Animated.timing(far, { toValue: 0, duration: WALK, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
    const timers = [WALK, WALK + LINE, WALK + LINE * 2].map((ms, i) => setTimeout(() => setStep(i + 1), ms));
    return () => { far.stopAnimation(); timers.forEach(clearTimeout); };
  }, [calm, far]);
  const told = useRef(false);
  useEffect(() => { if (fresh && !told.current) { told.current = true; void onSeen(); } }, [fresh, onSeen]);

  async function travelAs(base: 'boy' | 'girl') {
    setBusy(true);
    try {
      await saveProfile(client, user, { look: { ...(lookOf(profile.data?.look) ?? blank), base } });
      notify(base === 'boy' ? '이제 찬으로 여행해요' : '이제 찌스로 여행해요', '친구들의 지도에도 새 모습으로 보여요.');
      router.replace('/');
    } catch (error) { notify('저장하지 못했어요', socialProblem(error)); }
    finally { setBusy(false); }
  }
  const width = Math.min(window.width, 600) - spacing.lg * 2;
  const scale = window.height < 640 ? 0.95 : 1.25, size = 128 * scale;
  const figure = (who: 'boy' | 'girl') => {
    const left = who === 'boy', inward = left ? 'right' : 'left';
    return <Animated.View style={{ position: 'absolute', bottom: 12, left: width / 2 + (left ? -size * 0.86 : -size * 0.14),
      transform: [{ translateX: far.interpolate({ inputRange: [0, 1], outputRange: [0, (left ? -1 : 1) * (width / 2 + size * 0.2)] }) }] }}>
      <CharacterSprite who={who} action={step === 0 ? 'walk' : step === 3 ? story.end[who] : 'idle'} facing={step === 3 ? 'front' : inward} scale={scale} />
    </Animated.View>;
  };
  return <View style={{ flex: 1, gap: spacing.lg }}>
    <View style={{ gap: 4 }}>
      <Text accessibilityRole="header" style={{ color: color.text, fontFamily: 'Jua', fontSize: 26, lineHeight: 34, textAlign: 'center' }}>{step < 3 ? '누가 걸어오고 있어요' : story.title}</Text>
      <Text style={{ color: color.muted, textAlign: 'center', ...type.label }}>{step < 3 ? ' ' : story.under}</Text>
    </View>
    <View style={{ flex: 1, minHeight: size + 24, backgroundColor: '#E6F0FB', borderRadius: radius.xl, overflow: 'hidden' }}>
      <View style={{ position: 'absolute', bottom: -70, alignSelf: 'center', width: 620, height: 150, borderRadius: 310, backgroundColor: '#CFE1F5' }} />
      <View style={{ padding: spacing.md, gap: spacing.sm }}>
        {story.lines.slice(0, step).map(l => <Bubble key={l.who} name={names[l.who]} side={l.who === 'boy' ? 'left' : 'right'} text={l.text} />)}
      </View>
      {figure('boy')}{figure('girl')}
    </View>
    {celebrating ? <Btn icon="heart" label="축하하고 여행 계속하기" onPress={leave} /> : <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Btn grow label="찬으로 여행하기" disabled={busy || step < 3} onPress={() => void travelAs('boy')} />
        <Btn grow label="찌스로 여행하기" disabled={busy || step < 3} onPress={() => void travelAs('girl')} />
      </View>
      <Btn tone="plain" label="지금 캐릭터로 계속하기" disabled={busy} onPress={leave} />
      <Text style={{ color: color.muted, textAlign: 'center', ...type.caption }}>캐릭터 바꾸기에서 언제든 고를 수 있어요.</Text>
    </View>}
  </View>;
}
