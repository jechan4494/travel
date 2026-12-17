import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { screens } from '../src/constants/navigation.ts';
import { palette, light } from '../src/theme/tokens.ts';

test('지도가 첫 화면이고 보조 화면은 모달 라우트로 연결된다', () => {
  assert.ok(!existsSync('app/(tabs)'), '탭 레이아웃 없이 지도 중심으로 시작한다');
  assert.match(readFileSync('app/index.tsx', 'utf8'), /features\/world\/World/);
  assert.deepEqual(screens.map(([, label]) => label), ['추억 앨범', '일정', '경비']);
  const layout = readFileSync('app/_layout.tsx', 'utf8');
  for (const [name] of [...screens, ['trips']]) {
    const route = readFileSync(`app/${name}.tsx`, 'utf8');
    const path = route.match(/from '@\/(.+)'/)[1];
    assert.ok(existsSync(`src/${path}.tsx`), name);
    assert.match(layout, new RegExp(`name="${name}" options=\{\{ presentation: 'modal' \}\}`));
  }
  for (const name of ['trip', 'settings']) assert.ok(existsSync(`app/${name}/index.tsx`));
});

test('시스템 모드 추종 및 수동 선택 우선', () => {
  assert.equal(palette('시스템', false), light);
  assert.notEqual(palette('시스템', true), light);
  assert.equal(palette('라이트', true), light);
  assert.equal(palette('다크', false), palette('시스템', true));
});

test('주요 텍스트 명암비 4.5 이상', () => {
  function luminance(hex) {
    const rgb = hex.slice(1).match(/../g).map((v) => parseInt(v, 16) / 255)
      .map((n) => n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4);
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  }
  for (const dark of [true, false]) {
    const c = palette('시스템', dark);
    for (const [a, b] of [[c.bg, c.ink], [c.bg, c.muted], [c.bg, c.accent],
      [c.action, c.onAction], [c.surface, c.muted], [c.tint, c.ink]]) {
      const [low, high] = [a, b].map(luminance).sort((x, y) => x - y);
      assert.ok((high + 0.05) / (low + 0.05) >= 4.5, a + ' ' + b);
    }
  }
});

test('환경변수 예시는 비어 있고 서버 비밀 키를 노출하지 않는다', () => {
  const vars = readFileSync('.env.example', 'utf8').split(/\r?\n/).filter((s) => s && !s.startsWith('#'));
  assert.equal(new Set(vars).size, 7);
  for (const v of vars) assert.match(v, /^(IOS_BUNDLE_IDENTIFIER|ANDROID_PACKAGE|EXPO_PUBLIC_API_URL|EXPO_PUBLIC_SUPABASE_(URL|PUBLISHABLE_KEY)|GOOGLE_MAPS_(IOS|ANDROID)_API_KEY)=$/);
});
