import { useState } from 'react';
import { Platform } from 'react-native';
import { Action } from '@/components/Controls';
import { cloud } from '@/lib/cloud';
import { Entrance, EntryField, OtherDoor, Said, useGoIn } from './Entrance';
import { KakaoButton } from './Kakao';
import { authProblem } from './messages';

export function Signup() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [complete, setComplete] = useState(false);
  // Signed in at once when no e-mail confirmation is asked for.
  useGoIn();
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

  return <Entrance title="여행을 시작해요" hint="이메일만 있으면 바로 만들 수 있어요.">
    {!cloud ? <Said>서버 연결 설정이 필요해요. Supabase 주소와 공개 키를 확인해 주세요.</Said> : <>
      <EntryField label="이메일" icon="mail" value={email} editable={!complete} onChangeText={setEmail} placeholder="name@example.com" keyboardType="email-address" autoComplete="email" textContentType="username"
        returnKeyType="next" />
      <EntryField label="비밀번호" icon="lock" secret value={password} editable={!complete} onChangeText={setPassword} autoComplete="new-password" textContentType="newPassword" returnKeyType="go"
        onSubmitEditing={() => void submit()} hint={password && password.length < 8 ? `${8 - password.length}자 더 필요해요` : '8자 이상'} />
      <Said>{message}</Said>
      {!complete && <Action title={busy ? '만드는 중…' : '회원가입'} disabled={disabled} onPress={() => void submit()} />}
      {(complete || !!message) && <Action title="확인 메일 다시 보내기" secondary disabled={busy || !validEmail} onPress={() => void resendConfirmation()} />}
      {!complete && <KakaoButton disabled={busy} onProblem={setMessage} />}
      <OtherDoor say="이미 계정이 있어요?" label="로그인" to="/login" />
    </>}
  </Entrance>;
}
