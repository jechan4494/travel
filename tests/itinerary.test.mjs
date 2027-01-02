import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bandOf, byTime, clash, dayProgress, destination, early, lateBy, move, nextBooked, numberedDay, remaining, shorterOrder, stopMarkers } from '../src/features/itinerary/order.ts';
import { choose, gridOf, hourOf } from '../src/features/world/nearby.ts';
import { applyChange } from '../src/features/trips/changes.ts';
import { queued } from '../src/services/queue.ts';
import { indexPins, visiblePins, zoomOf } from '../src/features/world/cluster.ts';

const item = (id, day, saved_id, done = false, starts = '10:00') => ({ id, day, saved_id, done, starts });
const D1 = '2027-01-16', D2 = '2027-01-17';

const four = () => ['a', 'b', 'c', 'd'].map((p, i) => item(String(i + 1), D1, p));
const set = (items, id, state) => items.map(i => i.id === id ? { ...i, state, done: state === 'done' } : i);
const nums = items => items.map(i => remaining(items).get(i.id) ?? (i.state === 'skipped' ? '-' : '✓')).join(' ');
test('what is left is numbered from 1 again after every clear, skip and undo', () => {
  let items = four();
  assert.equal(nums(items), '1 2 3 4');
  assert.equal(nums(set(items, '1', 'done')), '✓ 1 2 3', 'B');
  assert.equal(nums(set(items, '3', 'done')), '1 2 ✓ 3', 'C: out of order');
  assert.equal(nums(set(set(items, '1', 'done'), '1', 'open')), '1 2 3 4', 'D: back to its own place');
  items = set(items, '2', 'skipped');
  assert.equal(nums(items), '1 - 2 3', 'E');
  assert.deepEqual(dayProgress(items, D1), { total: 4, done: 0, skipped: 1, left: 3 });
  for (const id of ['1', '3', '4']) items = set(items, id, 'done');
  assert.equal(remaining(items).size, 0, 'M'); assert.equal(destination(items, D1), null);
});
test('each day counts on its own, and a filter hides without renumbering', () => {
  const items = [item('1', D1, 'a', false, '09:00'), item('2', D1, 'b', false, '12:00'), item('3', D1, 'c', false, '15:00'), item('4', D2, 'd', false, null), item('5', D2, 'e', false, '19:00')];
  assert.equal(nums(items), '1 2 3 1 2');
  const noon = stopMarkers(items, D1, 'afternoon');
  assert.deepEqual([...noon].map(([p, m]) => [p, m.order]), [['c', 3]], 'L');
  const all = stopMarkers(items, null);
  assert.deepEqual([...all.values()].map(m => m.day + m.order), [D1 + 1, D1 + 2, D1 + 3, D2 + 1, D2 + 2]);
  assert.deepEqual([bandOf('10:59'), bandOf('11:00'), bandOf('14:00'), bandOf('18:00'), bandOf(null)], ['morning', 'lunch', 'afternoon', 'evening', 'none']);
});
test('where I head is my own choice while it is ahead of me, and choosing renumbers nothing', () => {
  const items = four(), marks = stopMarkers(items, D1, 'all', '3');
  assert.equal(destination(items, D1, '3').id, '3'); assert.equal(marks.get('c').next, true); assert.equal(marks.get('c').order, 3); assert.equal(marks.get('a').next, false);
  assert.equal(destination(set(items, '3', 'done'), D1, '3').id, '1');
});
test('the same place twice on a day is one marker for two visits of their own', () => {
  const items = [item('1', D1, 'cafe', true), item('2', D1, 'b'), item('3', D1, 'cafe')], mark = stopMarkers(items, D1).get('cafe');
  assert.deepEqual([mark.item, mark.state, mark.order, mark.more], ['3', 'open', 2, 1]);
  assert.equal(stopMarkers(set(items, '3', 'done'), D1).get('cafe').state, 'done');
});
test('late stops and bookings are pointed out, never finished or moved', () => {
  const at = (id, starts, more = {}) => ({ ...item(id, D1, id, false, starts), minutes: 60, fixed: false, ...more });
  const items = [at('1', '12:00', { minutes: 90 }), at('2', '14:00', { fixed: true }), at('3', null)];
  assert.equal(lateBy(items[0], D1, '12:40'), 40); assert.equal(lateBy(items[0], D2, '12:40'), 0); assert.equal(lateBy({ ...items[0], done: true, state: 'done' }, D1, '12:40'), 0); assert.equal(lateBy(items[2], D1, '23:00'), 0);
  assert.equal(nextBooked(items, D1, '13:00').minutes, 60);
  assert.equal(clash(items, D1, '12:20', items[0]), null);
  assert.deepEqual([clash(items, D1, '13:00', items[0]).booked.id, clash(items, D1, '13:00', items[0]).over], ['2', 30]);
  assert.equal(clash(items, D1, '13:00', items[1]), null);
  assert.deepEqual(byTime([at('a', '15:00'), at('b', null), at('c', '09:00')]).map(i => i.id), ['c', 'a', 'b']);
});
test('offline: what I did last with a stop is what waits, and the numbers follow at once', () => {
  const cmd = (operation, payload, request_id) => ({ operation, payload, request_id });
  const first = cmd('stop', { id: '1', status: 'done' }, 'r1'), undo = cmd('stop', { id: '1', status: 'open' }, 'r2'), other = cmd('stop', { id: '2', status: 'done' }, 'r3');
  const quest = cmd('quest_done', { id: '1' }, 'r4');
  assert.deepEqual(queued(queued([first], other), undo).map(c => c.request_id), ['r3', 'r2']);
  assert.deepEqual(queued([quest], cmd('quest_done', { id: '1' }, 'r5')).map(c => c.request_id), ['r4']);
  assert.equal(queued([first], quest).length, 2, 'a stop and a quest never replace each other');
  const data = { items: four(), quests: [], places: [], mine: { style: null, current: '1', days: {} } };
  const now = applyChange(data, first, 'me');
  assert.equal(nums(now.items), '✓ 1 2 3'); assert.equal(now.mine.current, null); assert.equal(nums(data.items), '1 2 3 4');
  const day = applyChange(data, cmd('mine', { day: D1, mark: 'started' }, 'r6'), 'me').mine.days[D1];
  assert.deepEqual(day, { briefed: true, started: true, ended: false });
});
test('what is offered nearby fits the hour, is near, and leaves the plan alone', () => {
  const spot = (name, category, km, ref = 'osm:N:' + name) => ({ name, category, lat: 34.67, lng: 135.5 + km * 0.0109, osm_ref: ref });
  const found = [spot('1', 'food', 2), spot('2', 'food', 1), spot('3', 'cafe', 0.5), spot('4', 'sight', 0.2), spot('5', 'food', 0.1), spot('5b', 'shop', 0.1), spot('2', 'food', 1)];
  const out = choose(found, [135.5, 34.67], 'lunch', new Set(['osm:N:5']), new Set(['osm:N:4']));
  assert.deepEqual(out.map(p => p.name), ['2', '3', '1', '5'], 'new ones first, been there last, planned and off-hour kinds left out');
  assert.deepEqual(choose(found, [135.5, 34.67], 'lunch', new Set(), new Set(), 2, 1).length, 2);
  assert.deepEqual(gridOf([135.50012, 34.66901]), gridOf([135.5009, 34.6685])); assert.equal(hourOf('13:59'), 'lunch');
});
test('the day on the map', () => {
  const items = [item('1', D1, 'a', true), item('4', D2, 'c')];
  assert.equal(numberedDay(items, '2026-12-29'), D1, 'before the trip: the first planned day');
  assert.equal(numberedDay(items, D2), D2);
  assert.equal(numberedDay(items, D2, D1), D1, 'the day being looked at wins');
  assert.equal(numberedDay([], D2), null);
});
test('a stop earlier than the one before it is pointed out', () => {
  assert.deepEqual([...early([item('1', D1, 'a', false, '10:00'), item('2', D1, 'b', false, '09:00'), item('3', D1, 'c', false, '12:00')])], ['2']);
});
const at = (id, km, fixed = false) => ({ id, point: [135.5 + km * 0.0109, 34.67], fixed });
test('the shorter way keeps the first stop and booked ones where they are', () => {
  const plan = shorterOrder([at('a', 0), at('d', 3), at('b', 1), at('c', 2)]);
  assert.deepEqual(plan.ids, ['a', 'b', 'c', 'd']);
  assert.ok(plan.after < plan.before);
  const booked = shorterOrder([at('a', 0), at('d', 9, true), at('c', 6), at('b', 1), at('e', 3)]);
  assert.equal(booked.ids[1], 'd'); assert.equal(booked.ids[0], 'a');
  assert.deepEqual([...booked.ids].sort(), ['a', 'b', 'c', 'd', 'e']);
});
test('nothing is suggested without points, for two stops or for a small gain', () => {
  assert.equal(shorterOrder([at('a', 0), { id: 'x', point: null, fixed: false }, at('b', 1)]), null);
  assert.equal(shorterOrder([at('a', 0), at('b', 1)]), null);
  assert.equal(shorterOrder([at('a', 0), at('b', 1), at('c', 2)]), null);
});
test('move keeps every stop', () => { assert.deepEqual(move(['a', 'b', 'c'], 0, 2), ['b', 'c', 'a']); assert.deepEqual(move(['a'], 3, 0), ['a']); });

const place = (id, lng, lat, extra = {}) => ({ id, name: id, category: 'food', lat, lng, visited: false, quests: 0, done: 0, favorite: false, photo: null, art: '', ...extra });
const region = delta => ({ latitude: 34.67, longitude: 135.5, latitudeDelta: delta, longitudeDelta: delta });
test('close pins group when far and open when near; the chosen one and the 묵을곳 stay on their own', () => {
  const places = [place('a', 135.5, 34.67), place('b', 135.5004, 34.67), place('c', 135.5008, 34.67), place('far', 140, 38), place('home', 135.5002, 34.67, { stay: true })];
  const pins = indexPins(places, 'c'), far = visiblePins(pins, region(0.2), 390), near = visiblePins(pins, region(0.004), 390);
  assert.deepEqual(far.bubbles.map(b => b.count), [2]);
  assert.deepEqual(far.pins.map(p => p.id).sort(), ['c', 'home'], 'and nothing far outside the screen');
  assert.ok(far.bubbles[0].zoom > zoomOf(region(0.2), 390));
  assert.deepEqual(near.pins.map(p => p.id).sort(), ['a', 'b', 'c', 'home']);
  assert.equal(near.bubbles.length, 0);
});
