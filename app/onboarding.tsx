import { useQueryClient } from '@tanstack/react-query';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { KeyboardRoom } from '@/lib/keyboard';
import { Text, TextInput } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '@/components/Icon';
import { wholeWords } from '@/components/Screen';
import { useUser } from '@/features/auth/user';
import { Builder } from '@/features/character/Builder';
import { blank, lookOf, savable, type Look } from '@/features/character/look';
import { saveProfile, socialProblem, styles, useCharacterItems, useProfile, type Gender, type Style } from '@/features/social/api';
import { AddFriend } from '@/features/social/Friends';
import { CodeCard, codeLink, copy, shareText } from '@/features/social/Share';
import { notify } from '@/lib/dialog';
import { color, radius, spacing, touch, type } from '@/theme/tokens';
import { ProfilePhoto } from '@/features/social/ProfilePhoto';
import { useTraveler } from '@/features/traveler/api';
import { HomePicker } from '@/features/traveler/HomePicker';
import { pendingInvite } from '@/features/trips/invite';
import { Fold } from '@/features/world/ui';
import { read, remember } from '@/services/offline';

const genders: { id: Gender; label: string }[] = [{ id: 'male', label: '남성' }, { id: 'female', label: '여성' }, { id: 'none', label: '선택 안 함' }];
const steps = ['프로필', '여행 스타일', '캐릭터', '출발지', '모험 준비'];

function Choice({ label, hint, on, onPress }: { label: string; hint?: string; on: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={label} onPress={onPress}
    style={{ flexGrow: 1, flexBasis: hint ? '45%' : 0, minHeight: touch + 4, padding: spacing.md, borderRadius: radius.lg,
      borderWidth: on ? 2.5 : 1, borderColor: on ? color.primary : color.line, backgroundColor: on ? color.primarySoft : color.surface,
      justifyContent: 'center', gap: 2 }}>
    <Text style={{ color: color.text, ...type.heading, textAlign: hint ? 'left' : 'center' }}>{label}</Text>
    {!!hint && <Text style={{ color: color.muted, ...type.caption }}>{hint}</Text>}
  </Pressable>;
}

/**
 * New account: who I am, how I travel, my character, where I set out from, and how the adventure works. Everything after the
 * nickname can be skipped, and closing the app half way comes back to the same step.
 */
export default function Onboarding() {
  const user = useUser();
  const client = useQueryClient();
  const insets = useSafeAreaInsets();
  const profile = useProfile();
  const p = profile.data;
  const known = useCharacterItems();
  const [picked, setPicked] = useState<number | null>(null);
  const place = 'onboarding-' + user;
  const step = picked ?? (user && p?.nickname ? Math.min(read<{ step: number }>(place)?.step ?? 0, 4) : 0);
  const setStep = (to: number) => { setPicked(to); if (user) remember(place, { step: to }); };
  const traveler = useTraveler().data;
  const invited = !!pendingInvite();
  const [nickname, setNickname] = useState<string | null>(null);
  const [gender, setGender] = useState<Gender | null>(null);
  const [style, setStyle] = useState<Style | null>(null);
  const [look, setLook] = useState<Look | null>(null);
  const [busy, setBusy] = useState(false);
  const name = nickname ?? p?.nickname ?? '';
  const chosenGender = gender ?? p?.gender ?? 'none';
  const chosenStyle = style ?? p?.travel_style ?? null;
  const chosenLook = look ?? lookOf(p?.look) ?? blank;

  async function save(changes: Parameters<typeof saveProfile>[2], next: number) {
    setBusy(true);
    try {
      await saveProfile(client, user, changes);
      setStep(next);
    } catch (error) { notify('저장하지 못했어요', socialProblem(error)); }
    finally { setBusy(false); }
  }
  async function finish(to: Href = '/') {
    setBusy(true);
    try {
      await saveProfile(client, user, { onboarded: true });
      router.replace('/');
      if (to !== '/') router.push(to);
    } catch (error) { notify('저장하지 못했어요', socialProblem(error)); }
    finally { setBusy(false); }
  }

  const nameOk = name.trim().length >= 1 && name.trim().length <= 20;
  const next = [
    { label: '다음', ok: nameOk, run: () => save({ nickname: name.trim(), gender: chosenGender }, 1) },
    { label: '다음', ok: !!chosenStyle, run: () => save({ travel_style: chosenStyle! }, 2) },
    { label: '이 캐릭터로 할게요', ok: true, run: () => save({ look: savable(chosenLook, known) }, 3) },
    traveler && !traveler.home ? { label: '나중에 설정하기', ok: true, run: async () => setStep(4) } : { label: '다음', ok: true, run: async () => setStep(4) },
    invited ? { label: '초대받은 여행으로 가기', ok: true, run: () => finish() } : { label: '첫 여행 만들기', ok: true, run: () => finish('/trip/edit') },
  ][step]!;

  return (
    <KeyboardRoom style={{ backgroundColor: color.bg }}><View style={{ flex: 1 }}>
      <View style={{ paddingTop: insets.top + spacing.md, paddingHorizontal: spacing.lg, gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          {step > 0 && <Pressable accessibilityRole="button" accessibilityLabel="이전 단계" onPress={() => setStep(step - 1)} hitSlop={8}>
            <Icon name="back" color={color.text} />
          </Pressable>}
          <Text accessibilityRole="header" lineBreakStrategyIOS="hangul-word" style={[{ flex: 1, color: color.text, ...type.display }, wholeWords]}>
            {['반가워요!', '누구와 여행해요?', '내 캐릭터 만들기', '당신의 모험은 어디에서 시작되나요?', '모험 준비가 끝났어요!'][step]}</Text>
          <Text style={{ color: color.muted, ...type.label }}>{step + 1}/5</Text>
          {step > 0 && step < 4 && <Pressable accessibilityRole="button" accessibilityLabel="모두 건너뛰기" disabled={busy} hitSlop={10} onPress={() => void finish()}>
            <Text style={{ color: color.muted, ...type.label, textDecorationLine: 'underline' }}>건너뛰기</Text></Pressable>}
        </View>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {steps.map((s, i) => <View key={s} accessibilityLabel={s} style={{ flex: 1, height: 6, borderRadius: 3,
            backgroundColor: i <= step ? color.primary : color.line }} />)}
        </View>
      </View>
      {step === 2 ? <View style={{ flex: 1, paddingTop: spacing.md, paddingBottom: insets.bottom + 52 + spacing.lg + spacing.md }}>
        <Builder look={chosenLook} onChange={setLook} name={name || '나'} known={known} /></View>
      : <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: 140, maxWidth: 560, width: '100%',
        alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
        {step === 0 && <>
          <Text style={{ color: color.muted, ...type.body }}>지도에서 친구들이 보게 될 이름이에요. 나중에 마이페이지에서 바꿀 수 있어요.</Text>
          <View style={{ gap: 6 }}>
            <Text style={{ color: color.text, ...type.label }}>닉네임</Text>
            <TextInput value={name} onChangeText={setNickname} maxLength={20} placeholder="예: 찬, 여행하는 곰" autoFocus
              placeholderTextColor={color.faint} accessibilityLabel="닉네임"
              style={{ minHeight: touch + 6, borderRadius: radius.md, borderWidth: 1, borderColor: color.lineStrong, paddingHorizontal: 14,
                fontSize: 18, color: color.text, backgroundColor: color.surface }} />
            <Text style={{ color: color.muted, ...type.caption }}>같은 닉네임도 괜찮아요. 친구는 고유한 친구 코드로 나를 찾아요.</Text>
          </View>
          <View style={{ gap: 6 }}>
            <Text style={{ color: color.text, ...type.label }}>성별</Text>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              {genders.map(g => <Choice key={g.id} label={g.label} on={chosenGender === g.id} onPress={() => setGender(g.id)} />)}
            </View>
            <Text style={{ color: color.muted, ...type.caption }}>성별은 나에게만 보여요. 캐릭터 모습과는 상관없어요.</Text>
          </View>
          <ProfilePhoto />
        </>}
        {step === 1 && <>
          <Text style={{ color: color.muted, ...type.body }}>주로 누구와 여행하나요? 새 여행의 기본값이 되고, 여행마다 바꿀 수 있어요.
            연인, 친구, 가족을 모두 친구로 등록해서 함께 다닐 수 있어요.</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {styles.map(s => <Choice key={s.id} label={s.label} hint={s.hint} on={chosenStyle === s.id} onPress={() => setStyle(s.id)} />)}
          </View>
        </>}
        {step === 3 && (traveler?.home ? <>
          <Text style={{ color: color.text, ...type.title }}>{`${traveler.home.country} ${traveler.home.name}에서 출발해요`}</Text>
          <Text style={{ color: color.muted, ...type.body }}>나에게만 보여요. 여기에서 먼 곳으로 떠날수록 거리 보상이 커져요.</Text>
        </> : <>
          <Text style={{ color: color.muted, ...type.body }}>사는 도시에서 얼마나 멀리 떠났는지에 따라 경험치를 더 받아요.</Text>
          <HomePicker />
        </>)}
        {step === 4 && <>
          {([['map', '여행을 만들면 원정이 돼요', '나만의 퀘스트 네 개가 함께 생겨요.'], ['pin', '다녀오고 기록하면 경험치를 받아요', '도착, 장소 기록, 일기가 각각 퀘스트를 완료해요.'],
            ['trophy', '원정을 마치면 여행자 레벨이 올라요', '거리, 처음 간 도시와 나라까지 한 번에 정산해요.']] as const).map(([icon, title, hint]) => <View key={title}
            style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
            <View style={{ width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: color.accentSoft }}>
              <Icon name={icon} size={22} color={color.accentInk} active /></View>
            <View style={{ flex: 1, gap: 2 }}><Text style={{ color: color.text, ...type.heading }}>{title}</Text>
              <Text style={{ color: color.muted, ...type.label }}>{hint}</Text></View>
          </View>)}
          {!invited && <Small icon="friends" label="초대 코드로 참여하기" onPress={() => void finish('/trips')} />}
          <Fold title="친구와 연결하기" hint="내 친구 코드 공유, 친구 코드 입력"><View style={{ gap: spacing.lg }}>
          {p?.code ? <>
            <CodeCard code={p.code} link={codeLink('friend', p.code)} hint="친구가 이 코드를 입력하거나 QR을 찍으면 친구 요청을 보낼 수 있어요." />
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <Small icon="copy" label="코드 복사" onPress={() => void copy(p.code!, '친구 코드를 복사했어요')} />
              <Small icon="share" label="공유하기" onPress={() => void shareText(`TripQuest에서 같이 여행해요! 내 친구 코드: ${p.code}`,
                codeLink('friend', p.code!))} />
            </View>
          </> : <Text style={{ color: color.muted }}>친구 코드를 만드는 중…</Text>}
          <AddFriend />
          </View></Fold>
        </>}
      </ScrollView>}
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: spacing.lg, paddingBottom: insets.bottom + spacing.md,
        backgroundColor: color.bg, borderTopWidth: 1, borderTopColor: color.line, flexDirection: 'row', gap: spacing.sm }}>
        {step === 4 && !invited && <Pressable accessibilityRole="button" onPress={() => void finish()} disabled={busy}
          style={{ height: 52, paddingHorizontal: 18, borderRadius: radius.md, justifyContent: 'center', borderWidth: 1, borderColor: color.lineStrong }}>
          <Text style={{ color: color.text, fontWeight: '800' }}>지도로 가기</Text>
        </Pressable>}
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: !next.ok || busy }} disabled={!next.ok || busy}
          onPress={() => void next.run()} style={{ flex: 1, height: 52, borderRadius: radius.md, backgroundColor: color.primary,
            alignItems: 'center', justifyContent: 'center', opacity: !next.ok || busy ? 0.45 : 1 }}>
          <Text style={{ color: color.onPrimary, ...type.heading }}>{busy ? '저장 중…' : next.label}</Text>
        </Pressable>
      </View>
    </View></KeyboardRoom>
  );
}

function Small({ icon, label, onPress }: { icon: string; label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={{ flexGrow: 1, flexDirection: 'row', gap: 6, height: 44,
    borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: color.surface, borderWidth: 1,
    borderColor: color.lineStrong }}>
    <Icon name={icon} size={18} color={color.text} /><Text style={{ color: color.text, fontWeight: '800' }}>{label}</Text>
  </Pressable>;
}
