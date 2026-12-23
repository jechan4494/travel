import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text } from 'react-native';
import { Paper } from '@/components/Paper';
import { Screen } from '@/components/Screen';
import { useUser } from '@/features/auth/user';
import { Builder } from '@/features/character/Builder';
import { clean, type Look } from '@/features/character/look';
import { saveProfile, socialProblem, useProfile } from '@/features/social/api';
import { notify } from '@/lib/dialog';
import { color, radius, type } from '@/theme/tokens';

/** 마이페이지 › 캐릭터 꾸미기. The saved look shows the same on every trip and every friend's map. */
export default function Character() {
  const user = useUser();
  const client = useQueryClient();
  const profile = useProfile();
  const [look, setLook] = useState<Look | null>(null);
  const [busy, setBusy] = useState(false);
  const current = look ?? profile.data?.look ?? { base: 'chibi' as const };
  async function save() {
    setBusy(true);
    try {
      await saveProfile(client, user, { look: clean(current) });
      notify('캐릭터를 저장했어요', '친구들의 지도에도 새 모습으로 보여요.');
      if (router.canGoBack()) router.back(); else router.replace('/');
    } catch (error) { notify('저장하지 못했어요', socialProblem(error)); }
    finally { setBusy(false); }
  }
  return (
    <Screen modal title="캐릭터 꾸미기">
<Paper>
      {!user && <Text style={{ color: color.muted, ...type.body }}>둘러보기만 할 수 있어요. 로그인하면 저장돼요.</Text>}
      <Builder look={current} onChange={setLook} name={profile.data?.nickname ?? '나'} />
      <Pressable accessibilityRole="button" disabled={busy || !look || !user} onPress={() => void save()}
        style={{ height: 52, borderRadius: radius.md, backgroundColor: color.primary, alignItems: 'center', justifyContent: 'center',
          opacity: busy || !look || !user ? 0.45 : 1 }}>
        <Text style={{ color: color.text, ...type.heading }}>{busy ? '저장 중…' : '저장'}</Text>
      </Pressable>
</Paper>
    </Screen>
  );
}
