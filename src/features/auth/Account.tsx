import { useState } from 'react';
import { Platform, View } from 'react-native';
import { Text } from '@/components/Text';
import { router } from 'expo-router';
import { Action } from '@/components/Controls';
import { useColors } from '@/stores/appearance';
import { cloud } from '@/lib/cloud';
import { remembersLogin } from '@/lib/sessionStorage';
import { useUser } from './DataProvider';
import { stopBackground } from '@/features/world/background';
import { KakaoLink } from './Kakao';
import { authProblem } from './messages';

/** Signed in: how to leave. Signed out: the way to the two doors. */
export function Account() {
  const c = useColors();
  const user = useUser();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function leave(scope: 'local' | 'global') {
    if (!cloud || busy) return;
    setMessage('');
    setBusy(true);
    try {
      await stopBackground();
      // 'global' revokes every refresh token of the account: other phones and browsers are signed out
      // as soon as their current access token expires (within an hour) and cannot renew it.
      const { error } = await cloud.auth.signOut({ scope });
      if (error) throw error;
    } catch (error) { setMessage(authProblem(error)); }
    finally { setBusy(false); }
  }
  if (!cloud) return <Text style={{ color: c.muted }}>Supabase 연결 설정이 필요합니다. 프로젝트 URL과 공개 키를 확인하세요.</Text>;
  if (!user) return <View style={{ gap: 10 }}>
    <Action title="로그인" onPress={() => router.push('/login')} />
    <Action title="회원가입" secondary onPress={() => router.push('/account/signup')} />
  </View>;
  return <View style={{ gap: 14 }}>
    <Text style={{ fontWeight: '800', fontSize: 20, color: c.ink }}>여행 계정</Text>
    <Text style={{ color: c.muted }}>{Platform.OS === 'web'
      ? remembersLogin() ? '이 브라우저에서 로그인 상태가 유지돼요.' : '브라우저를 닫으면 이 컴퓨터에서 로그아웃돼요.'
      : '이 기기에서 로그인 상태가 유지돼요. 로그인 정보는 기기의 보안 저장소(키체인)에 암호화되어 있어요.'}</Text>
    <KakaoLink />
    <Action title="로그아웃" disabled={busy} onPress={() => void leave('local')} />
    <Action title="모든 기기에서 로그아웃" secondary disabled={busy} onPress={() => void leave('global')} />
    {!!message && <Text accessibilityRole="alert" style={{ color: c.ink }}>{message}</Text>}
  </View>;
}
