import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon } from '@/components/Icon';
import { Text } from '@/components/Text';
import { useUser } from '@/features/auth/user';
import { saveProfile, socialProblem, useProfile } from '@/features/social/api';
import { CharacterSprite } from '@/features/world/CharacterSprite';
import { Btn, Failed, Loading, P } from '@/features/world/ui';
import { useCalm } from '@/lib/calm';
import { notify } from '@/lib/dialog';
import { color, radius, spacing, type } from '@/theme/tokens';
import { useCouple, useCoupleSeen } from './couple';
import { blank, lookOf } from './look';

const WALK = 2200, LINE = 1700;
const leave = () => { if (router.canGoBack()) router.back(); else router.replace('/'); };

/** The two walk in from either side, greet, and can be travelled as from then on. */
export default function CoupleScreen() {
  const couple = useCouple();
  const now = couple.data;
  return <SafeAreaView style={{ flex: 1, backgroundColor: color.bg }}>
    <View style={{ height: 56, paddingHorizontal: spacing.sm, justifyContent: 'center' }}>
      <Pressable accessibilityRole="button" accessibilityLabel="닫기" onPress={leave} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="close" color={color.text} /></Pressable>
    </View>
    <View style={{ flex: 1, width: '100%', maxWidth: 600, alignSelf: 'center', padding: spacing.lg }}>
      {now?.met ? <Meeting alone={now.via === 'alone'} fresh={!!now.fresh} />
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

function Meeting({ alone, fresh }: { alone: boolean; fresh: boolean }) {
  const user = useUser();
  const client = useQueryClient();
  const profile = useProfile();
  const seen = useCoupleSeen();
  const calm = useCalm();
  const window = useWindowDimensions();
  const [busy, setBusy] = useState(false);
  // 0 walking in, 1 찬 speaks, 2 찌스 answers, 3 together.
  const [step, setStep] = useState(calm ? 3 : 0);
  const [far] = useState(() => new Animated.Value(calm ? 0 : 1));
  useEffect(() => {
    if (calm) return;
    Animated.timing(far, { toValue: 0, duration: WALK, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
    const timers = [WALK, WALK + LINE, WALK + LINE * 2].map((ms, i) => setTimeout(() => setStep(i + 1), ms));
    return () => { far.stopAnimation(); timers.forEach(clearTimeout); };
  }, [calm, far]);
  const told = useRef(false);
  useEffect(() => { if (fresh && !told.current) { told.current = true; void seen(); } }, [fresh, seen]);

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
      <CharacterSprite who={who} action={step === 0 ? 'walk' : step === 3 ? 'love' : 'idle'} facing={step === 3 ? 'front' : inward} scale={scale} />
    </Animated.View>;
  };
  return <View style={{ flex: 1, gap: spacing.lg }}>
    <View style={{ gap: 4 }}>
      <Text accessibilityRole="header" style={{ color: color.text, fontFamily: 'Jua', fontSize: 26, lineHeight: 34, textAlign: 'center' }}>{step < 3 ? '누가 걸어오고 있어요' : '찬과 찌스를 만났어요!'}</Text>
      <Text style={{ color: color.muted, textAlign: 'center', ...type.label }}>{step < 3 ? ' ' : '이 여행을 처음 시작한 두 사람'}</Text>
    </View>
    <View style={{ flex: 1, minHeight: size + 24, backgroundColor: '#E6EFEA', borderRadius: radius.xl, overflow: 'hidden' }}>
      <View style={{ position: 'absolute', bottom: -70, alignSelf: 'center', width: 620, height: 150, borderRadius: 310, backgroundColor: '#D5E4DC' }} />
      <View style={{ padding: spacing.md, gap: spacing.sm }}>
        {step >= 1 && <Bubble name="찬" side="left" text={alone ? '벌써 세 번째 여행이네?' : '어? 너희도 둘이서 걷고 있네!'} />}
        {step >= 2 && <Bubble name="찌스" side="right" text="우리도 이렇게 여행을 시작했어!" />}
      </View>
      {figure('boy')}{figure('girl')}
    </View>
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Btn grow label="찬으로 여행하기" disabled={busy || step < 3} onPress={() => void travelAs('boy')} />
        <Btn grow label="찌스로 여행하기" disabled={busy || step < 3} onPress={() => void travelAs('girl')} />
      </View>
      <Btn tone="plain" label="지금 캐릭터로 계속하기" disabled={busy} onPress={leave} />
      <Text style={{ color: color.muted, textAlign: 'center', ...type.caption }}>캐릭터 바꾸기에서 언제든 고를 수 있어요.</Text>
    </View>
  </View>;
}
