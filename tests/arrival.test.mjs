import assert from 'node:assert/strict';
import test from 'node:test';
import { readArrival } from '../src/features/auth/arrival.ts';

test('a mail link, a refusal and an ordinary address', () => {
  assert.deepEqual(readArrival('', ''), { recovery: false, error: null, tokens: null });
  assert.deepEqual(readArrival('?tab=me', '#access_token=a&refresh_token=r&type=recovery'), { recovery: true, error: null, tokens: { access_token: 'a', refresh_token: 'r' } });
  assert.deepEqual(readArrival('', '#access_token=a&type=signup'), { recovery: false, error: null, tokens: null });
  assert.deepEqual(readArrival('', '#error=access_denied&error_code=otp_expired'), { recovery: false, error: 'otp_expired', tokens: null });
  assert.deepEqual(readArrival('?error=access_denied', ''), { recovery: false, error: 'access_denied', tokens: null });
});
test('words written into the address are never kept', () => {
  assert.equal(readArrival('', '#error_code=Call+010-1234').error, 'unknown');
  assert.equal(readArrival('?error=x&error_description=evil', '').error, 'x');
});
