import { useState } from 'react';
import { Platform, Switch, View } from 'react-native';
import { Text } from '@/components/Text';
import { router } from 'expo-router';
import { Action, Field } from '@/components/Controls';
import { useColors } from '@/stores/appearance';
import { cloud } from '@/lib/cloud';
import { rememberLogin, remembersLogin } from '@/lib/sessionStorage';
import { useUser } from './DataProvider';
import { stopBackground } from '@/features/world/background';
import { authProblem } from './messages';

export function Account() {
  const c = useColors();
  const user = useUser();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [remember, setRemember] = useState(remembersLogin);
  async function submit(mode: 'login' | 'logout' | 'logout-all') {
    if (!cloud || busy) return;
    setMessage('');
    setBusy(true);
    try {
      const credentials = { email: email.trim(), password };
      if (mode !== 'login') await stopBackground();
      else rememberLogin(remember);
      // 'global' revokes every refresh token of the account: other phones and browsers are signed out
      // as soon as their current access token expires (within an hour) and cannot renew it.
      const result = mode === 'logout' ? await cloud.auth.signOut({ scope: 'local' })
        : mode === 'logout-all' ? await cloud.auth.signOut({ scope: 'global' })
        : await cloud.auth.signInWithPassword(credentials);
      if (result.error) throw result.error;
      setPassword('');
    } catch (error) {
      setMessage(authProblem(error));
    } finally {
      setBusy(false);
    }
  }
  const disabled = busy || !/^\S+@\S+\.\S+$/.test(email.trim()) || !password;
  return (
    <View style={{ gap: 14 }}>
      <Text style={{ fontWeight: '800', fontSize: 20, color: c.ink }}>여행 계정</Text>
      <Text style={{ color: c.muted }}>여행과 저장 장소는 로그인한 계정의 서버에 저장됩니다.</Text>
      {!cloud ? <Text style={{ color: c.muted }}>Supabase 연결 설정이 필요합니다. 프로젝트 URL과 공개 키를 확인하세요.</Text>
        : user ? <>
          <Text style={{ color: c.muted }}>{Platform.OS === 'web'
            ? remembersLogin() ? '이 브라우저에서 로그인 상태가 유지돼요.' : '브라우저를 닫으면 이 컴퓨터에서 로그아웃돼요.'
            : '이 기기에서 로그인 상태가 유지돼요. 로그인 정보는 기기의 보안 저장소(키체인)에 암호화되어 있어요.'}</Text>
          <Action title="로그아웃" disabled={busy} onPress={() => submit('logout')} />
          <Action title="모든 기기에서 로그아웃" secondary disabled={busy} onPress={() => submit('logout-all')} />
        </>
        : <>
          <Field label="이메일" value={email} keyboardType="email-address" onChangeText={setEmail} />
          <Field label="비밀번호" secureTextEntry value={password} onChangeText={setPassword} />
          {Platform.OS === 'web' && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Switch value={remember} onValueChange={setRemember} accessibilityLabel="로그인 상태 유지" />
            <Text style={{ color: c.ink, flex: 1 }}>{remember ? '로그인 상태 유지' : '로그인 상태 유지 안 함 (공용 컴퓨터)'}</Text>
          </View>}
          <Action title="로그인" disabled={disabled} onPress={() => submit('login')} />
          <Action title="회원가입" secondary onPress={() => router.push('/account/signup')} />
        </>}
      {!!message && <Text accessibilityRole="alert" style={{ color: c.ink }}>{message}</Text>}
    </View>
  );
}
