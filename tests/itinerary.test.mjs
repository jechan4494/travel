import assert from 'node:assert/strict';
import { test } from 'node:test';
import { early, move, numberedDay, shorterOrder, stopNumbers } from '../src/features/itinerary/order.ts';
import { indexPins, visiblePins, zoomOf } from '../src/features/world/cluster.ts';

const item = (id, day, saved_id, done = false, starts = '10:00') => ({ id, day, saved_id, done, starts });
const D1 = '2027-01-16', D2 = '2027-01-17';

test('numbers follow the order of one day and a second visit shows the one still ahead', () => {
  const items = [item('1', D1, 'a', true), item('2', D1, 'b'), item('3', D1, 'a'), item('4', D2, 'c'), item('5', D1, 'b', true)];
  assert.deepEqual([...stopNumbers(items, D1)], [['a', 3], ['b', 2]]);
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
