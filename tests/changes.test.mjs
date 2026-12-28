import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyChange, drain, refusal, tryLater, withWaiting } from '../src/features/trips/changes.ts';
import { plainPath } from '../src/stores/sync.ts';

const item = (id, day = '2027-01-16', extra = {}) => ({ id, day, saved_id: 'p-' + id, starts: '10:00', minutes: 60, done: false, memo: '', ...extra });
const quest = id => ({ id, name: id, status: 'NOT_STARTED', revision: 1 });
const trip = { items: [item('x', '2027-01-15'), item('a'), item('b'), item('c'), item('y', '2027-01-17')], quests: [quest('q')] };
const change = (operation, payload, request_id = 'r1') => ({ operation, payload, request_id });
const ids = d => d.items.map(i => i.id).join('');

test('a new order moves only that day, and a day someone else changed is left alone', () => {
  assert.equal(ids(applyChange(trip, change('reorder', { day: '2027-01-16', before: ['a', 'b', 'c'], ids: ['c', 'a', 'b'] }), 'me')), 'xcaby');
  assert.equal(applyChange(trip, change('reorder', { day: '2027-01-16', before: ['a', 'b'], ids: ['b', 'a'] }), 'me'), trip);
  assert.equal(ids(trip), 'xabcy', 'the trip before is untouched, so it can be put back');
});
test('a quest made offline shows once, however often it is applied', () => {
  const made = change('quest_create', { name: '라멘', reward: 100, priority: 3, kind: 'SUB', category: 'food', day: null, saved_id: null }, 'r9');
  const once = withWaiting(trip, [made, made], 'me');
  assert.equal(once.quests.length, 2);
  assert.deepEqual([once.quests[1].id, once.quests[1].waiting, once.quests[1].created_by], ['r9', true, 'me']);
});
test('my part of a together quest is done; it closes only when everyone is', () => {
  const together = { ...trip, quests: [{ ...quest('q'), together: true, crew: ['me', 'you'], done_by: [] }] };
  const mine = applyChange(together, change('quest_done', { id: 'q' }), 'me');
  assert.deepEqual([mine.quests[0].done_by, mine.quests[0].status], [['me'], 'NOT_STARTED']);
  assert.equal(applyChange(mine, change('quest_done', { id: 'q' }), 'you').quests[0].status, 'COMPLETED');
});
const refused = status => Object.assign(Error('no'), { status });
async function run(answers) {
  const waiting = answers.map((_, i) => change('quest_status', { id: 'q' + i, status: 'COMPLETED' }, 'r' + i)), log = [], sent = [];
  await drain(waiting, async c => { sent.push(c.request_id); const a = answers[waiting.indexOf(c)]; if (a !== null) throw refused(a); }, e => e.status, (c, no) => log.push([c.request_id, no]));
  return { log, sent };
}
test('one refused change no longer holds back the ones behind it', async () => {
  for (const no of [403, 404, 409, 422]) assert.deepEqual((await run([no, null, null])).log, [['r0', no], ['r1', null], ['r2', null]]);
});
test('without a connection everything waits, in order', async () => {
  for (const later of [0, 401, 429, 503]) assert.deepEqual(await run([null, later, null]), { log: [['r0', null]], sent: ['r0', 'r1'] });
  assert.equal(tryLater(undefined), true);
});
test('a refused record gives the words back', () => {
  assert.match(refusal(change('record', { body: '푸딩이 최고였다' }), 409).body, /푸딩이 최고였다/);
});
test('a failed request is listed without ids or codes', () => {
  assert.equal(plainPath('/trips/2b7b156d-e206-4d3c-bc1b-c012847cc3af/snapshot?code=SECRET'), '/trips/:id/snapshot');
});
