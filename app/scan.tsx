import { CameraView, useCameraPermissions } from 'expo-camera';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text, TextInput } from '@/components/Text';
import { Paper } from '@/components/Paper';
import { Screen } from '@/components/Screen';
import { FRIEND_CODE, TRIP_CODE, normalizeCode } from '@/features/social/api';
import { remember } from '@/services/offline';
import { color, radius, spacing, touch, type } from '@/theme/tokens';

/** Reads a friend or trip QR (or a typed code) and continues: friend → 친구 tab lookup, trip → invite screen. */
export default function Scan() {
  const { purpose } = useLocalSearchParams<{ purpose?: 'friend' | 'trip' }>();
  const [permission, ask] = useCameraPermissions();
  const [typed, setTyped] = useState('');
  const [problem, setProblem] = useState('');
  const handled = useRef(false);
  function use(text: string) {
    if (handled.current) return;
    const code = normalizeCode(text);
    const friend = /friend=/i.test(text) || (FRIEND_CODE.test(code) && purpose !== 'trip');
    if (friend && FRIEND_CODE.test(code)) {
      handled.current = true;
      remember('pending-friend', code);
      router.replace({ pathname: '/', params: { tab: 'friends', at: String(Date.now()) } });
    } else if (TRIP_CODE.test(code)) {
      handled.current = true;
      router.replace({ pathname: '/invite', params: { code } });
    } else setProblem('TripQuest 친구 코드나 여행 코드가 아니에요.');
  }
  return (
    <Screen modal title="QR 스캔">
<Paper>
      {!permission?.granted ? <View style={{ gap: spacing.md }}>
        <Text style={{ color: color.text, ...type.body }}>친구나 여행 초대 QR을 찍으려면 카메라를 허용해 주세요. 사진은 저장하지 않아요.</Text>
        <Pressable accessibilityRole="button" onPress={() => void ask()} style={{ height: 52, borderRadius: radius.md,
          backgroundColor: color.primary, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: color.onPrimary, ...type.heading }}>카메라 허용</Text>
        </Pressable>
      </View> : <View style={{ height: 320, borderRadius: radius.xl, overflow: 'hidden', backgroundColor: '#000' }}>
        <CameraView style={{ flex: 1 }} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={result => use(result.data)} />
      </View>}
      <Text style={{ color: color.muted, ...type.body }}>카메라를 쓸 수 없으면 코드를 직접 입력해요.</Text>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <TextInput value={typed} onChangeText={setTyped} autoCapitalize="characters" placeholder="CHAN-7K29 또는 OSAKA-X7K29P"
          placeholderTextColor={color.faint} accessibilityLabel="코드 입력" style={{ flex: 1, minHeight: touch, borderRadius: radius.md,
            borderWidth: 1, borderColor: color.lineStrong, paddingHorizontal: 12, color: color.text, backgroundColor: color.surface }} />
        <Pressable accessibilityRole="button" onPress={() => use(typed)} style={{ paddingHorizontal: 16, borderRadius: radius.md,
          backgroundColor: color.primary, justifyContent: 'center' }}>
          <Text style={{ color: color.onPrimary, fontWeight: '900' }}>확인</Text>
        </Pressable>
      </View>
      {!!problem && <Text accessibilityRole="alert" style={{ color: color.primaryInk }}>{problem}</Text>}
</Paper>
    </Screen>
  );
}
