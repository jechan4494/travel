import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { Platform, Share, View } from 'react-native';
import { Text } from '@/components/Text';
import { SvgXml } from 'react-native-svg';
import { notify } from '@/lib/dialog';
import { color, radius, spacing } from '@/theme/tokens';
import { qrSvg } from './qr';

/** A link that opens the app (or the web app) with a friend or trip code. */
export function codeLink(kind: 'friend' | 'code', code: string) {
  if (Platform.OS === 'web' && typeof window !== 'undefined') return `${window.location.origin}/join?${kind}=${encodeURIComponent(code)}`;
  return Linking.createURL('/join', { queryParams: { [kind]: code } });
}

/** Share sheet (KakaoTalk, messages…) where there is one; else copy to the clipboard. */
export async function shareText(message: string, link: string) {
  try {
    if (Platform.OS === 'web' && !(navigator as Navigator & { share?: unknown }).share) throw new Error('no share sheet');
    await Share.share({ message: message + '\n' + link, url: link });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') return;
    await copy(link, '링크를 복사했어요. 카카오톡이나 문자에 붙여 넣어 보내 주세요.');
  }
}

export async function copy(text: string, done = '복사했어요') {
  try {
    await Clipboard.setStringAsync(text);
    notify(done, text);
  } catch { notify('직접 복사해 주세요', text); }
}

export function QrCode({ value, size = 200 }: { value: string; size?: number }) {
  const xml = useMemo(() => qrSvg(value, size), [value, size]);
  return <View accessibilityLabel="QR 코드" style={{ padding: spacing.sm, backgroundColor: '#FFFFFF', borderRadius: radius.lg,
    borderWidth: 1, borderColor: color.line, alignSelf: 'center' }}>
    <SvgXml xml={xml} width={size} height={size} />
  </View>;
}

/** Big, readable code with its QR, as shown to a friend standing next to you. */
export function CodeCard({ code, link, hint }: { code: string; link: string; hint: string }) {
  return <View style={{ alignItems: 'center', gap: spacing.sm }}>
    <QrCode value={link} />
    <Text selectable style={{ fontFamily: 'Jua', fontSize: 26, letterSpacing: 2, color: color.text }}>{code}</Text>
    <Text style={{ color: color.muted, fontSize: 13, textAlign: 'center' }}>{hint}</Text>
  </View>;
}

export const openScanner = (purpose: 'friend' | 'trip') => router.push({ pathname: '/scan', params: { purpose } });
