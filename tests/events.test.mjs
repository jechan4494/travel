import assert from 'node:assert/strict';
import test from 'node:test';
import { specs } from '../src/features/events/kinds.ts';
import { admit, advance, drop, emptyQueue, finish, GAP, known, MAX_PLAYED, MAX_WAITING, nextLook, overtaken, putBack, skip, toKeep } from '../src/features/events/queue.ts';
import { answers, changes, look, SURPRISE } from '../src/features/events/changes.ts';
import { wasError } from '../src/features/world/gps-policy.ts';
import { choose, ideas, LIMITS, quiet } from '../src/features/events/surprise.ts';

const T = Date.parse('2026-12-29T03:00:00Z');
const ev = (key, kind, extra = {}) => ({ key, kind, at: T, title: key, scope: 'mate', ...extra });
const take = (q, ...events) => events.reduce((all, e) => admit(all, e, T), q);

test('events: the most important goes first, one at a time, with a breath between', () => {
  let q = take(emptyQueue(), ev('n', 'mate_note'), ev('a', 'arrive'), ev('c', 'coop_done'));
  q = advance(q, T, false);
  assert.equal(q.showing.key, 'c');
  assert.equal(advance(q, T + 1, false).showing.key, 'c');
  q = finish(q, T + 100);
  assert.equal(advance(q, T + 100 + GAP - 1, false).showing, null);
  assert.equal(nextLook(q, T + 100), GAP);
  assert.equal(advance(q, T + 100 + GAP, false).showing.key, 'a');
});
test('events: the same thing is never taken twice, waiting, showing, shown or after a restart', () => {
  let q = take(emptyQueue(), ev('x', 'mate_done'), ev('x', 'mate_done'));
  assert.equal(q.waiting.length, 1);
  q = advance(q, T, false);
  assert.equal(admit(q, ev('x', 'mate_done'), T), q);
  q = JSON.parse(JSON.stringify(finish(q, T)));
  assert.equal(admit(q, ev('x', 'mate_done'), T + 5).waiting.length, 0);
});
test('events: while busy everything waits, and what got too old is dropped', () => {
  let q = take(emptyQueue(), ev('near', 'near'), ev('done', 'mate_done'));
  q = advance(q, T, true);
  assert.equal(q.showing, null);
  q = advance(q, T + specs.near.ttl + 1, false);
  assert.equal(q.showing.key, 'done');
  assert.equal(q.waiting.length, 0);
});
test('events: three or more pieces of news become one card, and none of them comes back', () => {
  let q = take(emptyQueue(), ...[1, 2, 3, 4, 5].map(i => ev('n' + i, 'mate_done', { at: T - 1000 + i, who: ['b'] })));
  q = advance(q, T, false);
  assert.equal(q.showing.kind, 'recap');
  assert.match(q.showing.title, /5개/);
  assert.equal(q.showing.lines.length, 5);
  assert.deepEqual(q.showing.who, ['b']);
  assert.equal(q.waiting.length, 0);
  for (const i of [1, 2, 3, 4, 5]) assert.ok(known(q, 'n' + i));
});
test('events: news that is still settling holds the rest of the news, and the next look comes when it is ready', () => {
  const q = take(emptyQueue(), ev('p', 'discover'), ev('n1', 'mate_new', { readyAt: T + 2500 }), ev('n2', 'mate_new', { readyAt: T + 2500 }));
  assert.equal(advance(q, T + 1500, false).showing, null);
  assert.equal(nextLook(q, T), 2500);
  assert.equal(advance(q, T + 2500, false).showing.kind, 'recap');
  assert.equal(advance(take(q, ev('a', 'arrive')), T, false).showing.key, 'a');
});
test('events: a better telling replaces the plain one; own celebrations are skipped', () => {
  let q = take(emptyQueue(), ev('new:q', 'mate_new', { readyAt: T + 2500 }));
  assert.equal(advance(q, T, false).showing, null);
  q = take(q, ev('yes:q', 'mate_accept', { covers: ['new:q'] }));
  assert.deepEqual(q.waiting.map(e => e.key), ['yes:q']);
  assert.equal(take(q, ev('new:q', 'mate_new')), q);
  q = skip(q, 'yes:q', T);
  assert.equal(q.waiting.length, 0);
  assert.equal(take(q, ev('yes:q', 'mate_accept')), q);
});
test('events: an interrupted one goes back in line, a far more important one takes over', () => {
  let q = advance(take(emptyQueue(), ev('d', 'mate_done')), T, false);
  assert.equal(overtaken(q, T + 2000), false);
  q = admit(q, ev('c', 'coop_done'), T + 100);
  assert.equal(overtaken(q, T + 500), false);
  assert.equal(overtaken(q, T + 2000), true);
  q = putBack(q, T + 2000);
  assert.deepEqual(q.waiting.map(e => e.key), ['c', 'd']);
  assert.equal(advance(q, T + 2000 + GAP, false).showing.key, 'c');
});
test('events: limits hold: gap per kind, length of the line, history', () => {
  let q = finish(advance(take(emptyQueue(), ev('n1', 'near')), T, false), T);
  assert.equal(admit(q, ev('n2', 'near'), T + 1000).waiting.length, 0);
  assert.equal(admit(q, ev('n2', 'near', { at: T + 61_000 }), T + 61_000).waiting.length, 1);
  q = emptyQueue();
  for (let i = 0; i < 50; i++) q = admit(q, ev('k' + i, 'mate_done'), T);
  assert.equal(q.waiting.length, MAX_WAITING);
  for (let i = 0; i < MAX_PLAYED + 20; i++) q = skip(q, 'p' + i, T + i);
  assert.equal(Object.keys(q.played).length, MAX_PLAYED);
  assert.ok(known(q, 'p' + (MAX_PLAYED + 19)));
});

// ---- What changed on the trip ----
const iso = s => new Date(T + s * 1000).toISOString();
const quest = (id, extra = {}) => ({ id, name: 'Q' + id, saved_id: null, status: 'NOT_STARTED', revision: 1, kind: 'SUB', activity: null, created_by: 'b', done_by: [], together: false, crew: ['a', 'b'], due: null, ...extra });
const base = (extra = {}) => ({ members: [{ user_id: 'a', nickname: '에이' }, { user_id: 'b', nickname: '비' }], places: [], quests: [], items: [], visits: [], experiences: [], photos: [], activity: [], radius: 100, ...extra });
const act = (id, action, s, user = 'b') => ({ id, action, user_id: user, created_at: iso(s) });
const ask = (extra = {}) => ({ me: 'a', phase: 'ACTIVE', today: '2026-12-29', now: T + 60_000, trip: { id: 't', name: '여행', start_date: '2026-12-28' }, own: () => false, ...extra });
const diff = (before, after, a = {}, phase = 'ACTIVE') => changes(look(before, phase), after, ask(a));

test('changes: the first look tells nothing old; the first day starts the trip once', () => {
  const data = base({ quests: [quest('1', { status: 'COMPLETED' })], activity: [act('x', 'record', 0)] });
  assert.deepEqual(changes(null, data, ask()), []);
  const start = changes(null, data, ask({ today: '2026-12-28' }));
  assert.deepEqual(start.map(e => e.key), ['start:t']);
  assert.deepEqual(diff(data, data, {}, 'PLANNING').map(e => e.kind), ['trip_start']);
  assert.deepEqual(diff(data, data, { phase: 'COMPLETED' }).map(e => e.kind), ['trip_end']);
  assert.deepEqual(diff(data, data), []);
});
test('changes: a mate joins, makes, starts and finishes quests; my own do nothing', () => {
  const two = base(), one = { ...two, members: [two.members[0]] };
  assert.deepEqual(diff(one, { ...two, activity: [act('j', 'join', 5)] }).map(e => e.key), ['join:b:j']);
  assert.deepEqual(diff(two, { ...two, quests: [quest('1')] }).map(e => e.kind), ['mate_new']);
  const surprise = diff(two, { ...two, quests: [quest('1', { activity: SURPRISE })] });
  assert.equal(surprise[0].kind, 'mate_accept');
  assert.match(surprise[0].title, /비님이 돌발 퀘스트를 수락/);
  assert.deepEqual(diff(two, { ...two, quests: [quest('1', { created_by: 'a' })] }), []);
  const had = { ...two, quests: [quest('1')] };
  const done = { ...two, quests: [quest('1', { status: 'COMPLETED', revision: 3, done_by: ['b'] })], activity: [act('r', 'record', 3), act('s', 'quest_status', 5)] };
  assert.deepEqual(diff(had, done).map(e => e.key), ['done:1:3']);
  assert.deepEqual(diff(had, done, { own: k => k === 'quest_status:1:COMPLETED' }).filter(e => e.kind === 'mate_done'), []);
  const mineElsewhere = { ...two, quests: [quest('1', { status: 'COMPLETED', done_by: ['a'] })], activity: [act('s', 'quest_status', 5, 'a')] };
  assert.deepEqual(diff(had, mineElsewhere), []);
});
test('changes: a together quest: a part first, then one moment for everyone, not for who finished it here', () => {
  const had = base({ quests: [quest('1', { together: true, status: 'IN_PROGRESS' })] });
  const part = base({ quests: [quest('1', { together: true, status: 'IN_PROGRESS', done_by: ['b'], revision: 2 })], activity: [act('d', 'quest_done', 4)] });
  const [e] = diff(had, part);
  assert.equal(e.kind, 'mate_part');
  assert.match(e.body, /이제 나만/);
  const both = base({ quests: [quest('1', { together: true, status: 'COMPLETED', done_by: ['b', 'a'], revision: 3 })], activity: [act('d', 'quest_done', 4)] });
  const a = diff(part, both), b = diff(part, both, { me: 'b' });
  assert.deepEqual(a.map(x => x.key), ['coop:1:3']);
  assert.deepEqual(a[0].who, ['a', 'b']);
  assert.equal(b[0].key, a[0].key);
  assert.deepEqual(diff(part, both, { own: k => k === 'coop:1' }), []);
  // Offline through both steps: only the ending is told.
  assert.deepEqual(diff(had, both).map(x => x.kind), ['coop_done']);
  // A quest between two others is not my celebration.
  const three = both => base({ members: [...base().members, { user_id: 'c', nickname: '씨' }], quests: [quest('1', { together: true, crew: ['b', 'c'], status: both ? 'COMPLETED' : 'IN_PROGRESS', done_by: both ? ['b', 'c'] : ['b'], revision: 3 })] });
  assert.deepEqual(diff(three(false), three(true)).map(x => x.kind), ['mate_done']);
});
test('changes: mates\' places, records and visits; waiting quests stay silent; missed ones are caught up', () => {
  const p = { id: 'p', name: '도톤보리', label: null, category: 'sight', lat: 34.6, lng: 135.5, favorite: false, created_by: 'b' };
  const [place] = diff(base(), base({ places: [p], activity: [act('s', 'spot', 2)] }));
  assert.equal(place.kind, 'discover');
  assert.deepEqual(place.point, [135.5, 34.6]);
  assert.deepEqual(diff(base(), base({ places: [{ ...p, created_by: 'a' }] })), []);
  assert.deepEqual(diff(base(), base({ quests: [quest('w', { waiting: true })] })), []);
  const notes = diff(base({ places: [p] }), base({ places: [p], activity: [act('v2', 'visit', 9), act('v1', 'visit', 3), act('mine', 'record', 9, 'a')], visits: [{ user_id: 'b', saved_id: 'p', created_at: iso(9) }] }));
  assert.deepEqual(notes.map(e => [e.key, e.body]), [['act:v2', '도톤보리']]);
  const seen = JSON.parse(JSON.stringify(look(base(), 'ACTIVE')));
  const missed = changes(seen, base({ quests: [quest('1'), quest('2')], places: [p], activity: [act('s', 'spot', 2)] }), ask());
  assert.equal(missed.length, 3);
});

// ---- Surprise quests ----
const HERE = [135.5, 34.67];
const now = (extra = {}, data = {}) => ({ data: base(data), me: 'a', phase: 'ACTIVE', at: T, today: '2026-12-29', minutes: 12 * 60, dayOf: s => s.slice(0, 10), point: HERE, accuracy: 15, speed: 0.1, mates: [], busy: false, ...extra });
const lucky = () => 0;
const said = (idea, answer, ago, extra = {}) => ({ idea, answer, at: T - ago, day: '2026-12-29', ...extra });

test('surprise: keeps quiet when it should', () => {
  assert.equal(quiet(now(), []), null);
  for (const bad of [{ phase: 'PLANNING' }, { phase: 'COMPLETED' }, { minutes: 7 * 60 }, { minutes: 22 * 60 }, { speed: 6 }, { busy: true }]) {
    assert.ok(quiet(now(bad), []), JSON.stringify(bad));
    assert.equal(choose(now(bad), [], lucky), null);
  }
  const item = { day: '2026-12-29', starts: '12:30', minutes: 60, done: false };
  assert.equal(quiet(now({}, { items: [item] }), []), '곧 일정이 있음');
  assert.equal(quiet(now({}, { items: [{ ...item, starts: '15:00' }] }), []), null);
  assert.ok(quiet(now({}, { quests: [quest('1', { activity: SURPRISE, due: '2026-12-29' })] }), []));
  assert.equal(quiet(now({}, { quests: [quest('1', { activity: SURPRISE, due: '2026-12-28' })] }), []), null);
  assert.ok(quiet(now(), [said('food', 'no', LIMITS.afterNo - 1)]));
  assert.ok(quiet(now(), [said('food', 'none', LIMITS.afterSilence - 1)]));
  assert.equal(quiet(now(), [said('food', 'yes', LIMITS.gap)]), null);
  assert.ok(quiet(now(), [said('a', 'no', 9e7), said('b', 'no', 8e7)]));
});
test('surprise: rarely, a few a day, never the same idea twice a day', () => {
  assert.equal(choose(now(), [], () => 0.9), null);
  const first = choose(now(), [], lucky);
  assert.ok(first);
  const again = choose(now(), [said(first.idea, 'yes', LIMITS.gap)], lucky);
  assert.notEqual(again?.idea, first.idea);
  assert.equal(choose(now(), [1, 2, 3].map(i => said('i' + i, 'yes', LIMITS.gap * (4 - i))), lucky), null);
});
test('surprise: fits the moment, and never sends anyone anywhere', () => {
  const all = extra => ideas.filter(i => i.when(now(extra), Math.floor((extra.minutes ?? 720) / 60))).map(i => i.id);
  assert.ok(!all({}).includes('pair'));
  assert.ok(all({ mates: ['b'] }).includes('pair'));
  assert.ok(!all({ point: null }).some(i => i !== 'best'));
  assert.ok(!all({ accuracy: 300 }).includes('scenery'));
  assert.ok(!all({ minutes: 19 * 60, speed: 1 }).includes('alley'));
  assert.ok(all({ speed: 1 }).includes('alley'));
  const far = { id: 'far', name: '먼 곳', label: null, category: 'sight', lat: 35, lng: 135.5 }, here = { ...far, id: 'here', name: '여기', lat: HERE[1] };
  const visit = (id, at = iso(-3600)) => ({ saved_id: id, user_id: 'a', created_at: at, simulated: false });
  for (let hour = 8; hour < 22; hour++) for (let r = 0; r < 1; r += 0.05) {
    let n = 0;
    const offer = choose(now({ minutes: hour * 60, mates: ['b'], speed: r > 0.5 ? 1 : 0 }, { places: [far, here], visits: [visit('far'), visit('here')] }), [], () => n++ ? r : 0);
    assert.ok(!offer?.saved_id || offer.saved_id === 'here');
  }
});
test('surprise: a hidden quest is found once, by what we did anyway', () => {
  const p = i => ({ id: 'p' + i, name: 'P' + i, label: null, category: 'sight', lat: 34 + i, lng: 135 });
  const data = { places: [1, 2, 3].map(p), visits: [1, 2, 3].map(i => ({ saved_id: 'p' + i, user_id: 'a', created_at: iso(-60), simulated: false })) };
  const found = choose(now({}, data), [], () => 0.99);
  assert.deepEqual([found.hidden, found.idea, found.saved_id], [true, 'three', null]);
  assert.equal(choose(now({}, data), [said('three', 'yes', 9e7, { hidden: true, day: '2026-12-28' })], () => 0.99), null);
});

test('events: what can happen again plays again only after its time; a wrong GPS jump is taken back', () => {
  let q = finish(advance(take(emptyQueue(), ev('arrive:p', 'arrive', { again: 60_000 })), T, false), T);
  assert.equal(admit(q, ev('arrive:p', 'arrive', { again: 60_000, at: T + 30_000 }), T + 30_000), q);
  q = admit(q, ev('arrive:p', 'arrive', { again: 60_000, at: T + 61_000 }), T + 61_000);
  assert.equal(q.waiting.length, 1);
  assert.equal(drop(q, ['arrive:p']).waiting.length, 0);
  const at = (lat, s) => ({ lat, lng: 135, accuracy: 10, at: T + s * 1000 });
  assert.ok(wasError(at(34, 0), at(35, 1), at(34.0001, 3)));
  assert.ok(!wasError(at(34, 0), at(35, 1), at(35.0001, 3)));
});
test('changes: answers to my suggestions, also those given while I was away', () => {
  const p = (id, extra) => ({ id, from_user: 'a', to_user: 'b', status: 'accepted', quest_id: 'q', answered_at: iso(0), draft: { name: '라멘' }, ...extra });
  const list = answers([p('1'), p('2', { status: 'declined', quest_id: null }), p('3', { status: 'pending', answered_at: null }), p('4', { from_user: 'b', to_user: 'a' })], 'a', () => '비');
  assert.deepEqual(list.map(e => [e.key, e.covers?.[0]]), [['yes:1', 'new:q'], ['no:2', undefined]]);
});

test('events: closed the moment it appeared, it comes back; once seen it does not', () => {
  const q = advance(take(emptyQueue(), ev('start:t', 'trip_start')), T, false);
  assert.deepEqual([toKeep(q, T + 100).waiting.length, 'start:t' in toKeep(q, T + 100).played], [1, false]);
  assert.deepEqual([toKeep(q, T + 1600).waiting.length, 'start:t' in toKeep(q, T + 1600).played], [0, true]);
});
test('changes: the record that finished a quest is told with the quest', () => {
  const had = base({ quests: [quest('1', { status: 'IN_PROGRESS' })] }), wrote = { ...had, activity: [act('r', 'record', 1)] };
  let q = take(emptyQueue(), ...diff(had, wrote, { now: T }));
  assert.deepEqual(q.waiting.map(e => e.key), ['act:r']);
  q = take(q, ...diff(wrote, { ...wrote, quests: [quest('1', { status: 'COMPLETED', revision: 2, done_by: ['b'] })] }, { now: T }));
  assert.deepEqual(q.waiting.map(e => e.key), ['done:1:2']);
});

test('여기 어때? 답: 물어본 사람에게만, 사람마다 한 번', async () => {
  const { askAnswers } = await import('../src/features/events/changes.ts');
  const { askOf, waitingFor, namesOf } = await import('../src/features/world/asks.ts');
  const at = '2027-01-05T03:00:00Z';
  const ask = (id, saved_id, from_user, status, answers = []) => ({ id, saved_id, from_user, note: '', day: null, status, created_at: at, closed_at: null, answers });
  const asks = [ask('1', 'p', 'a', 'declined', [{ user_id: 'b', yes: false, created_at: at }]), ask('2', 'p', 'a', 'open', [{ user_id: 'c', yes: false, created_at: at }]), ask('3', 'q', 'b', 'open')];
  const told = askAnswers(asks, 'a', id => id, id => id);
  assert.deepEqual(told.map(e => e.key), ['ask:1:b:false', 'ask:2:c:false']);
  assert.deepEqual(askAnswers(asks, 'b', id => id, id => id), []);
  assert.equal(askOf(asks, 'p').id, '2'); assert.equal(askOf(asks, 'none'), undefined); assert.equal(askOf(null, 'p'), undefined);
  assert.deepEqual(waitingFor(asks, 'b').map(a => a.id), ['2']); assert.deepEqual(waitingFor(asks, 'c'), [asks[2]]); assert.deepEqual(waitingFor(null, 'a'), []);
  assert.equal(namesOf(['혜지']), '혜지님'); assert.equal(namesOf(['혜지', '민수']), '혜지님과 민수님'); assert.equal(namesOf(['a', 'b', 'c']), '메이트 3명');
});
