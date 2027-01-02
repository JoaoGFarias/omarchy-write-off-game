import { test, assert } from '../testlib/soft.js';
import * as S from '../src/story.js';
import { EVENTS } from '../src/league.js';

const file = more => ({ ...S.newFile(), ...more });
test('a form before and after each race, in order, then two endings', () => {
  assert.equal(S.LAST, EVENTS.length - 1);
  assert.equal(S.CHOICE, 'a7');
  assert.deepEqual(S.ENDINGS, ['money', 'stamp']);
  assert.deepEqual(S.FORMS, [
    'b0',
    'a0',
    'b1',
    'a1',
    'b2',
    'a2',
    'b3',
    'a3',
    'b4',
    'a4',
    'b5',
    'a5',
    'b6',
    'a6',
    'b7',
    'a7',
    'money',
    'stamp',
  ]);
  assert.deepEqual(S.newFile(), { read: [], due: [], ending: null });
});

test('what Space does after a race: the next one, the claims file, or the same race again', () => {
  const due = file({ due: ['a6', 'a7'] });
  const none = file({ read: ['a7'] });
  const early = file({ due: ['a6'] });
  assert.equal(S.spaceDoes(due, { first: true, last: false }), 'nextRace');
  assert.equal(S.spaceDoes(early, { first: true, last: false }), 'nextRace');
  assert.equal(S.spaceDoes(due, { first: false, last: true }), 'toFile');
  assert.equal(S.spaceDoes(none, { first: false, last: true }), 'again');
  assert.equal(S.spaceDoes(early, { first: false, last: true }), 'again');
  assert.equal(S.spaceDoes(due, { first: false, last: false }), 'again');
});

test('a new career reads one form before the first race, and none the second time', () => {
  const f = file();
  assert.deepEqual(S.waiting(f, 0), ['b0']);
  S.markRead(f, 'b0');
  assert.deepEqual(S.waiting(f, 0), []);
  S.markRead(f, 'b0');
  assert.deepEqual(f.read, ['b0']);
});

test("after a win comes that race's form, then the one for the next race", () => {
  const f = file({ read: ['b0'] });
  S.turnIn(f, 0);
  S.turnIn(f, 0);
  assert.deepEqual(f.due, ['a0']);
  assert.deepEqual(S.waiting(f, 1), ['a0', 'b1']);
  S.markRead(f, 'a0');
  assert.deepEqual([f.due, f.read], [[], ['b0', 'a0']]);
  S.turnIn(f, 0);
  assert.deepEqual(f.due, []);
  assert.deepEqual(S.waiting(f, 1), ['b1']);
  S.turnIn(f, 1);
  S.turnIn(f, 2);
  S.markRead(f, 'a1');
  assert.deepEqual(f.due, ['a2']);
});

test('a career from before the story is told who you are, then goes on where it was', () => {
  const f = file();
  assert.deepEqual(S.waiting(f, 4), ['b0', 'b4']);
  S.turnIn(f, 4);
  assert.deepEqual(S.waiting(f, 5), ['a4', 'b0', 'b5']);
});

test('the choice waits until it is made, and can be made again', () => {
  const f = file();
  assert.equal(S.undecided(f), false);
  S.turnIn(f, 7);
  assert.equal(S.undecided(f), true);
  S.markRead(f, 'a7');
  assert.equal(S.undecided(f), true);
  S.sign(f, 'money');
  assert.equal(f.ending, 'money');
  assert.equal(S.undecided(f), false);
  S.sign(f, 'stamp');
  assert.equal(f.ending, 'stamp');
  assert.deepEqual(S.waiting(f, 7), ['b0', 'b7']);
});

test('the drawer holds what was reached, and one ending at most', () => {
  assert.deepEqual(S.drawer(file(), 1), ['b0']);
  assert.deepEqual(S.drawer(file(), 3), ['b0', 'a0', 'b1', 'a1', 'b2']);
  assert.deepEqual(S.drawer(file({ due: ['a2'] }), 3).at(-1), 'a2');
  const all = file({ read: ['a7', 'money', 'stamp'] });
  assert.equal(S.drawer(all, 8).length, 16);
  all.ending = 'stamp';
  assert.deepEqual(S.drawer(all, 8).slice(-3), ['b7', 'a7', 'stamp']);
  assert.deepEqual(S.drawer(file({ read: ['b0', 'a7'] }), 8).slice(-1), ['a7']);
  assert.equal(S.drawer(file(), 8).includes('a7'), false);
});

test('a saved file keeps what is known and drops the rest', () => {
  for (const bad of [undefined, null, 7, 'x', {}, { read: 'b0', due: 3, ending: 'both' }]) assert.deepEqual(S.fileOf(bad), S.newFile());
  assert.deepEqual(S.fileOf({ read: ['a0', 'b0', 'b0', 'zz'], due: ['a0', 'a1', 'b3', 'money', 'a9'], ending: 'money' }), {
    read: ['b0', 'a0'],
    due: ['a1'],
    ending: 'money',
  });
  assert.equal(S.fileOf({ ending: 'stamp' }).ending, 'stamp');
});
