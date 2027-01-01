// Cars, as every game has them that shares src/shared/motor.js. This file is the same in all of them too.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { motor } from '../src/shared/motor.js';

const CARS = {
  coupe: { long: 4.4, wide: 2, push: 16, top: 33, grip: 6.5, turn: 2.6, heavy: 1.3 },
  runabout: { long: 3.6, wide: 1.8, push: 15, top: 30, grip: 7.5, turn: 2.9, heavy: 0.9 },
  taxi: { long: 4.5, wide: 1.9, push: 14, top: 31, grip: 6, turn: 2.5, heavy: 1.3 },
  racer: { long: 4.4, wide: 2, push: 19, top: 38, grip: 6.5, turn: 2.7, heavy: 1.1 },
  icecream: { long: 5, wide: 2.1, push: 12, top: 28, grip: 5, turn: 2.2, heavy: 2 },
  lorry: { long: 7, wide: 2.4, push: 10, top: 26, grip: 4.5, turn: 1.8, heavy: 4 },
};

const spec = car => car.tune ?? CARS[car.kind];
const M = motor({ spec });
const newCar = (kind, x, z, angle) => ({ kind, x, z, angle, vx: 0, vz: 0, spin: 0, wreck: false });
const close = (a, b, by = 1e-6) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);
// A wall: everything east of x.
const east = at => c => (c.x + c.r > at ? { nx: -1, nz: 0, deep: c.x + c.r - at } : null);

const go = (car, how, seconds) => {
  for (let t = 0; t < seconds; t += 1 / 60) M.drive(car, how, 1 / 60);
  return car;
};

const energy = car => {
  const k = CARS[car.kind];
  return k.heavy * (car.vx ** 2 + car.vz ** 2 + (car.spin ** 2 * (k.long ** 2 + k.wide ** 2)) / 12);
};

test('every car gets close to its top speed and never past it', () => {
  for (const kind in CARS) {
    const car = go(newCar(kind, 0, 0, 0), { gas: 1 }, 25);
    assert.ok(M.ahead(car) > CARS[kind].top * 0.85 && M.ahead(car) <= CARS[kind].top, `${kind} ${M.ahead(car)}`);
    close(car.z, 0);
  }
});

test('it brakes much faster than it rolls to a stop, and backs up slowly', () => {
  const at = () => Object.assign(newCar('coupe', 0, 0, 0), { vx: 20 });
  const rolled = go(at(), {}, 1);
  const braked = go(at(), { gas: -1 }, 0.7);
  assert.ok(M.ahead(rolled) > 10 && M.ahead(braked) < 3);
  const back = go(at(), { gas: -1 }, 12);
  assert.ok(M.ahead(back) < -5 && M.ahead(back) >= -CARS.coupe.top * 0.35);
});

test('it turns only while it rolls, clockwise for right, and the other way in reverse', () => {
  assert.equal(go(newCar('taxi', 0, 0, 0), { steer: 1 }, 1).angle, 0);
  assert.ok(go(newCar('taxi', 0, 0, 0), { gas: 1, steer: 1 }, 1).angle > 0.5);
  assert.ok(go(newCar('taxi', 0, 0, 0), { gas: -1, steer: 1 }, 2).angle < -0.3);
});

test('the handbrake makes it slide', () => {
  const slide = hand => {
    const car = Object.assign(newCar('racer', 0, 0, 0), { vx: 25 });
    go(car, { steer: 1, hand }, 0.5);
    return Math.abs(car.vz * Math.cos(car.angle) - car.vx * Math.sin(car.angle));
  };
  assert.ok(slide(true) > slide(false) * 1.5, `${slide(true)} ${slide(false)}`);
});

test('a wreck answers to nothing and stops', () => {
  const car = Object.assign(newCar('icecream', 0, 0, 0), { vx: 10, wreck: true });
  go(car, { gas: 1, steer: 1 }, 3);
  assert.ok(M.speedOf(car) < 0.01);
  close(car.angle, 0);
});

test('a wall stops it, says how hard, and leaves it outside', () => {
  const car = Object.assign(newCar('coupe', 37.9, 22, 0), { vx: 15 });
  const hard = M.hitWalls(car, east(40));
  close(hard, 15);
  assert.ok(car.vx < 0 && car.vx > -5);
  assert.ok(M.circles(car).every(c => c.x + c.r <= 40 + 1e-9));
  assert.equal(M.hitWalls(car, east(40)), 0);
});

test('a glancing blow turns it along the wall', () => {
  const car = Object.assign(newCar('coupe', 30, 18.7, 0.3), { vx: 15 * Math.cos(0.3), vz: 15 * Math.sin(0.3) });
  const south = ({ z, r }) => (z + r > 20 ? { nx: 0, nz: -1, deep: z + r - 20 } : null);
  assert.ok(M.hitWalls(car, south) > 3);
  assert.ok(car.spin < 0 && car.vx > 10);
});

test('two cars part, keep their common push, and gain no strength from it', () => {
  for (const [kind, x, z, angle] of [
    ['coupe', 4, 0, 0],
    ['lorry', 3, 1.2, 2],
    ['runabout', 1, 1.5, 1],
  ]) {
    const a = Object.assign(newCar('racer', 0, 0, 0), { vx: 20 });
    const b = newCar(kind, x, z, angle);
    const before = energy(a) + energy(b);
    const push = CARS.racer.heavy * 20;
    assert.ok(M.collide(a, b) > 0);
    close(CARS.racer.heavy * a.vx + CARS[kind].heavy * b.vx, push);
    close(CARS.racer.heavy * a.vz + CARS[kind].heavy * b.vz, 0);
    assert.ok(energy(a) + energy(b) <= before + 1e-6);
    assert.ok(b.vx > 0);
  }
});

test('cars that are apart, or already parting, do nothing to each other', () => {
  const a = newCar('taxi', 0, 0, 0);
  assert.equal(M.collide(a, newCar('taxi', 9, 0, 0)), 0);
  assert.equal(M.collide(a, newCar('taxi', 0, 9, 0)), 0);
  assert.equal(M.collide(a, newCar('taxi', 0, 3, 0)), 0);
  assert.equal(M.collide(a, Object.assign(newCar('taxi', 4, 0, 0), { vx: 5 })), 0);
  assert.ok(M.collide(newCar('taxi', 0, 0, 0), newCar('taxi', 0, 0, 0)) === 0);
});

test('scratches cost nothing, and harm grows with the pace', () => {
  assert.deepEqual([0, 3.9, 4].map(M.harm), [0, 0, 0]);
  close(M.harm(14), 22);
});

test('at exactly half a metre a second the other pedal still pushes, not brakes', () => {
  const car = Object.assign(newCar('coupe', 0, 0, 0), { vx: 0.5 });
  const k = CARS.coupe;
  M.drive(car, { gas: -1 }, 0.001);
  close(car.vx, (0.5 - k.push * (1 - 0.5 / (k.top * 0.35)) * 0.001) * Math.exp(-0.00002), 1e-12);
});

test('cars side by side: just touching is not a crash, and overlapping they meet at the front first', () => {
  const beside = z => [newCar('coupe', 0, 0, 0), Object.assign(newCar('coupe', 0, z, 0), { vz: -5 })];
  const wide = CARS.coupe.wide;
  const [a, b] = beside(wide);
  assert.equal(M.collide(a, b), 0);
  assert.equal(b.vz, -5);
  const [c, d] = beside(wide - 0.1);
  assert.ok(M.collide(c, d) > 0);
  assert.ok(c.spin < 0 && d.spin > 0, `${c.spin} ${d.spin}`);
});

// ---- To the last digit -----------------------------------------------------------------------------
// Six cars drive about in a yard for 20 seconds, slide, hit its walls and each other. Any change in how they do shows here.
const RECORDED = [
  [14.6887, 128.4979, -167586578],
  [140.2195, 344.3022, -524243724],
  [213.3704, 503.3081, -383919607],
  [261.0599, 744.783, -1863152172],
];
test('a yard full of cars goes exactly as it was recorded', () => {
  const yard = ({ x, z, r }) =>
    [
      { nx: 1, nz: 0, deep: r - x - 20 },
      { nx: -1, nz: 0, deep: x + r - 20 },
      { nx: 0, nz: 1, deep: r - z - 15 },
      { nx: -Math.SQRT1_2, nz: -Math.SQRT1_2, deep: (x + z) * Math.SQRT1_2 + r - 18 },
      { nx: 0, nz: -1, deep: z + r - 15 },
    ].find(w => w.deep > 0) ?? null;
  const all = Object.keys(CARS).map((kind, n) => newCar(kind, (n % 3) * 9 - 9, n > 2 ? 6 : -6, n * 1.3));
  let hits = 0;
  let walls = 0;
  const seen = [];
  for (let t = 0; t < 1200; t++) {
    all.forEach((car, n) => {
      const beat = Math.floor(t / 40) * 7 + n * 5;
      car.wreck = n === 5 && t > 900;
      M.drive(car, { gas: (beat % 4) - 1.5 > 0 ? 1 : (beat % 3) - 1, steer: (beat % 5) / 2 - 1, hand: beat % 6 === 0 }, 1 / 60);
      walls += M.hitWalls(car, yard);
    });
    for (let a = 0; a < 6; a++) for (let b = a + 1; b < 6; b++) hits += M.collide(all[a], all[b]);
    if (t % 300 !== 299) continue;
    const mark = all.flatMap(c => [c.x, c.z, c.angle, c.spin]).reduce((h, v) => (h * 31 + Math.round(v * 1e5)) % 2147483647, 7);
    seen.push([Number(hits.toFixed(4)), Number(walls.toFixed(4)), mark]);
  }
  assert.deepEqual(seen, RECORDED);
});

// ---- What a game can have different ----------------------------------------------------------------
const after = (own, how, more) => {
  const mine = motor({ spec, ...own });
  const car = Object.assign(newCar('taxi', 0, 0, 0), { vx: 20, vz: 4 }, more);
  mine.drive(car, how, 0.1);
  return car;
};

test('without its own, a car is like its tune', () => {
  const car = { ...newCar('taxi', 0, 0, 0), tune: CARS.taxi };
  motor().drive(car, { gas: 1 }, 0.1);
  close(car.vx, 1.4 * Math.exp(-0.002));
});

test('every number can be the game’s own, and means what it says', () => {
  const was = (how, more) => M.ahead(after({}, how, more));
  const now = (own, how, more) => M.ahead(after(own, how, more));
  assert.ok(now({ brakes: 50 }, { gas: -1 }) < was({ gas: -1 }) - 2);
  assert.ok(now({ backwards: 1 }, { gas: -1 }, { vx: -5 }) < was({ gas: -1 }, { vx: -5 }) - 0.1);
  for (const [name, how, more] of [
    ['wreck', {}, { wreck: true }],
    ['hand', { hand: true }],
    ['gas', { gas: 1 }],
    ['none', {}],
  ]) {
    const slows = { wreck: 0, hand: 0, gas: 0, none: 0 };
    const free = now({ slows }, how, more);
    close(now({ slows: { ...slows, [name]: 5 } }, how, more), free * Math.exp(-0.5), 1e-6 + free * 0.02);
  }
  const spin = (own, how = { steer: 1 }, more) => after(own, how, more).spin;
  close(spin({ crawl: 40 }, { steer: 1 }, { vx: 3 }), (spin({}, { steer: 1 }, { vx: 3 }) * 6) / 40, 1e-6);
  assert.ok(spin({ stiff: 0 }) > spin({}) * 1.2);
  assert.ok(spin({ answers: 30 }) > spin({}) * 1.3);
  close(spin({ hand: { grip: 1, tyres: 1, turn: 3 } }, { steer: 1, hand: true }), (spin({}, { steer: 1, hand: true }) * 3) / 1.35);
  const slid = after({ hand: { grip: 1, tyres: 1, turn: 0 } }, { hand: true });
  close(M.slide(slid), 4 * Math.exp(-0.6));
  const back = own => {
    const car = Object.assign(newCar('taxi', 0, 0, 0), { vx: 10 });
    motor({ spec, ...own }).hitWalls(car, east(2));
    return car.vx;
  };
  assert.ok(back({}) < 0 && back({ walls: 1 }) > back({}) && back({ walls: 2 }) < back({}));
  assert.ok(back({ spec: () => ({ ...CARS.taxi, bounce: 2 }) }) < back({}));
  const parted = own => {
    const a = Object.assign(newCar('taxi', 0, 0, 0), { vx: 10 });
    motor({ spec, ...own }).collide(a, newCar('taxi', 4, 0, 0));
    return a.vx;
  };
  close(parted({ cars: 1 }), 5);
  close(parted({}), 3.5);
  close(parted({ cars: 2 }), 0);
});

test('every step can be the game’s own, and the others use it', () => {
  const calls = new Set();
  const spy = name =>
    function (...all) {
      calls.add(name);
      return M[name](...all);
    };
  const own = Object.fromEntries(['slip', 'turn', 'circles', 'inertia', 'shove', 'paceAt', 'easeAt', 'apart'].map(n => [n, spy(n)]));
  const mine = motor({ spec, ...own, harm: () => 7 });
  mine.drive(newCar('taxi', 0, 0, 0), {}, 0.1);
  assert.deepEqual([...calls], ['slip', 'turn']);
  calls.clear();
  mine.collide(newCar('taxi', 0, 0, 0), newCar('taxi', 4, 0, 0));
  assert.deepEqual([...calls], ['apart', 'circles', 'paceAt']);
  calls.clear();
  mine.hitWalls(Object.assign(newCar('taxi', 0, 0, 0), { vx: 5 }), east(2));
  assert.ok(calls.has('circles') && calls.has('shove') && calls.has('easeAt'));
  assert.equal(mine.harm(1), 7);
  const a = Object.assign(newCar('taxi', 0, 0, 0), { vx: 9 });
  assert.equal(motor({ spec, apart: () => true }).collide(a, newCar('taxi', 2, 0, 0)), 0);
});

test('tyres hold a slide only so much, and less with the handbrake on', () => {
  const left = (side, hand, own) => motor({ spec, ...own }).slip(newCar('taxi', 0, 0, 0), side, hand, 0.01);
  close(left(2, false), 2 * Math.exp(-0.06));
  close(left(-2, false), -2 * Math.exp(-0.06));
  close(left(20, false), 20 - 0.45);
  close(left(-20, false), -20 + 0.45);
  close(left(20, false, { tyres: 10 }), 20 - 0.1);
  close(left(2, true), 2 * Math.exp(-0.06 * 0.22));
  close(left(40, true), 40 - 0.27);
  close(left(40, true, { hand: { grip: 1, tyres: 0.1, turn: 1 } }), 40 - 0.045);
  assert.equal(left(0, false), 0);
});

test('a car that was thrown round stops turning later than one that steers', () => {
  const left = (spin, own) => motor({ spec, ...own }).turn({ ...newCar('taxi', 0, 0, 0), spin }, 0, 0.1);
  close(left(2.5), 2.5 * Math.exp(-1));
  close(left(2.6), 2.6 * Math.exp(-0.4));
  close(left(-2.6), -2.6 * Math.exp(-0.4));
  close(left(5, { thrown: 1 }), 5 * Math.exp(-0.1));
});

test('pace, and how much of it is sideways', () => {
  const car = Object.assign(newCar('taxi', 0, 0, Math.PI / 2), { vx: 3, vz: 4 });
  assert.equal(M.speedOf(car), 5);
  close(M.ahead(car), 4);
  close(M.slide(car), -3);
});
