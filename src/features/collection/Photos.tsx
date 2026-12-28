import { useState } from 'react';
import { Image, View } from 'react-native';
import { notify } from '@/lib/dialog';
import { useQuery } from '@tanstack/react-query';
import { randomUUID } from 'expo-crypto';
import * as Picker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { cloud } from '@/lib/cloud';
import { readJpeg } from '@/services/photo-data';
import type { Photo } from '@/types/adventure';
import { Action } from '@/components/Controls';
import { Copy } from '@/components/Adventure';
import type { Adventure } from '@/features/trips/useAdventure';
import { color } from '@/theme/tokens';

/**
 * Pick one or more photos, recompress each to JPEG (max 1600px), upload to the private
 * bucket and register them on the trip. Returns how many were saved.
 */
export async function uploadPhoto(state: Adventure, target: { saved?: string | null; experience?: string; cover?: boolean }) {
  if (!cloud || !state.trip) return 0;
  const selection = await Picker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1,
    allowsMultipleSelection: !target.cover, selectionLimit: target.cover ? 1 : 10 });
  let saved = 0;
  for (const image of selection.assets ?? []) {
    try {
      if (!image.width || !image.height || image.width * image.height > 80000000) throw Error();
      const context = ImageManipulator.manipulate(image.uri);
      if (Math.max(image.width, image.height) > 1600)
        context.resize(image.width > image.height ? { width: 1600 } : { height: 1600 });
      const result = await (await context.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.78 });
      const buffer = await readJpeg(result.uri);
      const path = state.trip.id + '/' + state.id + '/' + randomUUID() + '.jpg';
      const bucket = cloud.storage.from('trip-photos');
      const { error } = await bucket.upload(path, buffer, { contentType: 'image/jpeg' });
      if (error) throw error;
      if (await state.act('photo', { path, saved_id: target.saved ?? undefined, cover: !!target.cover,
        experience_id: target.experience })) saved++;
    } catch {
      notify('사진을 저장하지 못했어요', '사진 크기와 네트워크를 확인하고 다시 시도하세요.');
      break;
    }
  }
  return saved;
}

export function PhotoButton({ state, saved, cover = false }: {
  state: Adventure; saved?: string; cover?: boolean;
}) {
  const [loading, setLoading] = useState(false);
  async function upload() {
    setLoading(true);
    try { await uploadPhoto(state, { saved, cover }); } finally { setLoading(false); }
  }
  return <Action secondary title={loading ? '업로드 중…' : cover ? '대표 사진 설정' : '사진 추가'}
    disabled={loading || state.busy} onPress={upload} />;
}

export function PhotoView({ photo, thumb, square }: { photo?: Photo; thumb?: boolean; square?: number }) {
  const query = useQuery({
    queryKey: ['photo', photo?.path], enabled: !!photo, staleTime: 240000,
    queryFn: async () => {
      if (!photo || !cloud) throw Error();
      const { data, error } = await cloud.storage.from('trip-photos').createSignedUrl(photo.path, 300);
      if (error) throw error;
      return data.signedUrl;
    },
  });
  const style = square ? { width: square, height: square, borderRadius: 12 }
    : thumb ? { width: 150, height: 110, borderRadius: 14 } : { width: '100%' as const, aspectRatio: 1.6, borderRadius: 0 };
  if (query.isError) return <View style={[style, { backgroundColor: color.sunken, alignItems: 'center', justifyContent: 'center' }]}>
    <Copy>사진을 불러오지 못했어요</Copy></View>;
  return query.data ? <Image source={{ uri: query.data }} accessibilityLabel="여행 사진" style={style}
    onError={() => { if (Date.now() - query.dataUpdatedAt > 240000) void query.refetch(); }} />
    : <View style={[style, { backgroundColor: color.sunken }]} />;
}
