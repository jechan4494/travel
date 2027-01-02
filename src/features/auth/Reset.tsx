import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Action } from '@/components/Controls';
import { Text } from '@/components/Text';
import { cloud, sendReset } from '@/lib/cloud';
import { useColors } from '@/stores/appearance';
import { type } from '@/theme/tokens';
import { arrival } from './arrival';
import { Entrance, EntryField, OtherDoor, Said } from './Entrance';
import { authProblem } from './messages';
import { useUser } from './user';

const WAIT = 60;

function AskMail({ start = '' }: { start?: string }) {
  const [email, setEmail] = useState(start), [busy, setBusy] = useState(false), [message, setMessage] = useState('');
  // The server sends one mail a minute to an address.
  const [wait, setWait] = useState(0);
  useEffect(() => {
    if (!wait) return;
    const timer = setTimeout(() => setWait(w => w - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);
  const disabled = busy || wait > 0 || !/^\S+@\S+\.\S+$/.test(email.trim());
  async function send() {
    if (disabled) return;
    setBusy(true); setMessage('');
    try {
      const { error } = await sendReset(email.trim());
      if (error) throw error;
      setWait(WAIT);
      // Never says whether the address has an account.
      setMessage('가입된 이메일이라면 비밀번호를 새로 정하는 링크를 보냈어요. 받은 편지함과 스팸함을 확인해 주세요.');
    } catch (error) { setMessage(authProblem(error)); }
    finally { setBusy(false); }
  }
  return <>
    <EntryField label="이메일" icon="mail" value={email} onChangeText={setEmail} placeholder="name@example.com" keyboardType="email-address" autoComplete="email" textContentType="username" returnKeyType="send" onSubmitEditing={() => void send()} />
    <Said>{message}</Said>
    <Action title={busy ? '보내는 중…' : wait ? `${wait}초 뒤 다시 보내기` : '메일 받기'} disabled={disabled} onPress={() => void send()} />
    <OtherDoor say="기억났어요?" label="로그인" onPress={() => router.replace('/login')} />
  </>;
}

export function Forgot() {
  const { email } = useLocalSearchParams<{ email?: string }>();
  return <Entrance title="비밀번호를 잊었나요?" hint="가입한 이메일로 새로 정하는 링크를 보내 드려요.">
    {cloud ? <AskMail start={typeof email === 'string' ? email : ''} /> : <Said>서버 연결 설정이 필요해요. Supabase 주소와 공개 키를 확인해 주세요.</Said>}
  </Entrance>;
}

/** Where the mail's link lands: it has signed the person in, and here they choose the new password. */
export function NewPassword() {
  const c = useColors(), user = useUser();
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [done, setDone] = useState(false);
  useEffect(() => { arrival.recovery = false; arrival.error = null; }, []);
  useEffect(() => { if (user) void cloud?.auth.getSession().then(({ data }) => setEmail(data.session?.user.email ?? '')); }, [user]);
  const disabled = busy || password.length < 8;
  async function save() {
    if (!cloud || disabled) return;
    setBusy(true); setMessage('');
    try {
      const { error } = await cloud.auth.updateUser({ password });
      if (error) throw error;
      setPassword(''); setDone(true);
      // Whoever knew the old password is signed out of the other devices. The password is changed even if this fails.
      const others = await cloud.auth.signOut({ scope: 'others' }).catch(error => ({ error }));
      setMessage(others.error ? '비밀번호를 바꿨어요. 다른 기기는 로그아웃하지 못했으니 설정에서 모든 기기 로그아웃을 눌러 주세요.' : '비밀번호를 바꿨어요. 다른 기기에서는 로그아웃돼요.');
    } catch (error) { setMessage(authProblem(error)); }
    finally { setBusy(false); }
  }
  if (!user) return <Entrance title="링크를 쓸 수 없어요" hint="만료됐거나 이미 사용한 링크예요. 메일을 다시 받아 주세요.">{cloud ? <AskMail /> : null}</Entrance>;
  return <Entrance title={done ? '다 됐어요' : '새 비밀번호를 정해요'} hint={done ? '이제 새 비밀번호로 로그인하면 돼요.' : '8자 이상으로 정해 주세요.'}>
    {!done && <>
      {!!email && <Text selectable style={{ color: c.muted, ...type.body }}>{email}</Text>}
      <EntryField label="새 비밀번호" icon="lock" secret value={password} onChangeText={setPassword} autoComplete="new-password" textContentType="newPassword" returnKeyType="go" onSubmitEditing={() => void save()}
        hint={password && password.length < 8 ? `${8 - password.length}자 더 필요해요` : undefined} /></>}
    <Said>{message}</Said>
    {done ? <Action title="여행으로 가기" onPress={() => router.replace('/')} /> : <Action title={busy ? '바꾸는 중…' : '비밀번호 바꾸기'} disabled={disabled} onPress={() => void save()} />}
  </Entrance>;
}
