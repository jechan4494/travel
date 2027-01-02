import { useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { Action } from '@/components/Controls';
import { Icon } from '@/components/Icon';
import { Text } from '@/components/Text';
import { cloud } from '@/lib/cloud';
import { rememberLogin, remembersLogin } from '@/lib/sessionStorage';
import { useColors } from '@/stores/appearance';
import { type } from '@/theme/tokens';
import { Entrance, EntryField, OtherDoor, Said, useGoIn } from './Entrance';
import { authProblem } from './messages';

export function Login() {
  const c = useColors();
  const [email, setEmail] = useState(''), [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [remember, setRemember] = useState(remembersLogin);
  useGoIn();
  const disabled = busy || !/^\S+@\S+\.\S+$/.test(email.trim()) || !password;
  async function submit() {
    if (!cloud || disabled) return;
    setMessage('');
    setBusy(true);
    try {
      rememberLogin(remember);
      const { error } = await cloud.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
      setPassword('');
    } catch (error) { setMessage(authProblem(error)); }
    finally { setBusy(false); }
  }
  return <Entrance title="다시 만나 반가워요" hint="로그인하고 여행을 이어가요.">
    {!cloud ? <Said>서버 연결 설정이 필요해요. Supabase 주소와 공개 키를 확인해 주세요.</Said> : <>
      <EntryField label="이메일" icon="mail" value={email} onChangeText={setEmail} placeholder="name@example.com" keyboardType="email-address" autoComplete="email" textContentType="username" returnKeyType="next" />
      <EntryField label="비밀번호" icon="lock" secret value={password} onChangeText={setPassword} autoComplete="current-password" textContentType="password" returnKeyType="go" onSubmitEditing={() => void submit()} />
      {Platform.OS === 'web' && <Pressable accessibilityRole="checkbox" accessibilityLabel="로그인 상태 유지" aria-checked={remember} onPress={() => setRemember(v => !v)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 }}>
        <View style={{ width: 22, height: 22, borderRadius: 7, borderWidth: 1.5, borderColor: remember ? c.action : c.muted, backgroundColor: remember ? c.action : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
          {remember && <Icon name="check" size={14} color={c.onAction} />}</View>
        <Text style={{ flex: 1, color: c.ink, ...type.body }}>로그인 상태 유지{remember ? '' : <Text style={{ color: c.muted }}> · 공용 컴퓨터는 꺼 두세요</Text>}</Text>
      </Pressable>}
      <Said>{message}</Said>
      <Action title={busy ? '로그인하는 중…' : '로그인'} disabled={disabled} onPress={() => void submit()} />
      <OtherDoor say="처음이에요?" label="회원가입" to="/account/signup" />
    </>}
  </Entrance>;
}
