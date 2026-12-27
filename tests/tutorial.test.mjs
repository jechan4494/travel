import assert from 'node:assert/strict';
import { test } from 'node:test';
import { END, backward, begin, canGoBack, close, dueGuide, emptyBook, forward, open, progress, reviewing, sceneOf, settle, startsWithTrip, toBook } from '../src/features/tutorial/engine.ts';
import { arriving, basics, guides } from '../src/features/tutorial/guides.ts';
import { ARROW, bubbleAt, holeOf, placeOf } from '../src/features/tutorial/layout.ts';

const fresh = { map: true, home: true, tab: 'map', panel: 'home', placed: false, results: false, picking: null, nights: 1, staysKept: true, stays: 0,
  places: 0, quests: 0, going: false, owner: true, mates: 0, code: false, phase: 'PLANNING', gps: false, practised: false, solo: false, page: '' };
const at = (run, facts) => sceneOf(basics, run, facts);
const from = (step, extra = {}) => ({ trip: 't', status: 'running', step, page: 0, reached: step, ...extra });

test('a new trip with nights goes through every step in order, each passed by its real result', () => {
  let run = begin(basics, 't'), f = { ...fresh };
  assert.equal(settle(basics, run, f), run);
  run = forward(basics, run, f); assert.equal(run.step, 'stay');
  f = { ...f, stays: 1 }; run = settle(basics, run, f); assert.equal(run.step, 'place');
  f = { ...f, home: false, panel: 'place', placed: true }; run = settle(basics, run, f); assert.equal(run.step, 'go');
  f = { ...f, home: true, panel: 'home', placed: false, places: 1, going: true }; run = settle(basics, run, f); assert.equal(run.step, 'quest');
  f = { ...f, quests: 1 }; run = settle(basics, run, f); assert.equal(run.step, 'finish');
  assert.equal(at(run, f).ready, false); assert.equal(at(run, { ...f, practised: true }).ready, true);
  run = forward(basics, run, f); assert.equal(run.step, 'invite');
  run = forward(basics, run, f); assert.deepEqual([run.step, run.page], ['share', 0]);
  run = forward(basics, run, f); assert.deepEqual([run.step, run.page], ['share', 1]);
  assert.equal(forward(basics, run, f).step, END);
});
test('opening a form or pressing a button does not pass a step: only the saved result does', () => {
  for (const [step, f] of [['stay', { panel: 'stay', placed: true }], ['go', { panel: 'place', placed: true }], ['quest', { panel: 'quest-quick' }]]) {
    const run = from(step); assert.equal(settle(basics, run, { ...fresh, home: false, ...f }), run, step);
  }
});
test('a day trip and a server without 묵을곳 have no 묵을곳 step', () => {
  for (const f of [{ ...fresh, nights: 0 }, { ...fresh, staysKept: false }]) {
    assert.equal(forward(basics, begin(basics, 't'), f).step, 'place');
    assert.deepEqual(progress(basics, begin(basics, 't'), f), { at: 1, total: 7 });
  }
  assert.equal(progress(basics, begin(basics, 't'), fresh).total, 8);
});
test('what is already done is not asked for again', () => {
  const f = { ...fresh, stays: 1, places: 2, going: true, quests: 3, mates: 1 };
  assert.equal(forward(basics, begin(basics, 't'), f).step, 'finish');
  assert.equal(forward(basics, from('finish'), f).step, 'share');
});
test('travelling alone skips inviting and location sharing; a guest of a trip is not asked to invite', () => {
  const alone = { ...fresh, solo: true };
  const run = forward(basics, { ...from('invite'), solo: true }, alone, true);
  assert.equal(run.step, 'share'); assert.deepEqual(basics.steps.at(-1).pages(alone), ['look']);
  assert.equal(forward(basics, run, alone).step, END);
  assert.equal(forward(basics, from('finish'), { ...fresh, owner: false }).step, 'share');
});
test('이전 shows a finished step again without asking for it, and 다음 returns', () => {
  const f = { ...fresh, stays: 1, places: 1, going: true };
  const back = backward(basics, from('quest'), f);
  assert.equal(back.step, 'go'); assert.ok(reviewing(basics, back)); assert.equal(settle(basics, back, f), back); assert.ok(at(back, f).ready);
  const again = forward(basics, back, f); assert.equal(again.step, 'quest'); assert.equal(at(again, f).ready, false);
  assert.equal(canGoBack(basics, begin(basics, 't'), f), false);
});
test('a second look from settings shows every step, also ones done long ago', () => {
  const f = { ...fresh, stays: 1, places: 2, going: true, quests: 3 };
  let run = begin(basics, 't', true); const seen = [];
  for (let i = 0; i < 20 && run.step !== END; i++) { run = settle(basics, run, f); if (seen.at(-1) !== run.step) seen.push(run.step); assert.ok(at(run, f).ready); run = forward(basics, run, f); }
  assert.deepEqual(seen, basics.steps.map(s => s.id));
});
test('건너뛰기 passes every step without anything being done', () => {
  let run = begin(basics, 't'), n = 0;
  while (run.step !== END && n++ < 20) run = forward(basics, run, { ...fresh, map: false }, true);
  assert.equal(run.step, END); assert.equal(n, 8);
});
test('every situation has something to say, and only plain presses wait for a control', () => {
  const panels = ['home', 'search', 'place', 'stay', 'quest-quick', 'quest-edit', 'quest', 'record', 'trip', 'me', 'friends', 'quests'];
  for (const guide of guides) for (const s of guide.steps) for (const panel of panels) for (const tab of ['map', 'trip', 'me']) for (const home of [true, false])
    for (const picking of [null, 'stay', 'quest']) for (const page of ['', 'where', 'look']) for (const map of [true, false])
      assert.ok(sceneOf(guide, { ...from(s.id) }, { ...fresh, panel, tab, home, picking, page, map })?.scene.say, s.id);
});
test('the first own trip starts it; not with earlier trips, not once finished or closed; an invited trip does not count', () => {
  assert.ok(startsWithTrip(emptyBook, 'basics', [], 'me'));
  assert.ok(startsWithTrip(emptyBook, 'basics', [{ owner_id: 'friend' }], 'me'));
  assert.ok(!startsWithTrip(emptyBook, 'basics', [{ owner_id: 'me' }], 'me'));
  const book = open(emptyBook, 'basics', begin(basics, 't'));
  assert.ok(startsWithTrip(book, 'basics', [], 'me'), 'the trip was deleted half-way: the next first trip starts afresh');
  for (const status of ['paused', 'done']) assert.ok(!startsWithTrip(close(book, status, false), 'basics', [], 'me'));
});
test('closing keeps the place; a finished guide stays finished when a second look is cut short', () => {
  const book = close(open(emptyBook, 'basics', from('quest')), 'paused', false);
  assert.equal(book.active, null); assert.deepEqual([book.runs.basics.status, book.runs.basics.step], ['paused', 'quest']);
  assert.equal(close(open(emptyBook, 'basics', begin(basics, 't', true)), 'paused', true).runs.basics.status, 'done');
});
test('progress survives a round trip to the device; damaged or renamed content starts over instead of failing', () => {
  const book = open(emptyBook, 'basics', from('quest'));
  assert.deepEqual(toBook(JSON.parse(JSON.stringify(book))), book);
  for (const bad of [undefined, null, 'x', {}, { v: 9 }, { v: 1 }]) assert.deepEqual(toBook(bad), emptyBook);
  assert.equal(settle(basics, from('old-step'), fresh).step, 'map');
});
test('a guide for its moment: only after the basics, only on an active trip, only once, never for people who did not take part', () => {
  const active = { ...fresh, phase: 'ACTIVE', quests: 1 };
  assert.equal(dueGuide(guides, emptyBook, active), null);
  const done = close(open(emptyBook, 'basics', from(END)), 'done', true);
  assert.equal(dueGuide(guides, done, active), arriving);
  assert.equal(dueGuide(guides, done, { ...active, phase: 'PLANNING' }), null);
  assert.equal(dueGuide(guides, close(open(done, 'arriving', from('gps')), 'paused', false), active), null);
});
test('no spotlight for a control that is off screen, hidden or not there', () => {
  const frame = { x: 0, y: 300, width: 390, height: 400 }, button = { x: 20, y: 400, width: 350, height: 50 };
  assert.equal(placeOf(button, frame), 'here'); assert.equal(placeOf(null, frame), 'gone'); assert.equal(placeOf({ ...button, width: 0 }, frame), 'gone');
  assert.equal(placeOf({ ...button, y: 680 }, frame), 'below'); assert.equal(placeOf({ ...button, y: 260 }, frame), 'above'); assert.equal(placeOf({ ...button, x: 500 }, frame), 'gone');
});
test('over a half-open sheet the bubble speaks from the map, so the form stays readable; over a full one it stays beside the control', () => {
  const area = { width: 390, height: 844, top: 8, bottom: 776 }, hole = { x: 12, y: 690, width: 300, height: 60 };
  assert.equal(bubbleAt(hole, 140, area, 380).top, 232);
  assert.equal(bubbleAt(hole, 140, area, 20).top, 690 - ARROW - 140);
});
test('the bubble never covers the control, down to a 320×480 screen', () => {
  for (const [width, height] of [[320, 480], [320, 568], [390, 844], [820, 1180], [1280, 720]]) for (const tall of [110, 150])
    for (let y = 10; y + 50 < height; y += 7) {
      const hole = holeOf({ x: 20, y, width: 120, height: 50 }, { x: 0, y: 0, width, height });
      const spot = bubbleAt(hole, tall, { width, height, top: 8, bottom: height - 8 });
      assert.ok(spot.side && (spot.top >= hole.y + hole.height + ARROW || spot.top + tall <= hole.y - ARROW), `${height} ${y}`);
      assert.ok(spot.top >= 8 && spot.top + tall <= height - 8);
    }
});
