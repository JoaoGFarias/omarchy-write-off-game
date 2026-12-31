import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../src/crowd.js';
import * as C from '../src/city.js';
import * as M from '../src/motor.js';
import { newCar } from '../src/motor.js';

const city = C.buildCity(1);
const walk = t => t === C.PAVEMENT || t === C.PARK;
const on = p => C.tileAt(city, p.x, p.z);
const plain = (...cells) => {
  const tiles = new Uint8Array(C.W * C.H).fill(C.BUILDING);
  for (const [c, r] of cells) tiles[r * C.W + c] = C.PAVEMENT;
  return { tiles };
};

const at = (c, r, angle = 0) => P.newPerson((c + 0.5) * 4, (r + 0.5) * 4, 0, angle);
const cell = g => [Math.floor(g.x / 4), Math.floor(g.z / 4)];

test('people stroll for minutes without leaving the pavement or stopping for good', () => {
  const roll = C.dice(3);
  let moved = 0;
  let n = 0;
  for (let k = 0; k < 60; k++) {
    const spot = P.doorstep(city, 200, 170, 5, 150, roll);
    if (!spot) continue;
    const p = P.newPerson(spot.x, spot.z, k % 4);
    const been = new Set();
    for (let t = 0; t < 60 * 60; t++) {
      P.stroll(city, p, roll, 1 / 60);
      if (t % 60 === 0) been.add(String(cell(p)));
      assert.ok(walk(on(p)), 'on foot, off the road');
    }
    n++;
    if (been.size > 5) moved++;
  }
  assert.ok(n > 40 && moved > n * 0.95, `${moved} of ${n}`);
});

test('they go on ahead, turn a corner now and then, and turn back at a dead end', () => {
  const straight = plain([5, 5], [6, 5], [5, 6]);
  assert.deepEqual(cell(P.nextGoal(straight, at(5, 5), () => 1)), [6, 5]);
  assert.deepEqual(cell(P.nextGoal(straight, at(5, 5), () => 0)), [5, 6]);
  assert.deepEqual(cell(P.nextGoal(plain([5, 5], [4, 5]), at(5, 5), () => 0)), [4, 5]);
  assert.deepEqual(cell(P.nextGoal(plain([5, 5]), at(5, 5), () => 0)), [5, 5]);
  assert.deepEqual(cell(P.nextGoal(plain([5, 5], [5, 4]), at(5, 5, -Math.PI / 2), () => 1)), [5, 4]);
});

test('a pensioner is slower than the rest', () => {
  const long = look => {
    const p = P.newPerson(20, 22, look);
    const hall = plain(...Array.from({ length: 30 }, (_, k) => [k, 5]));
    for (let t = 0; t < 120; t++) P.stroll(hall, p, () => 1, 1 / 60);
    return p.x - 20;
  };
  assert.ok(long(3) < long(0) * 0.7);
});

test('frightened, they run straight away from it, bounce off walls, and calm down', () => {
  const p = at(5, 5);
  const room = plain(...[4, 5, 6, 7].flatMap(c => [4, 5, 6].map(r => [c, r])));
  P.scare(p, 10, 22, 2);
  assert.equal(p.state, 'flee');
  assert.equal(p.angle, 0);
  const x = p.x;
  P.stroll(room, p, () => 1, 0.1);
  assert.ok(p.x > x + 0.4);
  for (let t = 0; t < 110; t++) {
    P.stroll(room, p, () => 0, 1 / 60);
    assert.ok(C.tileAt(room, p.x, p.z) === C.PAVEMENT);
  }
  assert.ok(p.angle !== 0);
  for (let t = 0; t < 20; t++) P.stroll(room, p, () => 0, 1 / 60);
  assert.equal(p.state, 'walk');
  assert.equal(p.clock, 0);
});

test('a car only touches those beside its body, and says how fast it bears down', () => {
  const car = Object.assign(newCar('coupe', 0, 0, 0), { vx: 10 });
  const hit = (x, z) => P.struck(car, P.newPerson(x, z, 0));
  assert.equal(hit(2.5, 0), 10);
  assert.equal(hit(2.8, 0), -1);
  assert.equal(hit(0, 1.5), -1);
  assert.equal(hit(0, 1.3), 0);
  assert.equal(hit(-2.5, 0), 0);
  assert.ok(hit(2.2, 0.9) > 5);
  assert.equal(hit(0, 0), 0);
  assert.ok(P.struck({ ...car, vx: 0, spin: 3 }, P.newPerson(2, 1.2, 0)) >= 0);
  assert.ok(P.struck({ ...car, angle: Math.PI / 2, vx: 0, vz: 8 }, P.newPerson(0, 2.5, 0)) === 8);
});

test('they jump aside from a fast car that is coming, to the nearer side', () => {
  const car = Object.assign(newCar('coupe', 0, 0, 0), { vx: 15 });
  const try_ = (x, z, c = car) => {
    const p = P.newPerson(x, z, 0);
    return P.dodge(c, p) ? Math.sign(Math.sin(p.angle)) : 0;
  };
  assert.deepEqual(
    [try_(10, 1), try_(10, -1), try_(-5, 0), try_(20, 0), try_(10, 4), try_(10, 1, { ...car, vx: 3 }), try_(10, 1, { ...car, vx: 0 })],
    [1, -1, 0, 0, 0, 0, 0],
  );
});

test('the dead stay dead and still', () => {
  const p = at(5, 5);
  assert.equal(P.wound(p, 5), false);
  assert.equal(P.wound(p, 15), true);
  assert.equal(P.wound(p, 5), false);
  const was = { ...p };
  P.scare(p, 0, 0, 3);
  P.stroll(city, p, () => 0, 1);
  assert.deepEqual(p, was);
});

test('new people turn up on a pavement, not too near, or not at all', () => {
  const roll = C.dice(9);
  for (let k = 0; k < 200; k++) {
    const s = P.doorstep(city, 150, 150, 30, 60, roll);
    if (s) {
      assert.ok(walk(on(s)));
      const d = Math.hypot(s.x - 150, s.z - 150);
      assert.ok(d >= 30 && d < 64);
    }
  }
  assert.equal(P.doorstep(plain(), 50, 50, 5, 20, roll), null);
});

test('someone new is on their feet, and pushed out of a wall no more than twice a step', () => {
  assert.equal(P.newPerson(1, 2, 0).state, 'walk');
  const p = { x: 8.5, z: 9 };
  assert.equal(P.tread(plain([5, 5]), p, 0, 0), true);
  assert.deepEqual([p.x, p.z], [8.45, 9]);
});

test('fright ends the moment its time is up, and a stroll goes on to the last third of a metre', () => {
  const room = plain([0, 5], [1, 5], [2, 5]);
  const p = P.newPerson(6, 22, 0);
  P.scare(p, 0, 22, 0.5);
  P.stroll(room, p, () => 1, 0.5);
  assert.equal(p.state, 'walk');
  const q = Object.assign(P.newPerson(0.6, 22, 0), { goal: { x: 0.3, z: 22 } });
  P.stroll(room, q, () => 1, 0.05);
  assert.ok(q.x < 0.6 && q.goal);
});

test('a car that only just reaches someone does not touch them', () => {
  const { long, wide } = M.CARS.coupe;
  const x = long / 2 + 0.3;
  const z = wide / 2 + 0.4;
  const girth = Math.hypot(x - long / 2, z - wide / 2);
  assert.equal(P.struck(newCar('coupe', 0, 0, 0), P.newPerson(x, z, 0), girth), -1);
  assert.equal(P.struck(newCar('coupe', 0, 0, 0), P.newPerson(x, z, 0), girth + 1e-9), 0);
});

test('just how fast, near and far off the line a car must be for someone to jump', () => {
  const jumps = (vx, x, z) => P.dodge(Object.assign(newCar('coupe', 0, 0, 0), { vx }), P.newPerson(x, z, 0));
  assert.deepEqual(
    [jumps(5, 3, 0), jumps(4.9, 3, 0), jumps(10, 0, 1), jumps(10, 10 * 1.1, 1), jumps(10, 11.1, 1), jumps(15, 10, 3), jumps(15, 10, 3.1)],
    [true, false, true, true, false, true, false],
  );
  const p = P.newPerson(10, 0, 0);
  P.dodge(Object.assign(newCar('coupe', 0, 0, 0), { vx: 15 }), p);
  assert.equal(p.angle, Math.PI / 2, 'dead ahead: to the right');
});

test('someone new may stand exactly as near as asked', () => {
  assert.deepEqual(
    P.doorstep(plain([5, 5]), 12, 22, 10, 20, () => 0),
    { x: 22, z: 22 },
  );
});
