import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCity, onward } from '../src/shared/city.js';
import { CARS } from '../src/motor.js';
import * as L from '../src/league.js';
import { lap } from '../src/race.js';

const race = (over, credits, more) => ({ over, credits, ...more });
test('eight races, each with five known rivals, more work and a bigger prize than the last', () => {
  assert.equal(L.EVENTS.length, 8);
  L.EVENTS.forEach((e, n) => {
    assert.equal(new Set(e.rivals).size, 5);
    for (const id of e.rivals) assert.ok(CARS[L.DRIVERS[id].kind], id);
    if (n) {
      assert.ok(
        e.prize > L.EVENTS[n - 1].prize &&
          e.skill > L.EVENTS[n - 1].skill &&
          e.people >= L.EVENTS[n - 1].people &&
          e.clock <= L.EVENTS[n - 1].clock,
      );
    }
    const city = buildCity(e.seed);
    const path = lap(city, e.corners);
    assert.ok(path.length >= 8, e.id);
    assert.ok(e.laps >= 4);
    path.forEach((at, k) =>
      assert.ok(
        [0, 1, 2, 3].some(way => onward(city, at, way) === path[(k + 1) % path.length]),
        `${e.id}: a street leads on from ${k}`,
      ),
    );
  });
  assert.equal(new Set(L.EVENTS.map(e => e.seed)).size, 8);
});

test('parts cost more each time, and no more than you have', () => {
  const c = L.newCareer();
  assert.deepEqual(c, {
    credits: 600,
    parts: { engine: 0, armour: 0, ram: 0 },
    open: 1,
    at: 0,
    grade: 1,
    blood: 0,
    file: { read: [], due: [], ending: null },
  });
  assert.equal(L.buy(c, 'engine'), false);
  assert.equal(c.parts.engine, 0);
  c.credits = 5500;
  assert.equal(L.buy(c, 'engine'), true);
  assert.equal(L.buy(c, 'engine'), true);
  assert.deepEqual([c.credits, c.parts.engine, c.parts.ram], [0, 2, 0]);
  assert.equal(L.priceOf(c, 'engine'), 8000);
  c.credits = 1e6;
  while (L.buy(c, 'ram'));
  assert.deepEqual([c.parts.ram, c.credits, L.priceOf(c, 'ram')], [4, 1e6 - 28500, null]);
});

test('you choose among the races that are open', () => {
  const c = L.newCareer();
  L.choose(c, 1);
  assert.equal(c.at, 0);
  c.open = 3;
  L.choose(c, -1);
  assert.equal(c.at, 2);
  L.choose(c, 1);
  assert.equal(c.at, 0);
  L.choose(c, 1);
  assert.equal(c.at, 1);
  const e = L.entry(c);
  assert.equal(e.id, 'docks');
  assert.deepEqual(e.rivals[0], L.DRIVERS.duke);
  assert.equal(typeof L.EVENTS[1].rivals[0], 'string');
});

test('a win pays by place, opens the next race and moves on to it', () => {
  const c = L.newCareer();
  assert.deepEqual(L.settle(c, race({ won: true, how: 'laps', place: 2 }, 1000)), { prize: 1400, first: true, last: false, brought: 1800 });
  assert.deepEqual([c.credits, c.open, c.at], [2400, 2, 1]);
  c.at = 0;
  assert.deepEqual(L.settle(c, race({ won: true, how: 'streets', place: 6 }, 2400)), {
    prize: 3000,
    first: false,
    last: false,
    brought: 3000,
  });
  assert.deepEqual([c.open, c.at], [2, 0]);
  for (const [place, prize] of [
    [1, 2000],
    [3, 1000],
    [4, 700],
    [5, 500],
    [6, 400],
  ])
    assert.equal(L.settle(c, race({ won: true, how: 'laps', place }, 0)).prize, prize);
});

test('the last race makes you champion, and opens nothing', () => {
  const c = { ...L.newCareer(), open: 8, at: 7 };
  const got = L.settle(c, race({ won: true, how: 'rivals', place: 1 }, 600));
  assert.deepEqual([got.prize, got.first, got.last, c.open, c.at], [15000, false, true, 8, 7]);
});

test('a lost race keeps half of what was made, all of what was spent, and leaves enough to go on', () => {
  const c = { ...L.newCareer(), credits: 2000 };
  assert.deepEqual(L.settle(c, race({ won: false, how: 'time', place: 1 }, 3001)), { prize: 0, first: false, last: false, brought: 500 });
  assert.deepEqual([c.credits, c.open], [2500, 1]);
  L.settle(c, race({ won: false, how: 'time', place: 1 }, 1500));
  assert.equal(c.credits, 1500);
  L.settle(c, race({ won: false, how: 'writeoff', place: 1 }, 0));
  assert.equal(c.credits, 600);
});

test('a saved career is used only if it holds up', () => {
  const good = { credits: 10, parts: { engine: 4, armour: 0, ram: 1 }, open: 8, at: 7, grade: 2, blood: 2 };
  assert.equal(L.career(good), good);
  assert.deepEqual(L.career({ ...good, credits: 0, at: 0, grade: 0, blood: 0, parts: { engine: 0, armour: 4, ram: 0 }, open: 1 }).open, 1);
  for (const bad of [
    null,
    { credits: -1 },
    { credits: 1.5 },
    { credits: 2e9 },
    { open: 0 },
    { open: 9 },
    { at: 8 },
    { at: -1 },
    { open: 2, at: 2 },
    { grade: 3 },
    { grade: -1 },
    { blood: 3 },
    { blood: 'red' },
    { parts: null },
    { parts: { engine: 5, armour: 0, ram: 0 } },
    { parts: { engine: 0, armour: 0 } },
  ])
    assert.deepEqual(L.career(bad && { ...good, ...bad }), L.newCareer(), JSON.stringify(bad));
});

test('a win hands in the claim form of its race, a loss does not', () => {
  const c = L.newCareer();
  L.settle(c, race({ won: false, how: 'time', place: 1 }, 600));
  assert.deepEqual(c.file.due, []);
  L.settle(c, race({ won: true, how: 'laps', place: 1 }, 600));
  L.settle(c, race({ won: true, how: 'laps', place: 1 }, 600));
  assert.deepEqual(c.file.due, ['a0', 'a1']);
  Object.assign(c, { open: 8, at: 7 });
  L.settle(c, race({ won: true, how: 'laps', place: 1 }, 600));
  assert.deepEqual(c.file.due, ['a0', 'a1', 'a7']);
});

test('a career from before the story goes on, with an empty file; a spoilt file costs nothing else', () => {
  const old = { credits: 9000, parts: { engine: 2, armour: 1, ram: 0 }, open: 5, at: 4, grade: 2, blood: 1 };
  const now = L.career({ ...old });
  assert.deepEqual(now, { ...old, file: { read: [], due: [], ending: null } });
  assert.deepEqual(L.career({ ...old, file: 'coffee' }), now);
  assert.deepEqual(L.career({ ...old, file: { read: ['b0'], due: ['a3'], ending: null } }).file, {
    read: ['b0'],
    due: ['a3'],
    ending: null,
  });
});

test('the races and the drivers, by name', () => {
  assert.deepEqual(
    L.EVENTS.map(e => e.id),
    ['market', 'docks', 'bridges', 'crescent', 'hospital', 'eight', 'parade', 'final'],
  );
  assert.deepEqual(
    Object.values(L.DRIVERS).map(d => d.name),
    ['Nan Slaughter', 'Gerald Grimm', 'Duke Diesel', 'Captain Kerb', 'Polly Carbonate', 'Mister Drippy'],
  );
});
