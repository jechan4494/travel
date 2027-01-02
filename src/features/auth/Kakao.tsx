import * as Linking from 'expo-linking';
import { useEffect, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Text } from '@/components/Text';
import { cloud, kakaoOn } from '@/lib/cloud';
import { useColors } from '@/stores/appearance';
import { radius, type } from '@/theme/tokens';
import { takeError } from './arrival';
import { Said } from './Entrance';
import { authProblem } from './messages';

let known = false;
function useKakao() {
  const [on, setOn] = useState(known);
  useEffect(() => {
    if (known) return;
    let here = true;
    kakaoOn().then(v => { known = v; if (here) setOn(v); }).catch(() => {});
    return () => { here = false; };
  }, []);
  return on;
}

/**
 * To Kakao and back. In the browser the page leaves and comes back signed in; on a phone a browser sheet opens over
 * the app. 'link' adds Kakao to the account that is signed in, so an existing traveller keeps their trips.
 */
async function toKakao(how: 'login' | 'link') {
  if (!cloud) return;
  const web = Platform.OS === 'web', path = how === 'login' ? 'login' : 'settings';
  const back = web ? `${window.location.origin}/${path}` : Linking.createURL(path);
  const ask = { provider: 'kakao' as const, options: { redirectTo: back, skipBrowserRedirect: !web } };
  const { data, error } = how === 'login' ? await cloud.auth.signInWithOAuth(ask) : await cloud.auth.linkIdentity(ask);
  if (error) throw error;
  if (web || !data.url) return;
  const { openAuthSessionAsync } = await import('expo-web-browser');
  const result = await openAuthSessionAsync(data.url, back);
  if (result.type !== 'success') return;
  const said = new URL(result.url.replace('#', result.url.includes('?') ? '&' : '?')).searchParams;
  const code = said.get('code');
  if (!code) throw { code: said.get('error_code') ?? said.get('error') ?? 'unknown' };
  const done = await cloud.auth.exchangeCodeForSession(code);
  if (done.error) throw done.error;
}

/** Kakao's own look, as its design guide asks: #FEE500, black speech bubble, the words "카카오 로그인". */
function Yellow({ label, disabled, onPress }: { label: string; disabled: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
    style={({ pressed }) => ({ minHeight: 50, borderRadius: radius.md, backgroundColor: '#FEE500', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: disabled ? 0.5 : pressed ? 0.8 : 1 })}>
    <Svg width={20} height={20} viewBox="0 0 24 24"><Path fill="#000000" d="M12 3.5C6.5 3.5 2 7 2 11.3c0 2.8 1.9 5.2 4.7 6.6l-1 3.5c-.1.4.3.7.6.5l4.2-2.8c.5.1 1 .1 1.5.1 5.5 0 10-3.5 10-7.9S17.5 3.5 12 3.5z" /></Svg>
    <Text style={{ color: 'rgba(0,0,0,0.85)', fontSize: 16, fontWeight: '700' }}>{label}</Text>
  </Pressable>;
}

export function KakaoButton({ before, disabled, onProblem }: { before?: () => void; disabled: boolean; onProblem: (text: string) => void }) {
  const c = useColors(), on = useKakao();
  const [busy, setBusy] = useState(false);
  if (!on) return null;
  return <View style={{ gap: 14 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ flex: 1, height: 1, backgroundColor: c.line }} /><Text style={{ color: c.muted, ...type.caption }}>또는</Text><View style={{ flex: 1, height: 1, backgroundColor: c.line }} /></View>
    <Yellow label="카카오 로그인" disabled={busy || disabled} onPress={() => {
      onProblem(''); setBusy(true); before?.();
      toKakao('login').catch(e => onProblem(authProblem(e))).finally(() => setBusy(false));
    }} />
  </View>;
}

/** In the settings: someone who began with an e-mail adds Kakao to that same account. */
export function KakaoLink() {
  const c = useColors(), on = useKakao();
  const [linked, setLinked] = useState<boolean | null>(null), [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(() => { const code = takeError(); return !code ? '' : code === 'access_denied' ? '카카오 연결을 취소했어요.' : authProblem({ code }); });
  const look = () => cloud?.auth.getUserIdentities().then(({ data }) => { if (data) setLinked(data.identities.some(i => i.provider === 'kakao')); }).catch(() => {});
  useEffect(() => { if (on) void look(); }, [on]);
  if (!on || linked === null) return message ? <Said>{message}</Said> : null;
  return <View style={{ gap: 8 }}>
    {linked ? <Text style={{ color: c.ink, ...type.body }}>카카오 계정이 연결되어 있어요. 카카오로도 로그인할 수 있어요.</Text> : <>
      <Yellow label="카카오 연결하기" disabled={busy} onPress={() => {
        setMessage(''); setBusy(true);
        toKakao('link').then(look).catch(e => setMessage(authProblem(e))).finally(() => setBusy(false));
      }} />
      <Text style={{ color: c.muted, ...type.caption }}>연결하면 지금 여행 그대로 카카오로 로그인할 수 있어요.</Text></>}
    <Said>{message}</Said>
  </View>;
}
