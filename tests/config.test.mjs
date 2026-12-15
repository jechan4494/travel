import { test } from 'node:test';
import assert from 'node:assert/strict';
import configure from '../app.config.js';

test('빈 키와 공백 키로 네이티브 지도를 활성화하지 않는다', () => {
  const names = ['GOOGLE_MAPS_IOS_API_KEY', 'GOOGLE_MAPS_ANDROID_API_KEY'];
  const previous = names.map(name => process.env[name]);
  try {
    for (const name of names) process.env[name] = '  ';
    const config = configure({ config: { plugins: ['expo-router'] } });
    assert.deepEqual(config.extra.maps, { ios: false, android: false });
    assert.ok(!JSON.stringify(config.plugins).includes('react-native-maps'));
  } finally {
    names.forEach((name, index) => {
      if (previous[index] === undefined) delete process.env[name];
      else process.env[name] = previous[index];
    });
  }
});
