import { test, assert } from '../testlib/soft.js';
import { BUILDING, PAVEMENT, ROAD, TILE, WATER, crossing, tileAt } from '../src/shared/city.js';
import { newPerson } from '../src/crowd.js';
import { CARS, speedOf } from '../src/motor.js';
import { DRIVERS, EVENTS } from '../src/league.js';
import * as R from '../src/race.js';

const STEP = 1 / 60;
const close = (a, b, by = 1e-6) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);
const event = (more = {}) => ({ ...EVENTS[0], rivals: EVENTS[0].rivals.map(id => DRIVERS[id]), ...more });
const start = (more, own = {}) => R.newRace(event(more), { credits: 600, parts: { engine: 0, armour: 0, ram: 0 }, ...own }, 1, 5);
// An empty street: nobody about, you alone in the middle of a long block, facing along it, and the race is on.
function street({ foes = 1, own, credits = 5000, ...more } = {}) {
  const r = start(more, { credits, ...own });
  r.count = 0;
  r.things = [];
  r.ramps = [];
  r.barrels = [];
  r.people = [newPerson(3 * TILE, 3 * TILE, 0)];
  r.cars = r.cars.slice(0, 1 + foes);
  r.roll = () => 99;
  const a = crossing(r.city, r.path[0]);
  const b = crossing(r.city, r.path[1]);
  r.dir = Math.atan2(b.z - a.z, b.x - a.x);
  r.mid = { x: a.x + (b.x - a.x) * 0.4, z: a.z + (b.z - a.z) * 0.4 };
  Object.assign(r.me, { x: r.mid.x, z: r.mid.z, angle: r.dir });
  r.cars.slice(1).forEach((c, k) => {
    const at = crossing(r.city, r.path[6 + k]);
    Object.assign(c, { x: at.x, z: at.z, still: true });
  });
  r.events.length = 0;
  return r;
}

const from = (r, along, side = 0) => ({
  x: r.me.x + Math.cos(r.dir) * along - Math.sin(r.dir) * side,
  z: r.me.z + Math.sin(r.dir) * along + Math.cos(r.dir) * side,
});

const go = (car, v, turn = 0) => {
  car.vx = Math.cos(car.angle + turn) * v;
  car.vz = Math.sin(car.angle + turn) * v;
};

const run = (r, input, seconds) => {
  const seen = [];
  for (let n = 0; n < Math.round(seconds / STEP); n++) {
    R.tick(r, input, STEP);
    seen.push(...r.events.splice(0));
  }
  return seen;
};

const whats = list => list.map(e => e.what);
const someone = (r, along, look = 0, side = 0) => {
  const p = newPerson(0, 0, look);
  Object.assign(p, from(r, along, side));
  p.state = 'stay';
  p.goal = { x: p.x, z: p.z };
  r.people.push(p);
  return p;
};

test('the grid: five rivals ahead, you behind, all on the road and facing the first gate', () => {
  const r = start();
  assert.equal(r.cars.length, 6);
  assert.equal(r.me, r.cars[0]);
  assert.equal(r.me.name, null);
  assert.deepEqual(
    r.cars.slice(1).map(c => c.name),
    event().rivals.map(d => d.name),
  );
  const gate = crossing(r.city, r.path[1]);
  for (const c of r.cars) {
    assert.equal(tileAt(r.city, c.x, c.z), ROAD);
    close(Math.cos(c.angle - Math.atan2(gate.z - c.z, gate.x - c.x)), 1, 0.02);
  }
  for (const c of r.cars.slice(1)) assert.ok(Math.hypot(c.x - gate.x, c.z - gate.z) < Math.hypot(r.me.x - gate.x, r.me.z - gate.z));
  for (const a of r.cars) for (const b of r.cars) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 4);
});

test('the streets are dressed: things on pavements, ramps and barrels on the road, everyone on foot', () => {
  for (const e of EVENTS) {
    const r = start({ ...e, rivals: event().rivals });
    assert.equal(r.people.length, e.people, e.id);
    assert.equal(r.crowd, e.people);
    for (const p of r.people) {
      assert.ok(![BUILDING, WATER].includes(tileAt(r.city, p.x, p.z)));
      assert.ok(Math.hypot(p.x - r.me.x, p.z - r.me.z) > 20);
    }
    assert.ok(r.things.length > 200 && r.ramps.length > 5 && r.barrels.length > 40, e.id);
    for (const t of r.things) {
      assert.equal(tileAt(r.city, t.x, t.z), PAVEMENT);
      assert.ok(R.THINGS[t.what]);
    }
    for (const b of [...r.ramps, ...r.barrels]) assert.equal(tileAt(r.city, b.x, b.z), ROAD);
    assert.equal(new Set(r.things.map(t => t.what)).size, 5);
    assert.ok(r.barrels.every(b => b.what in R.PERKS));
  }
});

test('later races bring better cars', () => {
  const a = start({ skill: 1 });
  const b = start({ skill: 1.5 });
  const [x, y] = [a, b].map(r => r.cars[1]);
  assert.deepEqual({ ...x.tune }, { ...CARS[x.kind] });
  close(y.tune.push, x.tune.push * 1.5);
  close(y.tune.top, x.tune.top * 1.3);
  close(y.tune.grip, x.tune.grip * 1.5);
  close(y.hp, x.hp * 1.5);
});

test('three, two, one: nobody moves before go', () => {
  const r = start();
  const was = r.cars.map(c => c.x + c.z);
  const seen = run(r, { gas: 1 }, 3.1)
    .filter(e => e.what === 'count')
    .map(e => e.n);
  assert.deepEqual(seen, [2, 1, 0]);
  assert.ok(r.time < 0.2);
  const s = start();
  run(s, { gas: 1 }, 2.9);
  assert.deepEqual(
    s.cars.map(c => c.x + c.z),
    was,
  );
  assert.equal(s.clock, 70);
});

test('grades change the clock', () => {
  const [a, b, c] = [0, 1, 2].map(g => R.newRace(event(), { credits: 0, parts: {} }, g, 1).clock);
  close(a, 98);
  close(b, 70);
  close(c, 56);
});

test('parts and perks change the car', () => {
  const plain = street().me.tune;
  const all = street({ own: { parts: { engine: 2, armour: 2, ram: 2 } } });
  const t = all.me.tune;
  close(t.push, plain.push + 3.2);
  close(t.top, plain.top + 3.6);
  close(t.hp, 160);
  close(all.me.hp, 160);
  close(t.grip, plain.grip + 0.4);
  close(t.heavy, 1.3 + 0.44);
  close(t.ram, 1.7);
  assert.equal(t.bounce, 1.25);
  const r = street();
  r.perks = { turbo: 1, ice: 1, heavy: 1, spikes: 1, bouncy: 1 };
  R.retune(r);
  const p = r.me.tune;
  close(p.push, plain.push * 1.7);
  close(p.top, plain.top * 1.35);
  close(p.grip, plain.grip * 0.14);
  close(p.heavy, plain.heavy * 4);
  close(p.ram, 3);
  close(p.bounce, 2.3);
});

test('each kind of person pays their fare, more in a row, with seconds on the clock', () => {
  for (const [look, pay, more] of [
    [0, 50, 1.5],
    [1, 75, 1.5],
    [2, 60, 1.5],
    [3, 150, 3],
  ]) {
    const r = street();
    someone(r, 5, look);
    go(r.me, 15);
    const clock = r.clock;
    const seen = run(r, {}, 0.5);
    const got = seen.find(e => e.what === 'pay');
    const gone = seen.find(e => e.what === 'fell');
    assert.deepEqual(
      [got.pay, got.seconds, got.chain, got.ways, got.old, r.killed, r.credits],
      [pay, more, 1, [], look === 3, 1, 5000 + pay],
    );
    close(r.clock, clock - 0.5 + more, 1e-6);
    assert.deepEqual([gone.look, gone.how, gone.mine], [look, 'car', true]);
    assert.ok(Math.hypot(gone.vx, gone.vz) > 10);
    assert.equal(r.people.length, 1);
    assert.equal(r.blood.length, 1);
  }
  const r = street();
  for (const d of [4, 7, 10]) someone(r, d);
  go(r.me, 18);
  assert.deepEqual(
    run(r, {}, 1)
      .filter(e => e.what === 'pay')
      .map(e => [e.pay, e.chain]),
    [
      [50, 1],
      [100, 2],
      [150, 3],
    ],
  );
  run(r, {}, 2.4);
  assert.equal(r.chain, 3);
  run(r, {}, 0.6);
  assert.equal(r.chain, 0);
  r.chain = 10;
  r.chained = 1;
  Object.assign(r.me, r.mid, { angle: r.dir });
  someone(r, 5);
  go(r.me, 18);
  assert.equal(run(r, {}, 0.5).find(e => e.what === 'pay').chain, 10, 'ten is the most');
});

test('style: backwards, sideways, in the air, and all that at once', () => {
  const car = street().me;
  go(car, 15);
  assert.deepEqual(R.style(car), []);
  go(car, -5);
  assert.deepEqual(R.style(car), ['back']);
  go(car, 15, 1.2);
  assert.deepEqual(R.style(car), ['side']);
  go(car, 3, 1.5);
  assert.deepEqual(R.style(car), []);
  car.y = 1;
  go(car, 15);
  assert.deepEqual(R.style(car), ['air']);
  const r = street();
  someone(r, -5, 1);
  go(r.me, -12);
  assert.equal(run(r, {}, 0.4).find(e => e.what === 'pay').pay, 150);
  const s = street();
  someone(s, 5, 0);
  go(s.me, 15);
  s.me.y = 0.8;
  s.me.vy = 1;
  const got = run(s, {}, 0.3).find(e => e.what === 'pay');
  assert.deepEqual([got.pay, got.ways], [150, ['air']]);
  const h = street();
  someone(h, 4);
  go(h.me, 15);
  h.me.y = 3;
  h.me.vy = 5;
  assert.equal(
    run(h, {}, 0.3).some(e => e.what === 'fell'),
    false,
    'too high to hit anyone',
  );
});

test('a slow car only pushes people aside, and rivals run people over for nothing', () => {
  const r = street();
  const p = someone(r, 2.5);
  go(r.me, 2);
  run(r, {}, 0.5);
  assert.ok(r.people.includes(p));
  assert.equal(r.killed, 0);
  const s = street();
  const c = s.cars[1];
  Object.assign(c, from(s, 20), { angle: s.dir });
  go(c, 15);
  someone(s, 25);
  const seen = run(s, {}, 0.4);
  assert.ok(seen.some(e => e.what === 'fell' && !e.mine));
  assert.deepEqual([s.killed, s.credits, s.people.length], [0, 5000, 1]);
});

test('someone beside a rival is pushed away from it, not flung', () => {
  const r = street();
  const c = r.cars[1];
  const p = newPerson(c.x + 0.5, c.z + 1, 0);
  p.state = 'stay';
  r.perks.frozen = 9;
  r.cars[1].mood = 99;
  r.people.push(p);
  c.stuck = -9;
  run(r, {}, 0.1);
  assert.ok(Math.hypot(p.x - c.x, p.z - c.z) < 3 && Math.hypot(p.x - c.x, p.z - c.z) > 1.15);
});

test('those who see it run', () => {
  const r = street();
  someone(r, 5);
  const near = Object.assign(newPerson(0, 0, 0), from(r, 12, 5.4));
  r.people.push(near);
  go(r.me, 15);
  run(r, {}, 0.4);
  assert.equal(near.state, 'flee');
});

test('people see a car coming, sometimes', () => {
  const r = street();
  const p = Object.assign(newPerson(0, 0, 0), from(r, 9));
  r.people.push(p);
  r.roll = () => 0;
  go(r.me, 15);
  run(r, {}, STEP);
  assert.equal(p.state, 'flee');
  const s = street();
  const q = Object.assign(newPerson(0, 0, 0), from(s, 9));
  s.people.push(q);
  go(s.me, 15);
  run(s, {}, STEP);
  assert.equal(q.state, 'walk');
});

test('only so much blood is kept', () => {
  const r = street();
  for (let k = 0; k < 95; k++) r.blood.push({ x: k, z: 0, at: 0 });
  r.blood.length = 90;
  someone(r, 5);
  go(r.me, 15);
  run(r, {}, 0.4);
  assert.equal(r.blood.length, 90);
  assert.equal(r.blood[0].x, 1);
});

test('things break, pay a little, and slow a car', () => {
  for (const what of Object.keys(R.THINGS)) {
    const r = street();
    r.things = [{ what, ...from(r, 4), turn: 0, down: false }];
    r.cars = [r.me, r.cars[1]];
    go(r.me, 15);
    const seen = run(r, {}, 0.3);
    const got = seen.find(e => e.what === 'broke');
    assert.deepEqual([got.thing, got.mine, r.credits], [what, true, 5000 + R.THINGS[what].pay]);
    assert.equal(r.things[0].down, true);
    assert.equal(whats(seen).filter(w => w === 'broke').length, 1);
    assert.ok(speedOf(r.me) < 15);
  }
  const r = street();
  r.things = [{ what: 'bin', ...from(r, 3), turn: 0, down: false }];
  go(r.me, 2);
  run(r, {}, 0.5);
  assert.equal(r.things[0].down, false);
  const s = street();
  const c = s.cars[1];
  Object.assign(c, from(s, 20), { angle: s.dir });
  go(c, 15);
  s.things = [{ what: 'bin', ...from(s, 24), turn: 0, down: false }];
  run(s, {}, 0.3);
  assert.deepEqual([s.things[0].down, s.credits], [true, 5000]);
  const h = street();
  h.things = [{ what: 'bin', ...from(h, 4), turn: 0, down: false }];
  go(h.me, 15);
  h.me.y = 3;
  h.me.vy = 5;
  run(h, {}, 0.3);
  assert.equal(h.things[0].down, false);
});

test('petrol takes everyone near with it', () => {
  const r = street();
  const c = r.cars[1];
  Object.assign(c, from(r, 9), { angle: r.dir });
  c.mood = 99;
  r.things = [{ what: 'petrol', ...from(r, 4), turn: 0, down: false }];
  someone(r, 8, 0, 3);
  someone(r, 4, 0, 9);
  go(r.me, 15);
  const hp = c.hp;
  const seen = run(r, {}, 0.12);
  assert.ok(whats(seen).includes('blast'));
  assert.equal(seen.find(e => e.what === 'fell').how, 'blast');
  assert.equal(r.killed, 1);
  assert.ok(r.me.hp < 100 && r.me.y > 0 && c.hp < hp && c.y > 0);
  assert.equal(r.people.length, 2);
});

test('a ramp throws a car, whichever way it comes; slowly it only rolls over', () => {
  for (const way of [1, -1]) {
    const r = street();
    r.ramps = [{ ...from(r, 4 * way), angle: r.dir }];
    go(r.me, 18 * way);
    const seen = run(r, {}, 0.3);
    assert.ok(seen.some(e => e.what === 'jump' && e.mine));
    assert.ok(r.me.y > 0.5);
    const x = r.me.x + r.me.z;
    const after = run(r, { gas: 1, steer: 1 }, 1.3);
    assert.ok(after.some(e => e.what === 'land' && e.mine && e.hard > 3));
    assert.equal(r.me.y, 0);
    assert.notEqual(r.me.x + r.me.z, x);
  }
  const r = street();
  r.ramps = [{ ...from(r, 3), angle: r.dir }];
  go(r.me, 5);
  assert.equal(
    run(r, {}, 0.8).some(e => e.what === 'jump'),
    false,
  );
  const s = street();
  s.ramps = [{ ...from(s, 4, 3), angle: s.dir }];
  go(s.me, 18);
  assert.equal(
    run(s, {}, 0.4).some(e => e.what === 'jump'),
    false,
    'beside it',
  );
  const t = street();
  t.me.vy = 1;
  assert.equal(
    run(t, {}, 0.4).some(e => e.what === 'land'),
    false,
    'a small hop makes no noise',
  );
  assert.equal(t.me.y, 0);
});

test('walls hurt, the harder the more, and dent the side that met them', () => {
  const r = street();
  r.me.angle = r.dir + Math.PI / 2;
  go(r.me, 18);
  const seen = run(r, {}, 1.2);
  const hit = seen.find(e => e.what === 'crash');
  assert.ok(hit.mine && hit.hard > 12);
  assert.ok(r.me.hp < 100 && r.me.hp > 80);
  assert.ok(r.me.dents[0] > 0 && r.me.dents[2] === 0, `${r.me.dents}`);
  const s = street();
  s.me.angle = s.dir + Math.PI / 2;
  go(s.me, 8);
  assert.equal(
    run(s, {}, 2).some(e => e.what === 'crash' && e.hard > 8),
    false,
  );
});

test('damage comes from a side, and stops at a wreck', () => {
  const r = street();
  const { me } = r;
  for (const [turn, side] of [
    [0, 0],
    [Math.PI / 2, 1],
    [Math.PI, 2],
    [-Math.PI / 2, 3],
  ]) {
    me.dents = [0, 0, 0, 0];
    R.damage(r, me, 9, me.angle + turn, null);
    close(me.dents[side], 0.2);
    assert.equal(me.dents.filter(Boolean).length, 1);
  }
  R.damage(r, me, 0, 0, null);
  close(me.hp, 64);
  me.dents = [0.95, 0, 0, 0];
  R.damage(r, me, 9, me.angle, null);
  assert.equal(me.dents[0], 1);
  const c = r.cars[1];
  c.wreck = true;
  R.damage(r, c, 50, 0, me);
  assert.equal(c.hp, c.tune.hp);
});

test('rivals are kinder to each other than to you', () => {
  const r = street({ foes: 2 });
  const [, a, b] = r.cars;
  const hp = a.hp;
  R.damage(r, a, 20, 0, b);
  close(a.hp, hp - 5);
  R.damage(r, a, 20, 0, null);
  close(a.hp, hp - 10);
  R.damage(r, a, 20, 0, r.me);
  close(a.hp, hp - 30);
  R.damage(r, r.me, 20, 0, b);
  close(r.me.hp, 80);
});

test('ramming hurts the one who is rammed more, and pays', () => {
  const ram = more => {
    const r = street(more);
    const c = r.cars[1];
    Object.assign(c, from(r, 6), { angle: r.dir });
    c.back = 0;
    go(r.me, 18);
    Object.assign(r.perks, more?.perks);
    const hp = c.hp;
    const seen = run(r, {}, 0.25);
    return { r, seen, him: hp - c.hp, mine: r.me.hp };
  };
  const a = ram();
  assert.ok(a.him > 5 && 100 - a.mine < a.him && a.mine < 100, `${a.him} ${a.mine}`);
  const pay = a.seen.find(e => e.what === 'pay');
  assert.ok(pay.hit && pay.pay > 20 && pay.seconds <= 2);
  assert.ok(a.seen.some(e => e.what === 'crash' && e.mine));
  assert.ok(ram({ own: { parts: { engine: 0, armour: 0, ram: 4 } } }).him > a.him * 1.8);
  assert.ok(ram({ perks: { spikes: 9 } }).him > a.him * 2.5);
  assert.ok(ram({ perks: { heavy: 9 } }).him > a.him * 1.2);
  const r = street();
  const c = r.cars[1];
  Object.assign(c, from(r, 6), { angle: r.dir + Math.PI });
  c.mood = 99;
  go(c, 18);
  const hp = c.hp;
  run(r, {}, 0.25);
  assert.ok(100 - r.me.hp > hp - c.hp, 'and when it is you who is rammed');
  const s = street();
  const d = s.cars[1];
  Object.assign(d, from(s, 6), { angle: s.dir });
  go(s.me, 18);
  s.me.y = 3;
  s.me.vy = 3;
  assert.equal(
    run(s, {}, 0.2).some(e => e.what === 'crash'),
    false,
    'flown over',
  );
});

test('a wrecked rival is out, and pays if it was you', () => {
  const r = street({ foes: 2 });
  const c = r.cars[1];
  R.damage(r, c, 999, 0, r.me);
  const seen = r.events.splice(0);
  assert.deepEqual([c.wreck, r.wrecks, r.credits], [true, 1, 6500]);
  assert.ok(seen.some(e => e.what === 'wreck' && e.mine && e.name === c.name));
  assert.ok(seen.some(e => e.what === 'pay' && e.seconds === 25));
  const at = { x: c.x, z: c.z };
  run(r, {}, 1);
  close(c.x, at.x, 0.01);
  R.damage(r, r.cars[2], 9999, 0, null);
  assert.equal(r.credits, 6500);
  assert.equal(r.events.find(e => e.what === 'wreck').mine, false);
  run(r, {}, STEP);
  assert.deepEqual(r.over, { won: true, how: 'rivals', place: 1 });
});

test('your car is rebuilt while you can pay', () => {
  const r = street({ credits: 700 });
  r.me.dents = [1, 1, 1, 1];
  R.damage(r, r.me, 999, 0, null);
  assert.deepEqual([r.credits, r.me.hp, r.me.dents, r.over], [100, 100, [0, 0, 0, 0], null]);
  assert.deepEqual(
    r.events.map(e => [e.what, e.paid]),
    [['rebuilt', true]],
  );
  R.damage(r, r.me, 999, 0, null);
  assert.deepEqual([r.over.won, r.over.how, r.me.wreck], [false, 'writeoff', true]);
  const t = r.time;
  R.tick(r, {}, STEP);
  assert.equal(r.time, t, 'then it is over');
});

test('repairs take credits, and stop with them', () => {
  const r = street();
  r.me.hp = 50;
  r.me.dents = [0.5, 0, 0, 0];
  run(r, { mend: true }, 0.5);
  close(r.me.hp, 67.5, 0.01);
  close(r.credits, 5000 - 52.5, 0.01);
  close(r.me.dents[0], 0.1, 0.01);
  run(r, { mend: true }, 2);
  assert.equal(r.me.hp, 100);
  const c = r.credits;
  run(r, { mend: true }, 0.5);
  assert.equal(r.credits, c);
  const s = street({ credits: 30 });
  s.me.hp = 50;
  run(s, { mend: true }, 2);
  close(s.me.hp, 60, 0.01);
  assert.equal(s.credits, 0);
});

test('a battered car pulls less', () => {
  const [a, b] = [100, 1].map(hp => {
    const r = street();
    r.me.hp = hp;
    run(r, { gas: 1 }, 1);
    return speedOf(r.me);
  });
  assert.ok(b < a * 0.7 && b > a * 0.5);
  const [c, d] = [100, 1].map(hp => {
    const r = street();
    r.me.hp = hp;
    run(r, { gas: -1 }, 0.5);
    return speedOf(r.me);
  });
  close(c, d);
});

test('gates, laps and the end', () => {
  const r = street({ laps: 2 });
  const n = r.path.length;
  let clock = r.clock;
  let gates = 0;
  for (let k = 0; k < 2 * n; k++) {
    const at = crossing(r.city, r.path[r.me.next]);
    Object.assign(r.me, { x: at.x, z: at.z, vx: 0, vz: 0 });
    const seen = run(r, {}, STEP);
    gates += seen.filter(e => e.what === 'gate').length;
    if (k === n - 1) {
      assert.deepEqual(
        seen.filter(e => e.what === 'lap').map(e => e.n),
        [1],
      );
      assert.equal(r.over, null);
      close(r.clock, clock - n * STEP + n + 6, 1e-6);
    }
  }
  assert.equal(gates, 2 * n);
  assert.deepEqual(r.over, { won: true, how: 'laps', place: 1 });
  assert.equal(r.me.laps, 2);
  const s = street();
  const at = crossing(s.city, s.path[1]);
  Object.assign(s.me, { x: at.x + 9.5, z: at.z });
  run(s, {}, STEP);
  assert.equal(s.me.done, 0);
});

test('a rival can finish its laps without ending the race', () => {
  const r = street({ laps: 1 });
  const c = r.cars[1];
  for (let k = 0; k <= r.path.length; k++) {
    const at = crossing(r.city, r.path[c.next]);
    Object.assign(c, { x: at.x, z: at.z, vx: 0, vz: 0 });
    run(r, {}, STEP);
  }
  assert.ok(c.laps >= 1);
  assert.equal(r.over, null);
  assert.equal(R.standing(r), 2);
});

test('place counts those further on, wrecks aside', () => {
  const r = street({ foes: 5 });
  r.cars.slice(1).forEach((c, k) => {
    c.done = k;
    c.next = 1 + k;
  });
  r.me.done = 2;
  r.me.next = 3;
  Object.assign(r.me, { x: crossing(r.city, r.path[3]).x, z: crossing(r.city, r.path[3]).z });
  assert.equal(R.standing(r), 3);
  r.cars[5].wreck = true;
  assert.equal(R.standing(r), 2);
});

test('out of time, or nobody left', () => {
  const r = street();
  r.clock = 0.05;
  const seen = run(r, {}, 0.1);
  assert.deepEqual(r.over, { won: false, how: 'time', place: 1 });
  assert.equal(r.clock, 0);
  assert.ok(whats(seen).includes('over'));
  const s = street();
  s.people = [];
  someone(s, 5);
  go(s.me, 15);
  run(s, {}, 0.5);
  assert.deepEqual([s.over.won, s.over.how], [true, 'streets']);
});

test('barrels give what they hold, once, and come back with something else', () => {
  const r = street();
  r.barrels = [{ ...from(r, 0), what: 'cash', back: 0 }];
  r.roll = () => 0;
  const seen = run(r, {}, 0.1);
  assert.deepEqual(
    seen.filter(e => e.what === 'perk').map(e => e.perk),
    ['cash'],
  );
  assert.equal(r.credits, 5500);
  assert.equal(r.barrels[0].what, 'repair');
  r.me.hp = 40;
  r.me.dents = [1, 0, 0, 0];
  assert.ok(r.barrels[0].back > 29.8);
  r.barrels[0].back = 0.3;
  run(r, {}, 0.25);
  assert.equal(r.me.hp, 40);
  run(r, {}, 0.1);
  assert.deepEqual([r.me.hp, r.me.dents[0]], [100, 0]);
  const s = street();
  s.barrels = [{ ...from(s, 0), what: 'time', back: 0 }];
  const c = s.clock;
  run(s, {}, STEP);
  close(s.clock, c + 20 - STEP);
  const t = street();
  t.barrels = [{ ...from(t, 0), what: 'turbo', back: 0 }];
  run(t, {}, STEP);
  assert.equal(t.perks.turbo, 14);
  const late = run(t, {}, 14.1);
  assert.deepEqual(
    late.filter(e => e.what === 'worn').map(e => e.perk),
    ['turbo'],
  );
  assert.deepEqual(t.perks, {});
  const u = street();
  u.barrels = [{ ...from(u, 0), what: 'cash', back: 0 }];
  u.me.y = 2;
  u.me.vy = 2;
  run(u, {}, STEP);
  assert.equal(u.credits, 5000, 'not from the air');
});

test('perks for the crowd', () => {
  const r = street();
  r.perks.magnet = 9;
  const p = someone(r, 12);
  const far = someone(r, 30);
  run(r, {}, 0.5);
  close(Math.hypot(p.x - r.me.x, p.z - r.me.z), 8.5, 0.2);
  assert.ok(Math.hypot(far.x - r.me.x, far.z - r.me.z) > 29);
  const s = street();
  s.perks.shock = 9;
  someone(s, 6);
  const out = someone(s, 9);
  s.roll = () => 0;
  const seen = run(s, {}, STEP);
  assert.equal(seen.find(e => e.what === 'fell').how, 'zap');
  assert.ok(whats(seen).includes('zap'));
  assert.deepEqual([s.killed, s.credits, s.people.includes(out)], [1, 5050, true]);
  const paces = ['frozen', 'quick', 'slow', null].map(perk => {
    const w = street();
    if (perk) w.perks[perk] = 9;
    const q = Object.assign(newPerson(0, 0, 0), from(w, 20, 5.4), { state: 'flee', clock: 9, angle: w.dir });
    const x = { ...q };
    w.people.push(q);
    run(w, {}, 0.5);
    return Math.hypot(q.x - x.x, q.z - x.z);
  });
  assert.equal(paces[0], 0);
  close(paces[1], paces[3] * 2.2, 0.05);
  close(paces[2], paces[3] * 0.35, 0.05);
  const big = street();
  const miss = street();
  for (const w of [big, miss]) {
    someone(w, 5, 0, 1.6);
    w.perks.frozen = 9;
    go(w.me, 15);
  }
  big.perks.big = 9;
  run(big, {}, 0.5);
  run(miss, {}, 0.5);
  assert.deepEqual([big.killed, miss.killed], [1, 0]);
});

test('slow world: rivals crawl, you do not', () => {
  const [a, b] = [0, 9].map(slow => {
    const r = street();
    if (slow) r.perks.slow = slow;
    const c = r.cars[1];
    const x = { x: c.x, z: c.z };
    run(r, { gas: 1 }, 1.5);
    return [Math.hypot(c.x - x.x, c.z - x.z), speedOf(r.me)];
  });
  assert.ok(b[0] < a[0] * 0.4 && b[0] > 0);
  close(a[1], b[1], 0.2);
});

test('hiccups make the car hop', () => {
  const r = street();
  r.perks.hops = 9;
  r.roll = () => 0;
  run(r, {}, STEP * 2);
  assert.ok(r.me.y > 0);
});

test('a tow sets a car back on the street, facing along the track', () => {
  const r = street();
  Object.assign(r.me, { x: r.mid.x + 3, vx: 9, spin: 2, y: 0 });
  R.tow(r, r.me);
  assert.equal(r.credits, 4900);
  assert.deepEqual(
    r.events.map(e => e.what),
    ['tow'],
  );
  assert.equal(tileAt(r.city, r.me.x, r.me.z), ROAD);
  assert.deepEqual([r.me.vx, r.me.vz, r.me.spin], [0, 0, 0]);
  const at = crossing(r.city, r.path[r.me.next]);
  assert.ok(Math.cos(Math.atan2(at.z - r.me.z, at.x - r.me.x) - r.me.angle) > 0.9 || Math.hypot(at.x - r.me.x, at.z - r.me.z) < 1);
  r.credits = 40;
  R.tow(r, r.me);
  assert.equal(r.credits, 0);
  const c = r.cars[1];
  c.next = 6;
  const on = crossing(r.city, r.path[6]);
  Object.assign(c, { x: on.x, z: on.z });
  R.tow(r, c);
  assert.equal(r.credits, 0);
  const to = crossing(r.city, r.path[7]);
  close(Math.cos(c.angle - Math.atan2(to.z - on.z, to.x - on.x)), 1, 0.01);
});

test('a rival comes for you if it feels like it, and only when you are near', () => {
  const r = street();
  const c = r.cars[1];
  c.spite = 1;
  c.mood = 0;
  Object.assign(c, from(r, 30));
  r.roll = () => 0;
  R.rival(r, c, STEP);
  assert.equal(c.prey, true);
  assert.ok(c.mood >= 6);
  c.angle = r.dir + Math.PI;
  const act = R.rival(r, c, STEP);
  close(act.steer, 0, 0.05);
  assert.equal(act.gas, 1);
  // A chance of a quarter is 25 numbers in a hundred, from 0 to 24.
  r.grade = 1;
  for (const [number, comes] of [
    [24, true],
    [25, false],
  ]) {
    c.mood = 0;
    r.roll = () => number;
    R.rival(r, c, STEP);
    assert.equal(c.prey, comes);
  }
  c.mood = 0;
  r.roll = () => 99;
  R.rival(r, c, STEP);
  assert.equal(c.prey, false);
  c.mood = 0;
  r.roll = () => 0;
  Object.assign(c, crossing(r.city, r.path[6]));
  R.rival(r, c, STEP);
  assert.equal(c.prey, false);
});

test('a rival against a wall backs out, and is towed when that does not help', () => {
  const r = street();
  const c = r.cars[1];
  Object.assign(c, { back: 0, stuck: 1.25 });
  assert.deepEqual([R.rival(r, c, STEP).gas, c.tries], [-1, 1]);
  assert.ok(c.back > 1 && c.back < 1.3);
  Object.assign(c, { back: 0, stuck: 1.25, y: 0 });
  R.rival(r, c, STEP);
  assert.deepEqual([c.tries, c.y], [0, 1.2]);
  c.tries = 1;
  go(c, 10);
  R.rival(r, c, STEP);
  assert.equal(c.tries, 0);
});

test('a rival that was knocked off the track finds its way back', () => {
  const r = street();
  const c = r.cars[1];
  c.mood = 1e9;
  const n = r.city.xs.length * r.city.ys.length - 1;
  const far = crossing(r.city, n);
  Object.assign(c, { x: far.x, z: far.z, next: 1 });
  for (let k = 0; k < 60 * 90 && c.done === 0; k++) {
    r.clock = 99;
    R.tick(r, {}, STEP);
  }
  assert.ok(c.done > 0);
});

test('it ends once: what comes after changes nothing', () => {
  const r = street();
  r.clock = -20;
  r.me.next = 0;
  r.me.laps = r.laps - 1;
  const at = crossing(r.city, r.path[0]);
  Object.assign(r.me, { x: at.x, z: at.z });
  run(r, {}, STEP);
  assert.equal(r.over.how, 'laps');
});

// Limits, to the hair. `still` is one look at a street in which no time passes, so what is placed exactly stays exact.
const still = (r, input = {}) => {
  R.tick(r, input, 0);
  return r.events.splice(0);
};

const at0 = (r, x, z) => ({ x: r.me.x + x, z: r.me.z + z });
const here = (r, x, z, look = 0) => {
  const p = Object.assign(newPerson(0, 0, look), at0(r, x, z), { state: 'stay' });
  p.goal = { x: p.x, z: p.z };
  r.people.push(p);
  return p;
};

test('the grid to the centimetre, whichever way the street runs', () => {
  for (const corners of [
    [
      [1, 1],
      [4, 1],
      [4, 4],
      [1, 4],
    ],
    [
      [1, 1],
      [1, 4],
      [4, 4],
      [4, 1],
    ],
    [
      [4, 4],
      [1, 4],
      [1, 1],
      [4, 1],
    ],
  ]) {
    const r = start({ corners });
    const a = crossing(r.city, r.path[0]);
    const b = crossing(r.city, r.path[1]);
    const dx = Math.sign(b.x - a.x);
    const dz = Math.sign(b.z - a.z);
    [...r.cars.slice(1), r.me].forEach((c, k) => {
      const on = 24 - 4 * k;
      const side = k % 2 ? 1.9 : -1.9;
      close(c.x, a.x + dx * on - dz * side);
      close(c.z, a.z + dz * on + dx * side);
      close(Math.cos(c.angle), dx);
      close(Math.sin(c.angle), dz);
    });
    assert.deepEqual([r.events, r.blood, r.perks, r.over], [[], [], {}, null]);
  }
  assert.deepEqual(R.PARTS, ['engine', 'armour', 'ram']);
  const { city } = start();
  const last = city.xs.length * city.ys.length - 1;
  assert.ok(
    R.lap(city, [
      [0, 0],
      [99, 99],
    ]).includes(last),
  );
  assert.ok(
    R.lap(city, [
      [0, 0],
      [99, 99],
    ]).every(n => n <= last),
  );
});

test('what stands in the street, to the metre', () => {
  for (const e of EVENTS) {
    const r = start({ ...e, rivals: event().rivals });
    assert.ok(r.things.every(t => t.turn >= 0 && t.turn < 6.28));
    const middles = new Map();
    for (let n = 0; n < r.city.xs.length * r.city.ys.length; n++)
      for (const [i, j] of [
        [1, 0],
        [0, 1],
      ]) {
        const a = crossing(r.city, n);
        const m = n + i + j * r.city.xs.length;
        if (m >= r.city.xs.length * r.city.ys.length) continue;
        const b = crossing(r.city, m);
        middles.set(`${(a.x + b.x) / 2} ${(a.z + b.z) / 2}`, Math.hypot(b.x - a.x, b.z - a.z));
      }
    for (const p of r.ramps) {
      const s = Math.sin(p.angle) > 0.5;
      const long = [-2, 2].map(k => middles.get(s ? `${p.x + k} ${p.z}` : `${p.x} ${p.z + k}`)).filter(Boolean);
      assert.ok(long.length && Math.max(...long) > 32, 'a ramp needs a long street');
    }
  }
});

test('style, at its limits', () => {
  const { me } = street();
  me.angle = 0;
  Object.assign(me, { y: 0.3, vx: 10, vz: 0 });
  assert.deepEqual(R.style(me), []);
  Object.assign(me, { y: 0, vx: -3 });
  assert.deepEqual(R.style(me), []);
  Object.assign(me, { vx: 0, vz: 5 });
  assert.deepEqual(R.style(me), []);
  me.vz = 5.01;
  assert.deepEqual(R.style(me), ['side']);
  Object.assign(me, { vx: 4.5, vz: 3.968626966596886 });
  assert.equal(speedOf(me), 6);
  assert.deepEqual(R.style(me), []);
});

test('someone who falls leaves blood where they stood, and frightens those within 14 metres', () => {
  const r = street();
  r.time = 7;
  const p = here(r, 2, 0, 1);
  const spots = [
    [16, 0],
    [15.5, 0],
    [2, 14],
    [2, 13.5],
  ].map(([x, z]) => here(r, x, z));
  go(r.me, 15);
  const seen = still(r);
  const gone = seen.find(e => e.what === 'fell');
  const pay = seen.find(e => e.what === 'pay');
  assert.deepEqual([gone.x, gone.z, pay.x, pay.z], [p.x, p.z, p.x, p.z]);
  assert.deepEqual(r.blood, [{ x: p.x, z: p.z, at: 7 }]);
  assert.deepEqual(
    spots.map(q => q.state),
    ['stay', 'flee', 'stay', 'flee'],
  );
});

test('a blast flings nobody along with the car, and pays no style', () => {
  const r = street();
  r.things = [{ what: 'petrol', ...at0(r, -2, 0), turn: 0, down: false }];
  const p = here(r, -5, 5);
  go(r.me, -15);
  const seen = still(r);
  const bang = seen.find(e => e.what === 'blast');
  const gone = seen.find(e => e.what === 'fell');
  const pay = seen.find(e => e.what === 'pay' && e.chain);
  assert.deepEqual([bang.x, bang.z], [r.things[0].x, r.things[0].z]);
  assert.deepEqual([gone.how, gone.vx, gone.vz, gone.x, pay.pay, pay.ways], ['blast', 0, 0, p.x, 50, []]);
});

test('exactly enough credits pay for a rebuild', () => {
  const r = street({ credits: 600 });
  R.damage(r, r.me, 999, 0, null);
  assert.deepEqual([r.credits, r.over, r.events[0].paid], [0, null, true]);
  const s = street({ credits: 599 });
  R.damage(s, s.me, 999, 0, null);
  assert.equal(s.events[0].paid, false);
});

test('side by side you are ahead, and a gate is reached within nine metres', () => {
  const r = street();
  const c = r.cars[1];
  Object.assign(c, { x: r.me.x, z: r.me.z });
  assert.equal(R.standing(r), 1);
  c.x++;
  assert.equal(R.standing(r), 2);
  const s = street();
  const g = crossing(s.city, s.path[1]);
  Object.assign(s.me, { x: g.x + 9, z: g.z });
  still(s);
  assert.equal(s.me.done, 0);
  s.me.x -= 0.01;
  still(s);
  assert.equal(s.me.done, 1);
});

test('a tow is on the house for rivals', () => {
  const r = street({ credits: 500 });
  R.tow(r, r.cars[1]);
  assert.deepEqual([r.credits, r.events], [500, []]);
});

test('what a rival thinks, at its limits', () => {
  const r = street();
  const c = r.cars[1];
  const b = crossing(r.city, r.path[1]);
  const set = more =>
    Object.assign(
      c,
      { x: r.mid.x, z: r.mid.z, angle: 0, vx: 0, vz: 0, next: 1, back: 0, stuck: 0, tries: 0, mood: 9, prey: false, home: null },
      more,
    );
  r.me.x = r.me.z = 9999;
  set({ mood: 0 });
  R.rival(r, c, 0);
  assert.ok(c.mood >= 6);
  set({ vx: 1.2 });
  R.rival(r, c, 0.1);
  assert.equal(c.stuck, 0);
  set({ vx: 1.19 });
  R.rival(r, c, 0.1);
  assert.equal(c.stuck, 0.1);
  set({ stuck: 1.2 });
  R.rival(r, c, 0);
  assert.equal(c.back, 0);
  set({ stuck: 1.21 });
  R.rival(r, c, 0);
  assert.equal(c.back, 1.3);
  set({ vx: 9, tries: 1 });
  R.rival(r, c, 0);
  assert.equal(c.tries, 1);
  set({ vx: 9.1, tries: 1 });
  R.rival(r, c, 0);
  assert.equal(c.tries, 0);
  assert.deepEqual([b.z, crossing(r.city, r.path[2]).z], [r.mid.z, r.mid.z], 'the street runs east, and on');
  c.tune.top = 20 / R.GRADES[1].pace;
  const max = c.tune.top * R.GRADES[1].pace;
  const gas = (vx, angle = 0) => {
    set({ vx: Math.cos(angle) * vx, vz: Math.sin(angle) * vx, angle });
    return R.rival(r, c, 0).gas;
  };
  assert.equal(gas(max), 1);
  assert.equal(gas(max + 0.01), 0);
  assert.equal(gas(max + 2), 0);
  assert.equal(gas(max + 2.01), -1);
  assert.equal(gas(12, -0.6), 1);
  assert.equal(gas(12, -0.61), -1);
  assert.equal(gas(7, -1.2), 1);
  assert.equal(gas(7, -1.21), 0);
  assert.equal(gas(7.01, -1.21), -1);
});

test('down to earth', () => {
  for (const [vy, y, heard] of [
    [0, 0.8125, 1],
    [0.25, 0.75, 0],
  ]) {
    const r = street();
    Object.assign(r.me, { y, vy });
    R.tick(r, {}, 0.25);
    assert.equal(r.me.y, 0);
    assert.equal(r.me.vy, 0);
    assert.equal(r.events.filter(e => e.what === 'land').length, heard, `${vy}`);
  }
  const r = street();
  Object.assign(r.cars[1], { y: 0.8125, vy: 0 });
  R.tick(r, {}, 0.25);
  assert.equal(r.events.find(e => e.what === 'land').mine, false);
});

test('a ramp, at its edges and askew', () => {
  const jump = (at, ramp, vx, vz = 0, who = 0) => {
    const r = street();
    const c = r.cars[who];
    Object.assign(c, at, { vx, vz, angle: Math.atan2(vz, vx) });
    r.ramps = [{ angle: 0, ...ramp }];
    return still(r).find(e => e.what === 'jump');
  };
  assert.ok(jump({ x: 41.9, z: 40 }, { x: 40, z: 40 }, 8));
  assert.ok(!jump({ x: 42, z: 40 }, { x: 40, z: 40 }, 8));
  assert.ok(jump({ x: 40, z: 1.8 }, { x: 40, z: 0 }, 8));
  assert.ok(!jump({ x: 40, z: 1.9 }, { x: 40, z: 0 }, 8));
  assert.ok(!jump({ x: 40, z: 40 }, { x: 40, z: 40 }, 7));
  assert.ok(jump({ x: 40, z: 40 }, { x: 40, z: 40 }, 7.1));
  const askew = { x: 40, z: 40, angle: Math.PI / 4 };
  assert.equal(jump({ x: 40, z: 40 }, askew, 8, 8).mine, true);
  assert.ok(!jump({ x: 41.6, z: 41.6 }, askew, 8, 8));
  assert.ok(!jump({ x: 41.5, z: 38.5 }, askew, 8, 8));
  assert.ok(!jump({ x: 40, z: 40 }, askew, 8, -8));
  assert.equal(jump({ x: 40, z: 40 }, askew, 8, 8, 1).mine, false);
});

test("a knock at four metres a second is nothing, and a rival's crash is its own", () => {
  const knock = (vx, who = 0) => {
    const r = street();
    const c = r.cars[who];
    Object.assign(c, { x: 410, z: r.me.z, angle: 0, vx, vz: 0, y: 0 });
    if (who) c.x = 412 + c.tune.wide / 2 - c.tune.long / 2;
    return still(r).find(e => e.what === 'crash');
  };
  assert.equal(knock(4), undefined);
  assert.equal(knock(4.1).mine, true);
  assert.equal(knock(9, 1).mine, false);
});

test('the clock of a race, and what stops exactly now', () => {
  const r = street();
  R.tick(r, {}, 0.25);
  assert.equal(r.time, 0.25);
  r.perks.turbo = 0.25;
  r.events.length = 0;
  R.tick(r, {}, 0.25);
  assert.ok(whats(r.events).includes('worn'));
  r.clock = 0.25;
  R.tick(r, {}, 0.25);
  assert.equal(r.over.how, 'time');
  const s = street({ credits: 0 });
  s.me.hp = 50;
  s.me.dents = [0.5, 0, 0, 0];
  R.tick(s, { mend: true }, 0.25);
  assert.deepEqual([s.me.hp, s.me.dents[0]], [50, 0.5]);
  const t = street();
  t.me.dents = [0.5, 0, 0, 0];
  R.tick(t, { mend: true }, 0.25);
  assert.equal(t.me.dents[0], 0.5, 'nothing to mend');
});

test('cars that meet, at their limits', () => {
  const meet = (va, vb, y = 0, who) => {
    const r = street({ foes: 2 });
    const a = who ? r.cars[1] : r.me;
    const b = r.cars[2];
    for (const c of r.cars) c.back = 0;
    if (who) Object.assign(r.me, { x: r.me.x - 30 });
    Object.assign(a, { x: r.mid.x, z: r.mid.z, angle: 0, vx: va, vz: 0, y, vy: 0 });
    Object.assign(b, { x: r.mid.x + 4, z: r.mid.z, angle: Math.PI, vx: -vb, vz: 0, tune: { ...b.tune, heavy: a.tune.heavy } });
    const was = [a.hp, b.hp];
    const seen = still(r);
    return { crash: seen.find(e => e.what === 'crash'), mine: was[0] - a.hp, his: was[1] - b.hp, x: (a.x + b.x) / 2, z: a.z, seen };
  };
  assert.ok(meet(3, 0).crash);
  assert.ok(!meet(2.9, 0).crash);
  assert.ok(meet(9, 0, 1.2).crash);
  assert.ok(!meet(9, 0, 1.21).crash);
  const m = meet(8, 8);
  close(m.his * 0.45, m.mine);
  close(m.crash.x, m.x);
  close(m.crash.z, m.z);
  assert.equal(m.crash.mine, true);
  const o = meet(9, 9, 0, 1);
  assert.equal(o.crash.mine, false);
  assert.ok(!o.seen.some(e => e.what === 'pay'));
});

test('who jumps aside, and whom perks reach, at their limits', () => {
  const sees = (x, z, angle) => {
    const r = street();
    r.roll = () => 0;
    const p = here(r, x, z);
    p.state = 'walk';
    r.me.angle = angle;
    go(r.me, 30);
    still(r);
    return p.state === 'flee';
  };
  assert.deepEqual([sees(25, 0, 0), sees(26, 0, 0), sees(0, 25, Math.PI / 2), sees(0, 26, Math.PI / 2)], [true, false, true, false]);
  const pulled = x => {
    const r = street();
    r.perks.magnet = 9;
    Object.assign(r.me, { y: 3, vy: 0 });
    const p = here(r, x, 0);
    const was = p.x;
    R.tick(r, {}, STEP);
    return p.x !== was;
  };
  assert.deepEqual([0.5, 1, 1.5, 21.5, 22].map(pulled), [false, false, true, true, false]);
  const zap = x => {
    const r = street();
    r.perks.shock = 9;
    r.roll = () => 0;
    const p = here(r, x, 0);
    const e = still(r).find(e => e.what === 'zap');
    return e ? e.x === p.x && e.z === p.z : null;
  };
  assert.deepEqual([7.9, 8].map(zap), [true, null]);
  const under = (y, v) => {
    const r = street();
    r.me.y = y;
    here(r, 2, 0);
    go(r.me, v);
    return still(r).some(e => e.what === 'fell');
  };
  assert.deepEqual([under(1.5, 9), under(1.51, 9), under(0, 4), under(0, 4.01)], [true, false, false, true]);
});

test('things and barrels, at their limits', () => {
  const breaks = (y, v, who = 0) => {
    const r = street();
    const c = r.cars[who];
    Object.assign(c, { x: r.mid.x, z: r.mid.z, angle: 0, y });
    if (who) r.me.x -= 30;
    go(c, v);
    r.things = [{ what: 'bin', x: r.mid.x + 2, z: r.mid.z, turn: 0, down: false }];
    return still(r).find(e => e.what === 'broke');
  };
  assert.ok(breaks(1.5, 9));
  assert.ok(!breaks(1.51, 9));
  assert.equal(breaks(0, 2.5).mine, true);
  assert.ok(!breaks(0, 2.49));
  assert.equal(breaks(0, 9, 1).mine, false);
});

test('a blast dents the side it comes from', () => {
  for (const [x, side] of [
    [2, 0],
    [-2, 2],
  ]) {
    const r = street();
    r.things = [{ what: 'petrol', ...at0(r, x, 0), turn: 0, down: false }];
    go(r.me, 5 * x);
    still(r);
    assert.deepEqual(
      r.me.dents.map(d => d > 0),
      [0, 1, 2, 3].map(k => k === side),
    );
  }
});

test('a dent is where the knock came from, whichever way you drive', () => {
  for (const angle of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const r = street();
    const c = r.cars[1];
    const { me } = r;
    Object.assign(me, { angle });
    Object.assign(c, { x: me.x + Math.cos(angle) * 4, z: me.z + Math.sin(angle) * 4, angle, back: 0 });
    go(me, 15);
    still(r);
    assert.deepEqual(
      [me, c].map(car => car.dents.map(d => d > 0)),
      [
        [true, false, false, false],
        [false, false, true, false],
      ],
      `${angle}`,
    );
  }
  for (const turn of [1, -1]) {
    const r = street();
    r.me.angle = r.dir + (turn * Math.PI) / 2;
    go(r.me, 18);
    for (let n = 0; n < 90 && !r.events.some(e => e.what === 'crash'); n++) R.tick(r, {}, STEP);
    assert.deepEqual(
      r.me.dents.map(d => d > 0),
      [true, false, false, false],
      `${turn}`,
    );
  }
});

// Beside the water: the car on the last dry metres before a tile of water, pointing at it.
const shore = (r, car = r.me) => {
  const { city } = r;
  for (let z = 0; z < 400; z++)
    for (let x = 0; x < 400; x++)
      if (tileAt(city, (x + 0.5) * TILE, (z + 0.5) * TILE) === ROAD && tileAt(city, (x - 0.5) * TILE, (z + 0.5) * TILE) === WATER) {
        Object.assign(car, { x: (x + 0.5) * TILE, z: (z + 0.5) * TILE, angle: Math.PI, vx: -15, vz: 0, spin: 0, y: 0, vy: 0 });
        return car;
      }
};

test('the water is a wall until it is opened', () => {
  const r = street();
  shore(r);
  const seen = whats(run(r, { gas: 1 }, 2));
  assert.equal(r.sinks, 0);
  assert.ok(seen.includes('crash') && !seen.includes('overboard'));
  assert.notEqual(tileAt(r.city, r.me.x, r.me.z), WATER);
});

test('with open water a car falls in, sinks, and is back on the street after the time asked for, for free', () => {
  for (const seconds of [1, 3]) {
    const r = street();
    r.sinks = seconds;
    shore(r);
    const before = r.credits;
    const seen = [];
    let gone = 0;
    let low = 0;
    for (let n = 0; n < 60 * (seconds + 2) && !seen.some(e => e.what === 'ashore'); n++) {
      R.tick(r, { gas: 1 }, STEP);
      seen.push(...r.events.splice(0));
      if (r.me.lost) {
        gone++;
        low = Math.min(low, r.me.y);
      }
    }
    const list = seen.filter(e => ['overboard', 'splash', 'ashore', 'tow'].includes(e.what));
    assert.deepEqual(whats(list), ['overboard', 'splash', 'ashore']);
    assert.deepEqual(list[0], { what: 'overboard', mine: true, seconds });
    assert.ok(list[1].mine && list[2].mine);
    close(gone * STEP, seconds, 0.04);
    close(low, R.SURFACE - 1.2 * (seconds - 0.2), 0.2);
    assert.equal(r.credits, before);
    assert.equal(tileAt(r.city, r.me.x, r.me.z), ROAD);
    assert.equal(r.me.lost, 0);
    assert.equal(speedOf(r.me), 0);
    assert.ok(r.me.y > 0);
    assert.deepEqual([list[2].x, list[2].z], [r.me.x, r.me.z]);
  }
});

test("in the water a car can't be driven, drifts to a stop, and a tow still brings it out at once", () => {
  const at = steer => {
    const r = street();
    r.sinks = 5;
    shore(r);
    run(r, { gas: 1, steer }, 1.5);
    return r;
  };
  const a = at(0);
  const b = at(0);
  assert.ok(a.me.lost > 0);
  const { angle, x } = a.me;
  run(a, { gas: 1, steer: 1 }, 1);
  run(b, {}, 1);
  assert.deepEqual([a.me.x, a.me.angle], [b.me.x, angle]);
  assert.ok(a.me.x < x);
  const v = a.me.vx;
  const w = (a.me.vz = 2);
  R.tick(a, {}, 0.1);
  close(a.me.vx, v * Math.exp(-0.15));
  close(a.me.vz, w * Math.exp(-0.15));
  R.tow(a, a.me);
  assert.equal(a.me.lost, 0);
  assert.equal(a.credits, b.credits - R.TOW);
});

test('a car in the air over the water falls in only when it comes down, and houses stay walls', () => {
  const r = street();
  r.sinks = 2;
  shore(r);
  Object.assign(r.me, { x: r.me.x - TILE, y: 1, vy: 0, vx: 0 });
  assert.equal(tileAt(r.city, r.me.x, r.me.z), WATER);
  R.tick(r, {}, STEP);
  assert.equal(r.me.lost, 0);
  const seen = whats(run(r, {}, 1));
  assert.ok(seen.includes('overboard'));
  assert.ok(r.me.lost > 0);
  const q = street();
  const h = q.city.buildings[0];
  q.sinks = 2;
  Object.assign(q.me, { x: h.x * TILE - 1.2, z: (h.y + 0.5) * TILE, angle: 0, vx: 15, vz: 0 });
  assert.ok(whats(run(q, {}, 0.3)).includes('crash'));
});

test('a rival that falls in comes back too, and a wreck stays under', () => {
  const r = street({ foes: 1 });
  const foe = shore(r, r.cars[1]);
  r.sinks = 1;
  const seen = run(r, {}, 3).filter(e => ['overboard', 'ashore'].includes(e.what));
  assert.deepEqual(seen.map(e => [e.what, e.mine]).slice(0, 2), [
    ['overboard', false],
    ['ashore', false],
  ]);
  assert.equal(foe.wreck, false);
  const q = street({ foes: 2 });
  const gone = shore(q, q.cars[1]);
  q.sinks = 1;
  gone.wreck = true;
  const later = whats(run(q, {}, 4));
  assert.ok(later.includes('overboard') && !later.includes('ashore'));
  assert.equal(gone.lost, 1);
  assert.ok(gone.y < -2);
});

test('in the water a car drifts as far as its pace takes it, and is out the moment the time is up', () => {
  const r = street();
  r.sinks = 9;
  Object.assign(r.me, { x: -5 * TILE, z: 5 * TILE, y: -1, vx: 4, vz: 2, vy: 0, lost: 1 });
  R.tick(r, {}, 0.5);
  close(r.me.x, -5 * TILE + 4 * Math.exp(-0.75) * 0.5);
  close(r.me.z, 5 * TILE + 2 * Math.exp(-0.75) * 0.5);
  close(r.me.y, -1.6);
  assert.equal(r.me.lost, 0.5);
  r.events.length = 0;
  R.tick(r, {}, 0.5);
  assert.equal(r.me.lost, 0);
  assert.ok(whats(r.events).includes('ashore'));
});

test('while the water is closed nobody goes overboard, wherever they are', () => {
  const r = street();
  Object.assign(r.me, { x: -5 * TILE, z: 5 * TILE, vx: 0, vz: 0 });
  assert.ok(!whats(run(r, {}, STEP)).includes('overboard'));
});

test("a rival in the water waits there: it neither drives nor calls a tow, and its splash isn't yours", () => {
  const r = street({ foes: 1 });
  const foe = shore(r, r.cars[1]);
  r.sinks = 6;
  const seen = run(r, {}, 4);
  assert.deepEqual(
    seen.filter(e => e.what === 'splash').map(e => e.mine),
    [false],
  );
  assert.ok(foe.lost > 0);
  assert.equal(foe.back, 0);
  assert.ok(foe.stuck < 0.1, `${foe.stuck}`);
});
