import { useState } from 'react';
import { Image } from 'react-native';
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

/** Pick, recompress to JPEG, upload to the private bucket and register it on the trip. */
export async function uploadPhoto(state: Adventure, target: { saved?: string | null; experience?: string; cover?: boolean }) {
  if (!cloud || !state.trip) return false;
  try {
    const selection = await Picker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
    const image = selection.assets?.[0];
    if (!image) return false;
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
    return !!await state.act('photo', { path, saved_id: target.saved ?? undefined, cover: !!target.cover,
      experience_id: target.experience });
  } catch {
    notify('사진을 저장하지 못했어요', '사진 크기와 네트워크를 확인하고 다시 시도하세요.');
    return false;
  }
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

export function PhotoView({ photo, thumb }: { photo?: Photo; thumb?: boolean }) {
  const query = useQuery({
    queryKey: ['photo', photo?.path], enabled: !!photo, staleTime: 240000, refetchInterval: 240000,
    queryFn: async () => {
      if (!photo || !cloud) throw Error();
      const { data, error } = await cloud.storage.from('trip-photos').createSignedUrl(photo.path, 300);
      if (error) throw error;
      return data.signedUrl;
    },
  });
  if (query.isError) return <Copy>사진을 불러오지 못했어요.</Copy>;
  return query.data ? <Image source={{ uri: query.data }} accessibilityLabel="여행 사진"
    style={thumb ? { width: 150, height: 110, borderRadius: 14 } : { width: '100%', aspectRatio: 1.6, borderRadius: 16 }} /> : null;
}
