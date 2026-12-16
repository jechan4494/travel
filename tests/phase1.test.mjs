import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { tabs } from '../src/constants/navigation.ts';
import { palette, light } from '../src/theme/tokens.ts';

test('탭 순서와 라우트별 화면 연결', () => {
  assert.deepEqual(tabs.map(([, label]) => label), ['탐험', '퀘스트', '일정', '경비', '도감']);
  assert.equal(new Set(tabs.map(([name]) => name)).size, 5);
  tabs.forEach(([name], index) => {
    const route = readFileSync(`app/(tabs)/${name}.tsx`, 'utf8');
    const path = route.match(/from '@\/(.+)'/)[1];
    const screen = readFileSync(`src/${path}.tsx`, 'utf8');
    if (index === 0) assert.ok(screen.includes('@/features/trips/TripList'));
    else assert.ok(screen.includes(`tab={tabs[${index}]}`));
  });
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
