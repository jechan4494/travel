import { Linking, Platform, Pressable, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut } from 'react-native-reanimated';
import { Icon } from '@/components/Icon';
import { Text } from '@/components/Text';
import { useCalm } from '@/lib/calm';
import { color, radius, shadow, spacing, type } from '@/theme/tokens';
import { Btn } from './ui';

export type LocationProblem = 'denied' | 'unavailable';

type Device = 'ios' | 'android' | 'other';
function device(): Device {
  if (Platform.OS === 'ios') return 'ios';
  if (Platform.OS === 'android') return 'android';
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && typeof document !== 'undefined' && 'ontouchend' in document)) return 'ios';
  if (/Android/.test(ua)) return 'android';
  return 'other';
}

/** Android's own location switch, opened from Chrome through an intent link (web) or an intent (app). */
const ANDROID_LOCATION = 'android.settings.LOCATION_SOURCE_SETTINGS';

/**
 * What can open the right settings screen. The installed app can open its own settings page (iOS, Android)
 * and Android's location switch. A web page cannot open iPhone Settings at all, and Chrome can only reach
 * Android's location switch, not its own site permissions, so those cases get the steps instead.
 */
function opener(problem: LocationProblem, where: Device): { label: string; open: () => void } | null {
  if (Platform.OS !== 'web') {
    if (problem === 'unavailable' && Platform.OS === 'android')
      return { label: '위치 설정 열기', open: () => void Linking.sendIntent(ANDROID_LOCATION).catch(() => Linking.openSettings()) };
    return { label: '설정 열기', open: () => void Linking.openSettings() };
  }
  if (where === 'android' && problem === 'unavailable')
    return { label: '위치 설정 열기', open: () => { window.location.href = `intent:#Intent;action=${ANDROID_LOCATION};end`; } };
  return null;
}

function steps(problem: LocationProblem, where: Device): string[] {
  const web = Platform.OS === 'web';
  if (where === 'ios') {
    if (!web) return problem === 'unavailable'
      ? ['설정 › 개인정보 보호 및 보안 › 위치 서비스를 켜 주세요.', '아래 목록에서 TripQuest를 "앱을 사용하는 동안"으로 바꿔 주세요.']
      : ['설정 열기를 누르고 위치를 "앱을 사용하는 동안"으로 바꿔 주세요.'];
    return problem === 'unavailable'
      ? ['설정 › 개인정보 보호 및 보안 › 위치 서비스를 켜 주세요.', '같은 화면 아래 "Safari 웹 사이트"를 "앱을 사용하는 동안"으로 바꿔 주세요.']
      : ['설정 › 개인정보 보호 및 보안 › 위치 서비스 › "Safari 웹 사이트"를 "앱을 사용하는 동안"으로 바꿔 주세요.',
        'Safari 주소창 왼쪽 "가가" › 웹 사이트 설정 › 위치를 "허용"으로 바꿔 주세요.'];
  }
  if (where === 'android') {
    if (problem === 'unavailable') return ['위치 설정 열기를 누르고 "위치 사용"을 켜 주세요.', '돌아와서 다시 시도를 눌러 주세요.'];
    return web
      ? ['Chrome 주소창 왼쪽 아이콘 › 권한 › 위치를 "허용"으로 바꿔 주세요.',
        '그래도 안 되면 설정 › 애플리케이션 › Chrome › 권한 › 위치를 "앱 사용 중에만 허용"으로 바꿔 주세요.']
      : ['설정 열기를 누르고 권한 › 위치를 "앱 사용 중에만 허용"으로 바꿔 주세요.'];
  }
  return problem === 'unavailable'
    ? ['기기의 위치 서비스를 켜 주세요.']
    : ['브라우저 주소창의 사이트 설정에서 위치를 "허용"으로 바꿔 주세요.'];
}

/**
 * Shown when "같이 있어요 / 따로 있어요" (or the GPS button) needs my location and it is off: says which switch
 * is off, opens that settings screen where the platform allows it, and tries again when I come back.
 */
export function LocationHelp({ problem, onRetry, onClose }: { problem: LocationProblem; onRetry: () => void; onClose: () => void }) {
  const reduced = useCalm();
  const where = device();
  const open = opener(problem, where);
  const title = problem === 'denied' ? '위치 권한이 꺼져 있어요' : '휴대폰 위치가 꺼져 있어요';
  return (
    <Animated.View entering={FadeIn} exiting={FadeOut}
      style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, justifyContent: 'flex-end', zIndex: 50 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="위치 안내 닫기" onPress={onClose}
        style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(20,32,28,0.36)' }} />
      <Animated.View entering={reduced ? FadeIn : FadeInDown.springify().damping(18)} accessibilityViewIsModal
        style={{ margin: spacing.md, padding: spacing.lg, gap: spacing.md, borderRadius: radius.xl, backgroundColor: color.bg,
          maxWidth: 560, width: '100%', alignSelf: 'center', ...shadow.sheet }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: color.secondarySoft, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="locate" size={22} color={color.secondaryInk} />
          </View>
          <Text accessibilityRole="header" style={{ flex: 1, color: color.text, ...type.title }}>{title}</Text>
        </View>
        <Text style={{ color: color.muted, ...type.body }}>메이트와 함께 움직이려면 내 위치가 필요해요.</Text>
        <View style={{ gap: spacing.sm }}>
          {steps(problem, where).map((line, i) => (
            <View key={line} style={{ flexDirection: 'row', gap: spacing.sm }}>
              <Text style={{ color: color.primaryInk, ...type.label, width: 18 }}>{i + 1}</Text>
              <Text style={{ flex: 1, color: color.text, ...type.body }}>{line}</Text>
            </View>
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          {open && <Btn grow tone="mint" icon="external" label={open.label} onPress={open.open} />}
          <Btn grow tone={open ? 'plain' : 'mint'} icon="locate" label="다시 시도" onPress={onRetry} />
        </View>
        <Btn small tone="plain" label="나중에" onPress={onClose} />
      </Animated.View>
    </Animated.View>
  );
}
