import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ago, bookLines, channelLine } from '../src/features/dev/lines.ts';
import { plainPath } from '../src/stores/sync.ts';

test('the diagnostics lines say what is wrong and never show an id from an address', () => {
  assert.equal(ago(0, 5000), '아직 없음'); assert.equal(ago(1000, 60000), '59초 전'); assert.equal(ago(1000, 200000), '3분 전');
  assert.deepEqual(channelLine('trip', 'CHANNEL_ERROR'), ['여행 채널', '오류', false]);
  assert.equal(channelLine('live')[1], '구독 안 함');
  assert.deepEqual(bookLines({ v: 1, active: 'basics', runs: { basics: { trip: 't', status: 'running', step: 'stay', page: 0, reached: 'stay' } } }),
    [['basics (화면에 있음)', 'running · stay']]);
  assert.equal(plainPath('/trips/7f6a3016-ccfa-4cd2-8989-1fa057bcd441/snapshot?token=abc'), '/trips/:id/snapshot');
});
