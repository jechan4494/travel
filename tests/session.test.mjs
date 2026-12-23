import { test } from 'node:test';
import assert from 'node:assert/strict';

// A browser Storage stand-in: keys are own enumerable properties, like window.localStorage.
function storage() {
  const s = {};
  Object.defineProperties(s, {
    getItem: { value: k => (Object.hasOwn(s, k) ? s[k] : null) },
    setItem: { value: (k, v) => { s[k] = String(v); } },
    removeItem: { value: k => { delete s[k]; } },
  });
  return s;
}
globalThis.window = { localStorage: storage(), sessionStorage: storage() };
const { sessionStorage: store, rememberLogin, remembersLogin } = await import('../src/lib/sessionStorage.web.ts');
const KEY = 'sb-project-auth-token';

test('웹 로그인은 기본으로 유지된다 (localStorage)', async () => {
  assert.equal(remembersLogin(), true);
  await store.setItem(KEY, 'token');
  assert.equal(window.localStorage.getItem(KEY), 'token');
  assert.equal(await store.getItem(KEY), 'token');
});

test('로그인 상태 유지를 끄면 세션은 브라우저를 닫으면 사라지는 곳으로 옮겨진다', async () => {
  rememberLogin(false);
  assert.equal(remembersLogin(), false);
  assert.equal(window.localStorage.getItem(KEY), null, '영구 저장소에 토큰이 남지 않는다');
  assert.equal(window.sessionStorage.getItem(KEY), 'token');
  await store.setItem(KEY, 'refreshed');
  assert.equal(window.localStorage.getItem(KEY), null);
  assert.equal(await store.getItem(KEY), 'refreshed');
});

test('로그아웃하면 두 저장소 모두에서 지워진다', async () => {
  window.localStorage.setItem(KEY, 'stale');
  await store.removeItem(KEY);
  assert.equal(window.localStorage.getItem(KEY), null);
  assert.equal(window.sessionStorage.getItem(KEY), null);
  rememberLogin(true);
  assert.equal(remembersLogin(), true);
});
