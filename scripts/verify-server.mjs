// Read-only deployment checks. Never include credentials or response bodies in output.
const base = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/, '');
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
const jwt = process.env.TRIPQUEST_TEST_JWT?.trim();
const api = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/$/, '');

async function verify() {
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(base ?? '') || !key?.startsWith('sb_publishable_')) {
    throw Error('Supabase 프로젝트 URL과 공개 키가 필요합니다.');
  }
  if (!/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(api ?? '') &&
      !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(api ?? '')) {
    throw Error('FastAPI 주소를 확인하세요.');
  }
  async function check(path, expected, authenticated, post = false) {
    const server = path === '/health' || path.startsWith('/v1/');
    const headers = { 'Content-Type': 'application/json' };
    if (!server) headers.apikey = key;
    if (authenticated) headers.Authorization = 'Bearer ' + jwt;
    const result = await fetch((server ? api : base) + path, {
      headers, method: post ? 'POST' : 'GET', redirect: 'error',
      body: post ? '{}' : undefined, signal: AbortSignal.timeout(10000),
    }).catch(() => { throw Error('서버에 연결하지 못했습니다.'); });
    if (!expected.includes(result.status)) throw Error(path + ' HTTP ' + result.status);
    console.log(path, result.status, 'OK');
  }
  await check('/auth/v1/settings', [200], false);
  await check('/rest/v1/trips?select=id&limit=0', [401, 403], false);
  await check('/health', [200], false);
  await check('/v1/trips', [401], false);
  if (!jwt) throw Error('인증 검사에는 개발 계정의 TRIPQUEST_TEST_JWT 환경변수가 필요합니다.');
  await check('/auth/v1/user', [200], true);
  for (const table of ['trips', 'profiles', 'trip_members', 'saved_places', 'places']) {
    await check('/rest/v1/' + table + '?select=*&limit=0', [200], true);
  }
  // Empty input must reach validation without triggering a Google API request.
  await check('/v1/trips', [200], true);
  await check('/v1/places/search', [422], true, true);
}

verify().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
