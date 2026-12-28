import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { Platform, View } from 'react-native';
import { Text } from '@/components/Text';
import { Action, Field } from '@/components/Controls';
import { Screen } from '@/components/Screen';
import { useColors } from '@/stores/appearance';
import { cloud } from '@/lib/cloud';
import { authProblem } from './messages';
import { needsOnboarding, useProfile } from '@/features/social/api';
import { useUser } from './user';

export function Signup() {
  const c = useColors();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [complete, setComplete] = useState(false);
  // Signed in at once (no e-mail confirmation): the new session remounts the app, which drops this screen's state.
  // A signed-in person has nothing to do here, so go on: straight to where they belong, in one move. Going to the map
  // first and being sent to onboarding from there changed screens twice while the navigator was still remounting.
  const signedIn = !!useUser();
  const profile = useProfile();
  const next = profile.isPending ? null : needsOnboarding(profile) ? '/onboarding' as const : '/' as const;
  useEffect(() => {
    if (!signedIn) return;
    // A sleeping server is not waited for: the onboarding gate takes over from the map.
    const timer = setTimeout(() => router.replace(next ?? '/'), next ? 50 : 4000);
    return () => clearTimeout(timer);
  }, [signedIn, next]);
  const validEmail = /^\S+@\S+\.\S+$/.test(email.trim());
  const disabled = busy || !validEmail || password.length < 8;

  async function submit() {
    if (!cloud || disabled) return;
    setBusy(true);
    setMessage('');
    try {
      const { data, error } = await cloud.auth.signUp({
        email: email.trim(), password,
        options: { emailRedirectTo: Platform.OS === 'web' ? window.location.origin : undefined },
      });
      if (error) throw error;
      setComplete(true);
      setPassword('');
      setMessage(data.session
        ? '회원가입과 로그인이 완료되었습니다.'
        : '가입 요청이 완료되었습니다. 확인 이메일을 확인한 뒤 로그인하세요.');
    } catch (error) {
      setMessage('가입 실패: ' + authProblem(error));
    } finally {
      setBusy(false);
    }
  }

  async function resendConfirmation() {
    if (!cloud || !validEmail || busy) return;
    setBusy(true);
    setMessage('');
    try {
      const { error } = await cloud.auth.resend({
        type: 'signup', email: email.trim(),
        options: { emailRedirectTo: Platform.OS === 'web' ? window.location.origin : undefined },
      });
      if (error) throw error;
      setComplete(true);
      setMessage('확인 메일을 다시 보냈습니다. 받은 편지함과 스팸함을 확인하세요.');
    } catch (error) {
      setMessage('메일 재전송 실패: ' + authProblem(error));
    } finally {
      setBusy(false);
    }
  }

  return <Screen title="회원가입" modal>
    <View style={{ gap: 14 }}>
      <Text style={{ color: c.muted }}>여행 계정을 만듭니다. 비밀번호는 8자 이상이어야 합니다.</Text>
      {!cloud ? <Text style={{ color: c.ink }}>Supabase 연결 설정을 확인하세요.</Text> : <>
        <Field label="이메일" value={email} keyboardType="email-address" editable={!complete}
          onChangeText={setEmail} />
        <Field label="비밀번호" secureTextEntry value={password} editable={!complete}
          onChangeText={setPassword} />
        <Action title={busy ? '가입 요청 중…' : '회원가입'} disabled={disabled || complete}
          onPress={() => void submit()} />
        <Action title="확인 메일 다시 보내기" secondary disabled={busy || !validEmail}
          onPress={() => void resendConfirmation()} />
      </>}
      {!!message && <Text accessibilityRole="alert" style={{ color: c.ink }}>{message}</Text>}
      <Action title={complete ? '로그인 화면으로 돌아가기' : '취소'} secondary
        onPress={() => router.canGoBack() ? router.back() : router.replace('/settings')} />
    </View>
  </Screen>;
}
