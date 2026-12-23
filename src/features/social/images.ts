import { useQuery, type QueryClient } from '@tanstack/react-query';
import { randomUUID } from 'expo-crypto';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as Picker from 'expo-image-picker';
import { cloud } from '@/lib/cloud';
import { readJpeg } from '@/services/photo-data';
import { saveProfile } from './api';

export type Picked = { uri: string; buffer: ArrayBuffer };

/**
 * Let the person pick one photo, then shrink it to a JPEG of at most `edge` pixels on its longest side.
 * Returns null when they cancel. Square crops use the picker's editor on iOS and Android.
 */
export async function pickJpeg({ edge, square = false, quality = 0.8 }: { edge: number; square?: boolean; quality?: number }) {
  // The system photo picker (PHPicker on iOS) needs no library permission: only the chosen photo is shared.
  const selection = await Picker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, allowsMultipleSelection: false,
    allowsEditing: square, aspect: square ? [1, 1] : undefined });
  const image = selection.assets?.[0];
  if (selection.canceled || !image) return null;
  if (!image.width || !image.height || image.width * image.height > 80_000_000) throw new PhotoError('size');
  const context = ImageManipulator.manipulate(image.uri);
  if (Math.max(image.width, image.height) > edge) context.resize(image.width >= image.height ? { width: edge } : { height: edge });
  const result = await (await context.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: quality });
  return { uri: result.uri, buffer: await readJpeg(result.uri) } satisfies Picked;
}

export class PhotoError extends Error {
  constructor(readonly reason: 'permission' | 'size' | 'upload') { super(reason); }
}

export function photoProblem(error: unknown) {
  if (error instanceof PhotoError && error.reason === 'permission')
    return '사진 접근이 꺼져 있어요. iPhone 설정 › TripQuest › 사진에서 허용해 주세요.';
  if (error instanceof PhotoError && error.reason === 'size') return '사진이 너무 커요. 다른 사진을 골라 주세요.';
  return '사진을 올리지 못했어요. 네트워크를 확인하고 다시 시도해 주세요.';
}

/** Upload a profile photo into my own folder, point my profile at it, then remove the previous file. */
export async function setProfilePhoto(client: QueryClient, user: string, picked: Picked, previous: string | null) {
  if (!cloud) throw new PhotoError('upload');
  const path = `${user}/${randomUUID()}.jpg`;
  const { error } = await cloud.storage.from('avatars').upload(path, picked.buffer, { contentType: 'image/jpeg' });
  if (error) throw new PhotoError('upload');
  try { await saveProfile(client, user, { photo_path: path }); }
  catch (failure) { await cloud.storage.from('avatars').remove([path]); throw failure; }
  if (previous && previous.startsWith(user + '/')) await cloud.storage.from('avatars').remove([previous]);
  return path;
}

export async function removeProfilePhoto(client: QueryClient, user: string, previous: string | null) {
  await saveProfile(client, user, { photo_path: null });
  if (cloud && previous && previous.startsWith(user + '/')) await cloud.storage.from('avatars').remove([previous]);
}

/** A short-lived link to a private photo; refreshed before it expires, cached between screens. */
export function useSignedUrl(bucket: 'avatars' | 'trip-photos', path: string | null | undefined) {
  return useQuery({
    queryKey: ['signed', bucket, path], enabled: !!path && !!cloud, staleTime: 50 * 60_000, gcTime: 60 * 60_000,
    retry: 1,
    queryFn: async () => {
      const { data, error } = await cloud!.storage.from(bucket).createSignedUrl(path!, 60 * 60);
      if (error) throw error;
      return data.signedUrl;
    },
  });
}
