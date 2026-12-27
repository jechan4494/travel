import assert from 'node:assert/strict';
import { test } from 'node:test';
import { firstStep, guideFor, openNights, openRange } from '../src/features/world/guide.ts';
import { fromReverse, nameOfPoint, savedMatch, tileRef, withoutBranch } from '../src/features/world/places.ts';
import { knownCity } from '../src/features/world/cities.ts';

const none = { stays: 0, quests: 0 };
test('a new trip asks for the 묵을곳 first, a day trip goes straight to the first quest', () => {
  assert.equal(guideFor(firstStep('2027-01-16', '2027-01-19'), none), 'stay');
  assert.equal(guideFor(firstStep('2027-01-16', '2027-01-16'), none), 'first');
});
test('nothing already done, finished or never started is asked for', () => {
  assert.equal(guideFor('stay', { stays: 1, quests: 0 }), 'first');
  assert.equal(guideFor('stay', { stays: 1, quests: 2 }), null);
  for (const step of ['pick', 'done', undefined]) assert.equal(guideFor(step, none), null);
});
test('open nights follow the stays of each date', () => {
  const [a, b] = ['2027-01-16', '2027-01-19'];
  assert.deepEqual(openNights(a, b, []), ['2027-01-16', '2027-01-17', '2027-01-18']);
  const first = { check_in: a, check_out: '2027-01-17' };
  assert.deepEqual(openNights(a, b, [first]), ['2027-01-17', '2027-01-18']);
  assert.deepEqual(openRange(a, b, [first]), { from: '2027-01-17', to: b });
  assert.deepEqual(openRange(a, b, [{ check_in: '2027-01-17', check_out: '2027-01-18' }]), { from: a, to: '2027-01-17' });
  assert.deepEqual(openNights(a, b, [{ check_in: null, check_out: null }]), []);
  assert.equal(openRange(a, a, []), null);
});
test('a place tapped on the map and the same place found by searching are one', () => {
  assert.equal(tileRef(35075456141, '도톤보리 글리코 사인', 34.66, 135.5), 'osm:N:3507545614');
  const saved = [{ id: 'x', osm_ref: 'tile:35075456141' }, { id: 'y', osm_ref: null }];
  assert.equal(savedMatch(saved, { osm_ref: 'osm:N:3507545614' })?.id, 'x');
  assert.equal(savedMatch(saved, { osm_ref: null }), undefined);
});
test('a tapped point takes the name of what stands there, never of a line or a street', () => {
  const at = (name, osm_key, osm_value, lng = 135.5) => fromReverse({ geometry: { coordinates: [lng, 34.66] }, properties: { name, osm_key, osm_value, street: '本通', city: '大阪市' } });
  assert.equal(nameOfPoint([at('2호선', 'route', 'subway'), at('本通', 'highway', 'residential')], 34.66, 135.5, false).name, '');
  assert.equal(nameOfPoint([at('Cafe', 'amenity', 'cafe'), at('Hotel', 'tourism', 'hotel', 135.5001)], 34.66, 135.5, true).name, 'Hotel');
  assert.equal(nameOfPoint([at('Far', 'amenity', 'cafe', 135.51)], 34.66, 135.5, false).name, '');
});
test('a branch name is dropped only when there is one', () => {
  assert.equal(withoutBranch('빅카메라 난바점'), '빅카메라');
  assert.equal(withoutBranch('빅카메라'), null);
});
test('offered cities open in the right place without a network', () => {
  const [lng, lat] = knownCity('오사카');
  assert.ok(Math.abs(lng - 135.5) < 0.05 && Math.abs(lat - 34.67) < 0.05);
  assert.equal(knownCity('우리 동네'), null);
});
