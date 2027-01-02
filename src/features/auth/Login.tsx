import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { Action } from '@/components/Controls';
import { Icon } from '@/components/Icon';
import { Text } from '@/components/Text';
import { cloud } from '@/lib/cloud';
import { rememberLogin, remembersLogin } from '@/lib/sessionStorage';
import { useColors } from '@/stores/appearance';
import { type } from '@/theme/tokens';
import { Entrance, EntryField, OtherDoor, Said, useGoIn } from './Entrance';
import { takeError } from './arrival';
import { KakaoButton, KakaoLink, kakaoLinked, useKakao } from './Kakao';
import { authProblem } from './messages';
import { useUser } from './user';

/** Signing in remounts the app, so that this sign-in was by e-mail is kept outside the screen. */
let byMail = false;

/** Kakao is the way in. The e-mail form is for accounts made before it, and for when the server has Kakao off. */
export function Login() {
  const c = useColors(), user = useUser(), kakao = useKakao();
  const [email, setEmail] = useState(''), [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(() => { const code = takeError(); return code ? authProblem({ code }) : ''; }), [remember, setRemember] = useState(remembersLogin);
  const [mail, setMail] = useState(false), [asked, setAsked] = useState(!byMail), [unlinked, setUnlinked] = useState(false);
  const goOn = () => { byMail = false; setAsked(true); };
  // Came in by e-mail: ask once to add Kakao. Anything unclear goes straight on.
  useEffect(() => {
    if (!user || asked) return;
    let here = true;
    kakaoLinked().then(linked => { if (!here) return; if (linked === false) setUnlinked(true); else goOn(); });
    return () => { here = false; };
  }, [user, asked]);
  useGoIn(!asked);
  const disabled = busy || !/^\S+@\S+\.\S+$/.test(email.trim()) || !password;
  async function submit() {
    if (!cloud || disabled) return;
    setMessage('');
    setBusy(true);
    byMail = true; setAsked(false);
    try {
      rememberLogin(remember);
      const { error } = await cloud.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
      setPassword('');
    } catch (error) { goOn(); setMessage(authProblem(error)); }
    finally { setBusy(false); }
  }
  if (!cloud) return <Entrance title="여행을 시작해요" hint="지금은 로그인할 수 없어요."><Said>서버 연결 설정이 필요해요. Supabase 주소와 공개 키를 확인해 주세요.</Said></Entrance>;
  if (user) return unlinked && !asked ? <Entrance title="카카오를 연결해 주세요" hint="다음부터는 비밀번호 없이 바로 들어올 수 있어요.">
    <KakaoLink onLinked={goOn} />
    <TextLink label="나중에 할게요" onPress={goOn} />
  </Entrance> : <Entrance title="어서 와요" hint="여행을 불러오고 있어요.">{null}</Entrance>;

  const stay = Platform.OS === 'web' && <Pressable accessibilityRole="checkbox" accessibilityLabel="로그인 상태 유지" aria-checked={remember} onPress={() => setRemember(v => !v)}
    style={{ flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 }}>
    <View style={{ width: 22, height: 22, borderRadius: 7, borderWidth: 1.5, borderColor: remember ? c.action : c.muted, backgroundColor: remember ? c.action : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
      {remember && <Icon name="check" size={14} color={c.onAction} />}</View>
    <Text style={{ color: c.ink, ...type.body }}>로그인 상태 유지</Text>
  </Pressable>;
  const leaves = !remember && <Text style={{ color: c.muted, ...type.caption }}>브라우저를 닫으면 로그아웃돼요.</Text>;

  if (!mail && kakao !== false) return <Entrance title="여행을 시작해요" hint="처음이어도 카카오로 바로 시작할 수 있어요.">
    <Said>{message}</Said>
    <KakaoButton before={() => rememberLogin(remember)} onProblem={setMessage} />
    {stay}{leaves}
    <TextLink label="기존 이메일 계정으로 로그인" onPress={() => { setMessage(''); setMail(true); }} />
  </Entrance>;
  return <Entrance title="다시 만나 반가워요" hint="전에 만든 이메일 계정으로 로그인해요.">
    <EntryField label="이메일" icon="mail" value={email} onChangeText={setEmail} placeholder="name@example.com" keyboardType="email-address" autoComplete="email" textContentType="username" returnKeyType="next" />
    <EntryField label="비밀번호" icon="lock" secret value={password} onChangeText={setPassword} autoComplete="current-password" textContentType="password" returnKeyType="go" onSubmitEditing={() => void submit()} />
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap', columnGap: 8 }}>
      {stay}
      <Pressable accessibilityRole="link" accessibilityLabel="비밀번호 찾기" onPress={() => router.push({ pathname: '/account/forgot', params: email.trim() ? { email: email.trim() } : {} })} style={{ minHeight: 44, justifyContent: 'center' }}>
        <Text style={{ color: c.accent, ...type.body, fontWeight: '700' }}>비밀번호 찾기</Text></Pressable>
    </View>
    {leaves}
    <Said>{message}</Said>
    <Action title={busy ? '로그인하는 중…' : '로그인'} disabled={disabled} onPress={() => void submit()} />
    {kakao !== false && <OtherDoor say="처음이에요?" label="카카오로 시작하기" onPress={() => { setMessage(''); setMail(false); }} />}
  </Entrance>;
}

function TextLink({ label, onPress }: { label: string; onPress: () => void }) {
  const c = useColors();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
    <Text style={{ color: c.muted, ...type.caption, textDecorationLine: 'underline' }}>{label}</Text></Pressable>;
}
