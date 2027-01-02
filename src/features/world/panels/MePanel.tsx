import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Switch, View } from 'react-native';
import { Text } from '@/components/Text';
import { anchor } from '@/features/tutorial/anchors';
import { useUser } from '@/features/auth/user';
import { Preview } from '@/features/character/Builder';
import { blank } from '@/features/character/look';
import { ProfilePhoto } from '@/features/social/ProfilePhoto';
import { kindLabels, saveProfile, socialProblem, styles, useProfile, useSocial, type NotificationKind } from '@/features/social/api';
import { notify } from '@/lib/dialog';
import { color, spacing, type } from '@/theme/tokens';
import { useGame } from '../game';
import { TravelerCard } from '@/features/traveler/TravelerCard';
import { Btn, Card, Chip, Failed, Input, Loading, P, Row, Section } from '../ui';

const genders = [{ id: 'male', label: '남성' }, { id: 'female', label: '여성' }, { id: 'none', label: '선택 안 함' }] as const;

/** 마이페이지: my character and profile, friend code, notification settings, account. */
export function MePanel() {
  const user = useUser();
  const game = useGame();
  const client = useQueryClient();
  const profile = useProfile();
  const social = useSocial();
  const p = profile.data;
  const [nickname, setNickname] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!user) return <P soft>로그인하면 내 캐릭터와 친구, 알림을 관리할 수 있어요.</P>;
  if (profile.isError && !p) return <>
    <Failed title="내 정보를 불러오지 못했어요" busy={profile.isFetching} onRetry={() => void profile.refetch()} />
    <Btn tone="plain" icon="settings" label="설정 · 계정" onPress={() => router.push('/settings')} />
  </>;
  if (!p) return <Loading />;
  const save = async (changes: Parameters<typeof saveProfile>[2], done?: string) => {
    setBusy(true);
    try { await saveProfile(client, user, changes); if (done) game.toast(done); }
    catch (error) { notify('저장하지 못했어요', socialProblem(error)); }
    finally { setBusy(false); }
  };
  const muted = new Set(p.settings.muted);
  const toggle = (kind: NotificationKind) => {
    const next = new Set(muted);
    if (next.has(kind)) next.delete(kind); else next.add(kind);
    void social.prefs([...next], p.settings.push).catch(error => notify('저장하지 못했어요', socialProblem(error)));
  };
  return <>
    <View ref={anchor('sheet:character')} collapsable={false}><Card>
      <Preview look={p.look ?? blank} name={p.nickname ?? '나'} size={1.1} />
      <Btn tone="pink" icon="shirt" label="캐릭터 바꾸기" onPress={() => router.push('/character')} />
      <P soft>내 캐릭터는 모든 여행과 친구들의 지도에서 똑같이 보여요.</P>
    </Card></View>

    <TravelerCard />

    <Section title="프로필">
      <ProfilePhoto />
      <Input label="닉네임" value={nickname ?? p.nickname ?? ''} maxLength={20} onChangeText={setNickname} />
      <Btn small tone="plain" label="닉네임 저장" disabled={busy || !(nickname ?? '').trim() || nickname === p.nickname}
        onPress={() => void save({ nickname: nickname!.trim() }, '닉네임을 바꿨어요')} />
      <P soft>성별 (나에게만 보여요)</P>
      <Row>{genders.map(g => <Chip key={g.id} label={g.label} active={p.gender === g.id}
        onPress={() => void save({ gender: g.id })} />)}</Row>
      <P soft>주로 함께하는 여행 (새 여행의 기본값)</P>
      <Row>{styles.map(s => <Chip key={s.id} label={s.label} active={p.travel_style === s.id}
        onPress={() => void save({ travel_style: s.id })} />)}</Row>
    </Section>

    <Section title="친구 코드">
      <Text selectable style={{ color: color.text, fontFamily: 'Jua', fontSize: 22, letterSpacing: 1.5 }}>{p.code ?? '…'}</Text>
      <Btn small tone="plain" icon="friends" label="친구 탭에서 공유 · QR" onPress={() => game.setTab('friends')} />
    </Section>

    <Section title="알림">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Text style={{ flex: 1, color: color.text, ...type.body }}>휴대폰 푸시 알림</Text>
        <Switch value={p.settings.push} accessibilityLabel="휴대폰 푸시 알림"
          onValueChange={on => void social.prefs([...muted], on).catch(error => notify('저장하지 못했어요', socialProblem(error)))} />
      </View>
      <P soft>끈 종류는 알림함에도 쌓이지 않아요.</P>
      {(Object.keys(kindLabels) as NotificationKind[]).map(kind => <Pressable key={kind} accessibilityRole="switch"
        accessibilityState={{ checked: !muted.has(kind) }} onPress={() => toggle(kind)}
        style={{ flexDirection: 'row', alignItems: 'center', minHeight: 40 }}>
        <Text style={{ flex: 1, color: color.text, ...type.body }}>{kindLabels[kind]}</Text>
        <Switch value={!muted.has(kind)} onValueChange={() => toggle(kind)} accessibilityLabel={kindLabels[kind]} />
      </Pressable>)}
      <Btn small tone="plain" icon="bell" label="알림함 열기" onPress={() => router.push('/notifications')} />
    </Section>

    <Row>
      <Btn small tone="plain" icon="map" label="내 여행 목록" onPress={() => router.push('/trips')} />
      <Btn small tone="plain" icon="settings" label="설정 · 계정" onPress={() => router.push('/settings')} />
    </Row>
  </>;
}
