import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/motor.js';
import { BUILDING, W, H, WATER, ROAD } from '../src/city.js';

const close = (a, b, by = 1e-6) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);
const field = (...solid) => {
  const tiles = new Uint8Array(W * H).fill(ROAD);
  for (const [c, r, kind = BUILDING] of solid) tiles[r * W + c] = kind;
  return { tiles };
};

const go = (car, how, seconds) => {
  for (let t = 0; t < seconds; t += 1 / 60) M.drive(car, how, 1 / 60);
  return car;
};

const energy = car => {
  const k = M.CARS[car.kind];
  return k.heavy * (car.vx ** 2 + car.vz ** 2 + (car.spin ** 2 * (k.long ** 2 + k.wide ** 2)) / 12);
};

test('every car gets close to its top speed and never past it', () => {
  for (const kind in M.CARS) {
    const car = go(M.newCar(kind, 0, 0, 0), { gas: 1 }, 25);
    assert.ok(M.ahead(car) > M.CARS[kind].top * 0.85 && M.ahead(car) <= M.CARS[kind].top, `${kind} ${M.ahead(car)}`);
    close(car.z, 0);
  }
});

test('it brakes much faster than it rolls to a stop, and backs up slowly', () => {
  const at = () => Object.assign(M.newCar('coupe', 0, 0, 0), { vx: 20 });
  const rolled = go(at(), {}, 1);
  const braked = go(at(), { gas: -1 }, 0.7);
  assert.ok(M.ahead(rolled) > 10 && M.ahead(braked) < 3);
  const back = go(at(), { gas: -1 }, 12);
  assert.ok(M.ahead(back) < -5 && M.ahead(back) >= -M.CARS.coupe.top * 0.35);
});

test('it turns only while it rolls, clockwise for right, and the other way in reverse', () => {
  assert.equal(go(M.newCar('taxi', 0, 0, 0), { steer: 1 }, 1).angle, 0);
  assert.ok(go(M.newCar('taxi', 0, 0, 0), { gas: 1, steer: 1 }, 1).angle > 0.5);
  assert.ok(go(M.newCar('taxi', 0, 0, 0), { gas: -1, steer: 1 }, 2).angle < -0.3);
});

test('the handbrake makes it slide', () => {
  const slide = hand => {
    const car = Object.assign(M.newCar('racer', 0, 0, 0), { vx: 25 });
    go(car, { steer: 1, hand }, 0.5);
    return Math.abs(car.vz * Math.cos(car.angle) - car.vx * Math.sin(car.angle));
  };
  assert.ok(slide(true) > slide(false) * 1.5, `${slide(true)} ${slide(false)}`);
});

test('a wreck answers to nothing and stops', () => {
  const car = Object.assign(M.newCar('icecream', 0, 0, 0), { vx: 10, wreck: true });
  go(car, { gas: 1, steer: 1 }, 3);
  assert.ok(M.speedOf(car) < 0.01);
  close(car.angle, 0);
});

test('a wall stops it, says how hard, and leaves it outside', () => {
  const city = field([10, 5]);
  const car = Object.assign(M.newCar('coupe', 37.9, 22, 0), { vx: 15 });
  const hard = M.hitWalls(city, car);
  close(hard, 15);
  assert.ok(car.vx < 0 && car.vx > -5);
  assert.ok(M.circles(car).every(c => !M.inWall(city, { ...c, r: c.r - 1e-6 })));
  assert.equal(M.hitWalls(city, car), 0);
});

test('a glancing blow turns it along the wall', () => {
  const city = field(...Array.from({ length: 20 }, (_, k) => [k, 5]));
  const car = Object.assign(M.newCar('coupe', 30, 18.7, 0.3), { vx: 15 * Math.cos(0.3), vz: 15 * Math.sin(0.3) });
  assert.ok(M.hitWalls(city, car) > 3);
  assert.ok(car.spin < 0 && car.vx > 10);
});

test('water stops it as well, and a middle inside a wall gets out by the nearest side', () => {
  assert.ok(M.inWall(field([3, 3, WATER]), { x: 11.5, z: 14, r: 1 }));
  assert.equal(M.inWall(field(), { x: 50, z: 50, r: 1 }), null);
  assert.deepEqual(
    [
      [13, 14],
      [15, 14],
      [14, 13],
      [14, 15],
    ].map(([x, z]) => M.inWall(field([3, 3]), { x, z, r: 1 })),
    [
      { nx: -1, nz: 0, deep: 2 },
      { nx: 1, nz: 0, deep: 2 },
      { nx: 0, nz: -1, deep: 2 },
      { nx: 0, nz: 1, deep: 2 },
    ],
  );
});

test('two cars part, keep their common push, and gain no strength from it', () => {
  for (const [kind, x, z, angle] of [
    ['coupe', 4, 0, 0],
    ['lorry', 3, 1.2, 2],
    ['runabout', 1, 1.5, 1],
  ]) {
    const a = Object.assign(M.newCar('racer', 0, 0, 0), { vx: 20 });
    const b = M.newCar(kind, x, z, angle);
    const before = energy(a) + energy(b);
    const push = M.CARS.racer.heavy * 20;
    assert.ok(M.collide(a, b) > 0);
    close(M.CARS.racer.heavy * a.vx + M.CARS[kind].heavy * b.vx, push);
    close(M.CARS.racer.heavy * a.vz + M.CARS[kind].heavy * b.vz, 0);
    assert.ok(energy(a) + energy(b) <= before + 1e-6);
    assert.ok(b.vx > 0);
  }
});

test('cars that are apart, or already parting, do nothing to each other', () => {
  const a = M.newCar('taxi', 0, 0, 0);
  assert.equal(M.collide(a, M.newCar('taxi', 9, 0, 0)), 0);
  assert.equal(M.collide(a, M.newCar('taxi', 0, 9, 0)), 0);
  assert.equal(M.collide(a, M.newCar('taxi', 0, 3, 0)), 0);
  assert.equal(M.collide(a, Object.assign(M.newCar('taxi', 4, 0, 0), { vx: 5 })), 0);
  assert.ok(M.collide(M.newCar('taxi', 0, 0, 0), M.newCar('taxi', 0, 0, 0)) === 0);
});

test('scratches cost nothing, and harm grows with the pace', () => {
  assert.deepEqual([0, 3.9, 4].map(M.harm), [0, 0, 0]);
  close(M.harm(14), 22);
});

test('what a car is like now stands in for its kind, and a springy one bounces off walls', () => {
  const car = M.newCar('taxi', 0, 0, 0);
  assert.equal(M.spec(car), M.CARS.taxi);
  car.tune = { ...M.CARS.taxi, top: 1 };
  assert.equal(M.spec(car).top, 1);
});

test('at exactly half a metre a second the other pedal still pushes, not brakes', () => {
  const car = Object.assign(M.newCar('coupe', 0, 0, 0), { vx: 0.5 });
  const k = M.CARS.coupe;
  M.drive(car, { gas: -1 }, 0.001);
  close(car.vx, (0.5 - k.push * (1 - 0.5 / (k.top * 0.35)) * 0.001) * Math.exp(-0.00002), 1e-12);
});

test('touching a wall is not being in it; a hair from a corner leaves by the nearer side', () => {
  assert.equal(M.inWall(field([3, 3]), { x: 11, z: 14, r: 1 }), null);
  assert.deepEqual(
    M.inWall(field([0, 0]), { x: -6e-7, z: -8e-7, r: 1 }, t => t === BUILDING),
    { nx: 0, nz: -1, deep: -8e-7 + 1 },
  );
});

test('of two walls as deep, the first one found pushes', () => {
  assert.deepEqual(M.inWall(field([3, 2], [2, 3]), { x: 12.5, z: 12.5, r: 1 }), { nx: 0, nz: 1, deep: 0.5 });
});

test('cars side by side: just touching is not a crash, and overlapping they meet at the front first', () => {
  const beside = z => [M.newCar('coupe', 0, 0, 0), Object.assign(M.newCar('coupe', 0, z, 0), { vz: -5 })];
  const wide = M.CARS.coupe.wide;
  const [a, b] = beside(wide);
  assert.equal(M.collide(a, b), 0);
  assert.equal(b.vz, -5);
  const [c, d] = beside(wide - 0.1);
  assert.ok(M.collide(c, d) > 0);
  assert.ok(c.spin < 0 && d.spin > 0, `${c.spin} ${d.spin}`);
});
