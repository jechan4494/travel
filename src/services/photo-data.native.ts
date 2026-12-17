import { File } from 'expo-file-system';
import { assertJpeg, MAX_PHOTO_BYTES } from './jpeg';

export async function readJpeg(uri: string): Promise<ArrayBuffer> {
  const file = new File(uri);
  if (!file.size || file.size > MAX_PHOTO_BYTES) throw new Error('Invalid or oversized JPEG');
  const buffer = await file.arrayBuffer();
  assertJpeg(buffer);
  return buffer;
}
