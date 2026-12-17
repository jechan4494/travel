// Shared JPEG checks. This file deliberately has no .web/.native siblings:
// Metro resolves './photo-data' from a platform file back to that same file.
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export function assertJpeg(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer);
  if (bytes.length < 3 || bytes.length > MAX_PHOTO_BYTES ||
    bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
    throw new Error('Invalid or oversized JPEG');
  }
}

export async function readBrowserJpeg(
  uri: string,
  fetcher: typeof fetch = fetch,
): Promise<ArrayBuffer> {
  const response = await fetcher(uri);
  if (!response.ok) throw new Error('Could not read compressed photo');
  const blob = await response.blob();
  if (!blob.size || blob.size > MAX_PHOTO_BYTES ||
    (blob.type && blob.type.toLowerCase() !== 'image/jpeg')) {
    throw new Error('Invalid or oversized JPEG');
  }
  const buffer = await blob.arrayBuffer();
  assertJpeg(buffer);
  return buffer;
}
