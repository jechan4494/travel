import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validate, status, validDate } from '../src/features/trips/model.ts';

const draft = {
  name: 'A', country: 'B', city: 'C', timezone: 'UTC',
  start_date: '2028-02-29', end_date: '2028-03-01',
};

test('윤년과 잘못된 달력 날짜', () => {
  assert.ok(validDate(draft.start_date));
  for (const invalid of ['2027-02-29', '2028-02-30', '2028-13-01', '2028-2-1', ''])
    assert.equal(validDate(invalid), false);
});

test('빈 이름, 기간 역전, 시간대 오류 거부', () => {
  assert.equal(validate(draft), null);
  for (const patch of [{ name: '  ' }, { city: '' }, { country: 'a'.repeat(81) },
    { timezone: 'not/a_zone' }, { end_date: '2028-02-28' }])
    assert.ok(validate({ ...draft, ...patch }));
});

test('여행 시작일은 오늘 또는 이후만 허용', () => {
  assert.equal(validate(draft, '2028-02-29'), null);
  assert.match(validate(draft, '2028-03-01'), /오늘 또는 이후/);
});

test('이미 시작한 여행은 시작일을 그대로 두면 이름을 바꿀 수 있다', () => {
  assert.equal(validate({ ...draft, name: '우리의 첫 여행' }, '2028-03-01', draft.start_date), null);
  assert.match(validate({ ...draft, start_date: '2028-02-28' }, '2028-03-01', draft.start_date), /오늘 또는 이후/);
});

test('기기가 인식하지 못하는 시간대여도 목록에서 상태를 표시한다', () => {
  assert.equal(status({ ...draft, timezone: 'invalid/zone' }), '시간대 확인 필요');
});

test('여행지 현지 날짜 양끝 포함', () => {
  const moment = new Date('2028-02-28T23:59Z');
  assert.equal(status(draft, moment), '예정');
  assert.equal(status({ ...draft, timezone: 'Etc/GMT-1' }, moment), '진행 중');
  assert.equal(status(draft, new Date('2028-03-01T23:59Z')), '진행 중');
  assert.equal(status(draft, new Date('2028-03-02T00:00Z')), '종료');
});

test('혼자인 여행은 처음 10분만 자주 확인하고 이후엔 천천히', async () => {
  const { waitingInterval, FAST_FOR } = await import('../src/features/trips/polling.ts');
  assert.equal(waitingInterval(0, 1000), 4000);
  assert.equal(waitingInterval(0, FAST_FOR - 1), 4000);
  assert.equal(waitingInterval(0, FAST_FOR), 30000);
});
