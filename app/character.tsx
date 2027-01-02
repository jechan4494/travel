import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '@/components/Text';
import { Icon } from '@/components/Icon';
import { useUser } from '@/features/auth/user';
import { Builder } from '@/features/character/Builder';
import { useCouple } from '@/features/character/couple';
import { blank, lookOf, savable, type Look } from '@/features/character/look';
import { saveProfile, socialProblem, useCharacterItems, useProfile } from '@/features/social/api';
import { confirmAction, notify } from '@/lib/dialog';
import { color, radius, spacing, type } from '@/theme/tokens';

/** 마이페이지 › 캐릭터 바꾸기. The saved look shows the same on every trip and every friend's map. */
export default function Character() {
  const user = useUser();
  const client = useQueryClient();
  const profile = useProfile();
  const known = useCharacterItems();
  const met = !!useCouple().data?.met;
  const [look, setLook] = useState<Look | null>(null);
  const [busy, setBusy] = useState(false);
  const [cheer, setCheer] = useState(false);
  const current = look ?? lookOf(profile.data?.look) ?? blank;
  async function save() {
    setBusy(true);
    try {
      await saveProfile(client, user, { look: savable(current, known) });
      // Saved on the server: the character celebrates for a moment before the screen closes.
      setCheer(true);
      await new Promise(resolve => setTimeout(resolve, 900));
      setCheer(false);
      notify('캐릭터를 저장했어요', '친구들의 지도에도 새 모습으로 보여요.');
      if (router.canGoBack()) router.back(); else router.replace('/');
    } catch (error) { notify('저장하지 못했어요', socialProblem(error)); }
    finally { setBusy(false); }
  }
  function close() {
    const leave = () => { if (router.canGoBack()) router.back(); else router.replace('/'); };
    if (look && user) confirmAction('저장하지 않고 나갈까요?', '바꾼 모습은 저장되지 않아요.', leave, '나가기'); else leave();
  }
  const off = busy || !look || !user;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.bg }}>
      <View style={{ height: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.sm }}>
        <Pressable accessibilityRole="button" accessibilityLabel="닫기" onPress={close} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="close" color={color.text} /></Pressable>
        <Text accessibilityRole="header" style={{ flex: 1, textAlign: 'center', color: color.text, ...type.title }}>캐릭터 바꾸기</Text>
        <View style={{ width: 48 }} />
      </View>
      <Builder look={current} onChange={setLook} name={profile.data?.nickname ?? '나'} cheer={cheer} known={known} met={met} onMeet={met ? () => router.push('/couple') : undefined} />
      <View style={{ width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.xs, borderTopWidth: 1, borderColor: color.line }}>
        {!user && <Text style={{ color: color.muted, textAlign: 'center', ...type.caption }}>둘러보기만 할 수 있어요. 로그인하면 저장돼요.</Text>}
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: off }} disabled={off} onPress={() => void save()}
          style={{ height: 52, borderRadius: radius.md, backgroundColor: off && !busy ? color.sunken : color.primary, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: off && !busy ? color.muted : color.onPrimary, ...type.heading }}>{busy ? '저장 중…' : '저장'}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}
