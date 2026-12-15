import { useState } from 'react';
import { Text, View } from 'react-native';
import { Action, Field } from '@/components/Controls';
import { useColors } from '@/stores/appearance';
import { cloud } from '@/lib/cloud';
import { useUser } from './DataProvider';

export function Account() {
  const c = useColors();
  const user = useUser();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function submit(mode: 'login' | 'signup' | 'logout') {
    if (!cloud || busy) return;
    setMessage('');
    setBusy(true);
    try {
      const credentials = { email: email.trim(), password };
      const result = mode === 'logout' ? await cloud.auth.signOut({ scope: 'local' })
        : mode === 'login' ? await cloud.auth.signInWithPassword(credentials)
        : await cloud.auth.signUp(credentials);
      if (result.error) throw result.error;
      if (mode === 'signup') setMessage('가입 확인 메일을 확인한 뒤 로그인하세요.');
      setPassword('');
    } catch {
      setMessage('계정 요청을 처리하지 못했어요. 입력 내용과 연결을 확인하세요.');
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
        : user ? <Action title="로그아웃" disabled={busy} onPress={() => submit('logout')} />
        : <>
          <Field label="이메일" value={email} keyboardType="email-address" onChangeText={setEmail} />
          <Field label="비밀번호" secureTextEntry value={password} onChangeText={setPassword} />
          <Action title="로그인" disabled={disabled} onPress={() => submit('login')} />
          <Action title="회원가입" secondary disabled={disabled || password.length < 8}
            onPress={() => submit('signup')} />
          <Text style={{ color: c.muted }}>가입 시 비밀번호는 8자 이상 입력하세요.</Text>
        </>}
      {!!message && <Text accessibilityRole="alert" style={{ color: c.ink }}>{message}</Text>}
    </View>
  );
}
