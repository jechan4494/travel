import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ActivityIndicator, Image, Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import { Icon } from '@/components/Icon';
import { useUser } from '@/features/auth/user';
import { confirmAction, notify } from '@/lib/dialog';
import { color, radius, spacing, type } from '@/theme/tokens';
import { socialProblem, useProfile } from './api';
import { photoProblem, pickJpeg, removeProfilePhoto, setProfilePhoto, useSignedUrl, PhotoError } from './images';

/** Optional profile photo: preview, pick (square, 512px JPEG), change and delete. The character stays the map avatar. */
export function ProfilePhoto() {
  const user = useUser();
  const client = useQueryClient();
  const profile = useProfile();
  const path = profile.data?.photo_path ?? null;
  const url = useSignedUrl('avatars', path);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  if (!user || !profile.data) return null;
  async function pick() {
    setBusy(true);
    try {
      const picked = await pickJpeg({ edge: 512, square: true });
      if (!picked) return;
      setPreview(picked.uri);
      await setProfilePhoto(client, user!, picked, path);
    } catch (error) {
      setPreview(null);
      notify('사진을 바꾸지 못했어요', error instanceof PhotoError ? photoProblem(error) : socialProblem(error));
    } finally { setBusy(false); }
  }
  const shown = preview ?? url.data;
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
    <View style={{ width: 72, height: 72, borderRadius: 36, overflow: 'hidden', backgroundColor: color.accentSoft,
      alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: color.line }}>
      {shown ? <Image source={{ uri: shown }} style={{ width: 72, height: 72 }} accessibilityLabel="프로필 사진" />
        : path && url.isPending ? <ActivityIndicator color={color.primary} /> : <Icon name="user" size={30} color={color.muted} />}
    </View>
    <View style={{ flex: 1, gap: 6 }}>
      <Text style={{ color: color.muted, ...type.caption }}>프로필 사진 (선택) · 친구와 같은 여행 멤버에게만 보여요</Text>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => void pick()}
          style={{ paddingHorizontal: 14, height: 38, borderRadius: radius.pill, backgroundColor: color.primary, justifyContent: 'center',
            opacity: busy ? 0.5 : 1 }}>
          <Text style={{ color: color.onPrimary, fontWeight: '800' }}>{busy ? '올리는 중…' : path ? '사진 변경' : '사진 선택'}</Text>
        </Pressable>
        {!!path && <Pressable accessibilityRole="button" disabled={busy} onPress={() => confirmAction('프로필 사진을 지울까요?',
          '사진 파일도 함께 삭제돼요.', () => void (async () => {
            setBusy(true);
            try { await removeProfilePhoto(client, user, path); setPreview(null); }
            catch (error) { notify('지우지 못했어요', socialProblem(error)); }
            finally { setBusy(false); }
          })(), '삭제')}
          style={{ paddingHorizontal: 14, height: 38, borderRadius: radius.pill, borderWidth: 1, borderColor: color.lineStrong,
            justifyContent: 'center', opacity: busy ? 0.5 : 1 }}>
          <Text style={{ color: color.text, fontWeight: '800' }}>삭제</Text>
        </Pressable>}
      </View>
    </View>
  </View>;
}

/** Someone's photo if they set one (and I may see it), otherwise nothing: callers fall back to the character. */
export function PhotoCircle({ path, size }: { path: string; size: number }) {
  const url = useSignedUrl('avatars', path);
  if (!url.data) return null;
  return <Image source={{ uri: url.data }} style={{ width: size, height: size, borderRadius: size / 2 }} accessibilityLabel="프로필 사진" />;
}
