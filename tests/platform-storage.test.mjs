import { test } from 'node:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { enqueue, pending, read, remember, write, discard } from '../src/services/offline.web.ts';
import { MAX_PHOTO_BYTES, readBrowserJpeg } from '../src/services/jpeg.ts';

function withLocalStorage(run) {
  const original = globalThis.window;
  const values = new Map();
  globalThis.window = { localStorage: {
    getItem: key => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key),
  } };
  try { return run(values); }
  finally {
    if (original === undefined) delete globalThis.window;
    else globalThis.window = original;
  }
}

test('web offline cache round trips and keeps user keys isolated', () => withLocalStorage(() => {
  const tripA = { id: 'trip-a' };
  const tripB = { id: 'trip-b' };
  assert.equal(remember('trips-user-a', [tripA])[0], tripA);
  write('trips-user-b', [tripB]);
  assert.deepEqual(read('trips-user-a'), [tripA]);
  assert.deepEqual(read('trips-user-b'), [tripB]);
  write('trips-user-a', undefined);
  assert.equal(read('trips-user-a'), undefined);
  assert.deepEqual(read('trips-user-b'), [tripB]);
}));

test('web offline queue deduplicates commands and discards synced requests', () => withLocalStorage(() => {
  const first = { request_id: 'r1', operation: 'quest_status', payload: { id: 'q1' } };
  const duplicate = { request_id: 'r2', operation: 'quest_status', payload: { id: 'q1' } };
  const next = { request_id: 'r3', operation: 'quest_status', payload: { id: 'q2' } };
  enqueue('user-a-trip-a', first);
  enqueue('user-a-trip-a', duplicate);
  enqueue('user-a-trip-a', next);
  assert.deepEqual(pending('user-a-trip-a'), [first, next]);
  discard('user-a-trip-a', 'r1');
  assert.deepEqual(pending('user-a-trip-a'), [next]);
  assert.deepEqual(pending('user-b-trip-a'), []);
}));

test('web offline helpers tolerate server rendering without window storage', () => {
  const original = globalThis.window;
  delete globalThis.window;
  try {
    assert.equal(read('trips-user-a'), undefined);
    assert.equal(remember('trips-user-a', [] ).length, 0);
    assert.doesNotThrow(() => write('trips-user-a', undefined));
  } finally {
    if (original !== undefined) globalThis.window = original;
  }
});

test('browser photo reader accepts compressed JPEG Blobs and returns their bytes', async () => {
  const blob = new Blob([Uint8Array.from([0xff, 0xd8, 0xff, 0x00])], { type: 'image/jpeg' });
  const result = await readBrowserJpeg('blob:photo', async uri => {
    assert.equal(uri, 'blob:photo');
    return new Response(blob);
  });
  assert.deepEqual([...new Uint8Array(result)], [0xff, 0xd8, 0xff, 0x00]);
});

test('browser photo reader rejects non-JPEG, invalid-signature, and oversized files', async () => {
  const reply = blob => async () => new Response(blob);
  await assert.rejects(readBrowserJpeg('blob:png', reply(new Blob(['png'], { type: 'image/png' }))));
  await assert.rejects(readBrowserJpeg('blob:bad', reply(new Blob(['bad'], { type: 'image/jpeg' }))));
  const tooLarge = new Blob([new Uint8Array(MAX_PHOTO_BYTES + 1)], { type: 'image/jpeg' });
  await assert.rejects(readBrowserJpeg('blob:large', reply(tooLarge)));
  await assert.rejects(readBrowserJpeg('blob:server-error', async () => new Response('', { status: 404 })));
});

test('platform-specific modules never import their own base name', () => {
  // Metro resolves './name' from name.web.ts to name.web.ts itself, leaving exports undefined.
  const files = readdirSync('src', { recursive: true }).map(String);
  const offenders = [];
  for (const path of files) {
    const match = path.replaceAll('\\', '/').match(/([^/]+)\.(web|native|ios|android)\.tsx?$/);
    if (!match) continue;
    const source = readFileSync(join('src', path), 'utf8');
    if (new RegExp(`from\\s+['"]\\./${match[1]}['"]`).test(source)) offenders.push(path);
  }
  assert.deepEqual(offenders, []);
});
