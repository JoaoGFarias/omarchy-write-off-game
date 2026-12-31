// A race: five rivals, a crowd, a clock, and three ways to win: finish the laps, wreck every rival, or clear the streets.
// No drawing in here. What happens is told through r.events. build.mjs puts this file into index.html without `import` lines and the word `export`.
import { BUILDING, PAVEMENT, WATER, WAYS, buildCity, crossing, dice, nearestCrossing, onward, route, tileAt } from './city.js';
import { CARS, ahead, collide, drive, harm, hitWalls, newCar, spec, speedOf } from './motor.js';
import { GIRTH, doorstep, dodge, newPerson, scare, stroll, struck, tread } from './crowd.js';

export const FALL = 13;
export const CHAIN = 3;
export const REBUILD = 600;
export const TOW = 100;
export const MEND = 3; // MEND: credits for one point of health
// What each kind of person pays, in the order of LOOKS: anyone, a suit, a docker, a pensioner.
export const FARES = [50, 75, 60, 150];
// Things in the street that break. r: how wide. tough: how much pace it takes off a car.
export const THINGS = {
  lamp: { r: 0.3, tough: 2, pay: 30 },
  bin: { r: 0.4, tough: 0.5, pay: 10 },
  stall: { r: 1.2, tough: 1.5, pay: 40 },
  booth: { r: 0.7, tough: 2.5, pay: 50 },
  petrol: { r: 0.5, tough: 1, pay: 60 },
};

// Perks and how long they last, in seconds; 0 for what happens at once.
export const PERKS = {
  repair: 0,
  time: 0,
  cash: 0,
  turbo: 14,
  spikes: 20,
  slow: 9,
  magnet: 15,
  heavy: 18,
  shock: 12,
  frozen: 9,
  big: 18,
  bouncy: 15,
  hops: 12,
  ice: 10,
  quick: 14,
};

export const GRADES = [
  { pace: 0.82, spite: 0.12, clock: 1.4 },
  { pace: 0.97, spite: 0.25, clock: 1 },
  { pace: 1.1, spite: 0.4, clock: 0.8 },
];
export const PARTS = ['engine', 'armour', 'ram']; // what can be bought, each up to TOP times
export const TOP = 4;

const tell_ = (r, what, more) => r.events.push({ what, ...more });
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const within = (a, b, far) => gap(a, b) < far;
const turned = a => Math.atan2(Math.sin(a), Math.cos(a));

// A lap: the corners of a track, as [across, down] in streets, joined through the streets.
export function lap(city, corners) {
  const at = corners.map(([i, j]) => Math.min(i, city.xs.length - 1) + Math.min(j, city.ys.length - 1) * city.xs.length);
  const path = [];
  at.forEach((n, k) => path.push(...route(city, n, at[(k + 1) % at.length]).slice(0, -1)));
  return path;
}

// event: { seed, corners, laps, people, rivals: [{ name, kind, spite }], clock, skill: how good the rivals' cars are, 1 as they left the works }. own: { parts, credits }.
export function newRace(event, own, grade, seed) {
  const city = buildCity(event.seed);
  const roll = dice(seed);
  const path = lap(city, event.corners);
  const a = crossing(city, path[0]);
  const b = crossing(city, path[1]);
  const dir = Math.atan2(b.z - a.z, b.x - a.x);
  const cos = Math.cos(dir);
  const sin = Math.sin(dir);
  const r = {
    city,
    roll,
    path,
    laps: event.laps,
    grade,
    time: 0,
    count: 3,
    clock: event.clock * GRADES[grade].clock,
    credits: own.credits,
    parts: { ...own.parts },
    perks: {},
    chain: 0,
    chained: 0,
    sinks: 0,
    events: [],
    over: null,
    people: [],
    things: [],
    ramps: [],
    barrels: [],
    blood: [],
    killed: 0,
    wrecks: 0,
    cars: [],
  };
  // The grid: two by two, you at the back.
  const grid = [...event.rivals, null];
  grid.forEach((who, k) => {
    const on = 24 - k * 4;
    const side = k % 2 ? 1.9 : -1.9;
    const car = newCar(who ? who.kind : 'coupe', a.x + cos * on - sin * side, a.z + sin * on + cos * side, dir);
    Object.assign(car, {
      name: who?.name ?? null,
      spite: who?.spite ?? 0,
      y: 0,
      vy: 0,
      lost: 0,
      next: 1,
      laps: 0,
      done: 0,
      stuck: 0,
      back: 0,
      mood: 0,
      prey: false,
      home: null,
      dents: [0, 0, 0, 0],
    });
    if (who) {
      const k = CARS[who.kind];
      const s = event.skill;
      car.tune = { ...k, push: k.push * s, top: k.top * (1 + (s - 1) * 0.6), grip: k.grip * s, hp: k.hp * s };
      car.hp = car.tune.hp;
      r.cars.push(car);
    } else {
      r.me = car;
      r.cars.unshift(car);
    }
  });
  dress(r);
  retune(r);
  r.me.hp = spec(r.me).hp;
  while (r.people.length < event.people) {
    // Two in three stand near the track, the others anywhere.
    const n = roll(3) ? path[roll(path.length)] : roll(city.xs.length * city.ys.length);
    const c = crossing(city, n);
    const at = doorstep(city, c.x, c.z, 6, 46, roll);
    if (at && !within(at, r.me, 25))
      r.people.push(newPerson(at.x + roll(20) / 10 - 1, at.z + roll(20) / 10 - 1, roll(4), (roll(4) * Math.PI) / 2));
  }
  r.crowd = r.people.length;
  return r;
}

// Lamps, bins, stalls and the rest along the pavements; ramps and barrels in the streets.
function dress(r) {
  const { city, roll } = r;
  const kinds = ['lamp', 'lamp', 'bin', 'bin', 'stall', 'booth', 'petrol'];
  for (const n of Array(city.xs.length * city.ys.length).keys())
    for (const way of [0, 1]) {
      const m = onward(city, n, way);
      const [dx, dz] = WAYS[way];
      if (m === -1) continue; // no street here: the river, or the edge
      const a = crossing(city, n);
      const b = crossing(city, m);
      const long = b.x - a.x + b.z - a.z;
      const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
      for (let d = 10; d < long - 8; d += 9)
        for (const s of [-5.4, 5.4]) {
          const x = a.x + dx * d - dz * s;
          const z = a.z + dz * d + dx * s;
          if (roll(5) < 3 && tileAt(city, x, z) === PAVEMENT)
            r.things.push({ what: kinds[roll(kinds.length)], x, z, turn: roll(628) / 100, down: false });
        }
      const luck = roll(10);
      const side = roll(2) ? 2 : -2;
      if (luck < 3 && long > 32) r.ramps.push({ x: mid.x - dz * side, z: mid.z + dx * side, angle: dx ? 0 : Math.PI / 2 });
      if (luck > 2)
        r.barrels.push({
          x: mid.x + dx * 7 - dz * side,
          z: mid.z + dz * 7 + dx * side,
          what: Object.keys(PERKS)[roll(Object.keys(PERKS).length)],
          back: 0,
        });
    }
}

// Your car as the parts and perks make it.
export function retune(r) {
  const base = CARS.coupe;
  const { engine, armour, ram } = r.parts;
  const p = r.perks;
  r.me.tune = {
    ...base,
    push: (base.push + engine * 1.6) * (p.turbo ? 1.7 : 1),
    top: (base.top + engine * 1.8) * (p.turbo ? 1.35 : 1),
    hp: base.hp + armour * 30,
    grip: base.grip * (p.ice ? 0.14 : 1) + engine * 0.2,
    heavy: (base.heavy + armour * 0.12 + ram * 0.1) * (p.heavy ? 4 : 1),
    ram: (1 + ram * 0.35) * (p.spikes ? 3 : 1),
    bounce: p.bouncy ? 2.3 : 1.25,
  };
}

const ram = car => car.tune.ram ?? 1;
// Credits for you, and seconds on the clock.
function earn(r, pay, seconds, at, more) {
  r.credits += pay;
  r.clock += seconds;
  tell_(r, 'pay', { pay, seconds, x: at.x, z: at.z, ...more });
}

// The ways you hit someone, each worth more: backwards, sideways, in the air.
export function style(car) {
  const v = speedOf(car);
  const on = ahead(car);
  const out = [];
  if (car.y > 0.3) out.push('air');
  if (on < -3) out.push('back');
  else if (Math.abs(on) < v * 0.75 && v > 5) out.push('side');
  return out;
}

export const WORTH = { air: 3, back: 2, side: 1.5 };
function fell(r, p, car, how) {
  const at = { x: p.x, z: p.z };
  const push = how === 'car' ? car : { vx: 0, vz: 0 };
  r.people.splice(r.people.indexOf(p), 1);
  r.blood.push({ ...at, at: r.time });
  if (r.blood.length > 90) r.blood.shift();
  for (const q of r.people) if (Math.abs(q.x - p.x) < 14 && Math.abs(q.z - p.z) < 14) scare(q, p.x, p.z, 4);
  const mine = car === r.me;
  tell_(r, 'fell', { ...at, look: p.look, angle: p.angle, vx: push.vx, vz: push.vz, how, mine });
  if (!mine) return;
  r.killed++;
  r.chain = Math.min(r.chain + 1, 10);
  r.chained = CHAIN;
  const ways = how === 'car' ? style(car) : [];
  const pay = Math.round(FARES[p.look] * r.chain * ways.reduce((k, w) => k * WORTH[w], 1));
  earn(r, pay, p.look === 3 ? 3 : 1.5, at, { chain: r.chain, ways, old: p.look === 3 });
}

// Takes health off a car, from a direction, by someone. A rival with none left is out of the race; you may be rebuilt, for money.
export function damage(r, car, much, from, by) {
  if (car !== r.me && by !== r.me) much *= 0.25; // rivals are kinder to each other
  if (car.wreck) return;
  car.hp = Math.max(0, car.hp - much);
  const side = Math.round((turned(from - car.angle) + 2 * Math.PI) / (Math.PI / 2)) % 4;
  car.dents[side] = Math.min(1, car.dents[side] + much / 45);
  if (car.hp) return;
  if (car === r.me) {
    const paid = r.credits >= REBUILD;
    tell_(r, 'rebuilt', { x: car.x, z: car.z, paid });
    if (!paid) {
      car.wreck = true;
      end(r, false, 'writeoff');
      return;
    }
    r.credits -= REBUILD;
    car.hp = spec(car).hp;
    car.dents = [0, 0, 0, 0];
    return;
  }
  car.wreck = true;
  r.wrecks++;
  tell_(r, 'wreck', { x: car.x, z: car.z, name: car.name, mine: by === r.me });
  if (by === r.me) earn(r, 1500, 25, car);
}

function blast(r, x, z, by) {
  const at = { x, z };
  tell_(r, 'blast', at);
  for (const p of [...r.people]) if (within(p, at, 7)) fell(r, p, by, 'blast');
  for (const c of r.cars)
    if (within(c, at, 9)) {
      const a = Math.atan2(c.z - z, c.x - x);
      const k = 1 - gap(c, at) / 9;
      c.vx += Math.cos(a) * 9 * k;
      c.vz += Math.sin(a) * 9 * k;
      c.vy = Math.max(c.vy, 6 * k);
      c.y = Math.max(c.y, 0.01);
      damage(r, c, 22 * k, Math.atan2(z - c.z, x - c.x), by);
    }
}

function end(r, won, how) {
  if (r.over) return;
  r.over = { won, how, place: standing(r) };
  tell_(r, 'over', r.over);
}

// How far a car has come: laps, then gates, then metres.
export function progress(r, car) {
  const c = crossing(r.city, r.path[car.next]);
  return car.done * 1000 - gap(car, c);
}

export function standing(r) {
  const mine = progress(r, r.me);
  return 1 + r.cars.filter(c => !c.wreck && progress(r, c) > mine).length;
}

function gates(r, car) {
  if (!within(car, crossing(r.city, r.path[car.next]), 9)) return;
  car.done++;
  car.next = (car.next + 1) % r.path.length;
  if (car === r.me) {
    r.clock += 1;
    tell_(r, 'gate', {});
  }
  if (car.next !== 1) return;
  car.laps++;
  if (car === r.me) {
    r.clock += 6;
    tell_(r, 'lap', { n: car.laps });
    if (car.laps === r.laps) end(r, true, 'laps');
  }
}

function give(r, what, at) {
  tell_(r, 'perk', { perk: what, x: at.x, z: at.z });
  if (what === 'repair') {
    r.me.hp = spec(r.me).hp;
    r.me.dents = [0, 0, 0, 0];
  } else if (what === 'time') r.clock += 20;
  else if (what === 'cash') r.credits += 500;
  else r.perks[what] = PERKS[what];
}

// Back onto the nearest street, pointing along the track.
function putBack(r, car) {
  const n = nearestCrossing(r.city, car.x, car.z);
  const c = crossing(r.city, n);
  const to = crossing(r.city, route(r.city, n, r.path[car.next])[1] ?? r.path[(car.next + 1) % r.path.length]);
  Object.assign(car, {
    x: c.x,
    z: c.z,
    y: 1.2,
    vy: 0,
    vx: 0,
    vz: 0,
    spin: 0,
    angle: Math.atan2(to.z - c.z, to.x - c.x),
    stuck: 0,
    back: 0,
    home: null,
    lost: 0,
  });
}

// The same by tow truck. For you, it costs a little.
export function tow(r, car) {
  putBack(r, car);
  if (car === r.me) {
    r.credits = Math.max(0, r.credits - TOW);
    tell_(r, 'tow', {});
  }
}

// What a rival does: races along the track, and now and then comes for you.
export function rival(r, car, dt) {
  const { roll, me } = r;
  const g = GRADES[r.grade];
  const v = speedOf(car);
  car.mood -= dt;
  if (car.mood <= 0) {
    car.mood = 6 + roll(60) / 10;
    car.prey = within(car, me, 70) && roll(100) < 100 * Math.min(0.9, g.spite * car.spite);
  }
  // Stuck against something: back out for a moment, and if that doesn't help, be towed.
  car.stuck = v < 1.2 && car.back <= 0 ? car.stuck + dt : Math.max(0, car.stuck - dt * 0.4);
  if (car.stuck > 1.2) {
    car.back = 1.3;
    car.stuck = 0;
    car.tries = (car.tries ?? 0) + 1;
    if (car.tries > 1) {
      car.tries = 0;
      tow(r, car);
    }
  }
  if (v > 9) car.tries = 0;
  if (car.back > 0) {
    car.back -= dt;
    return { gas: -1, steer: car.next % 2 ? 1 : -1 };
  }
  let to;
  let pace = spec(car).top * g.pace;
  if (car.prey && within(car, me, 45)) to = { x: me.x + me.vx * 0.4, z: me.z + me.vz * 0.4 };
  else {
    // Along the street towards the next gate, looking past it when it is close.
    const a = crossing(r.city, r.path[(car.next + r.path.length - 1) % r.path.length]);
    const b = crossing(r.city, r.path[car.next]);
    const c = crossing(r.city, r.path[(car.next + 1) % r.path.length]);
    const d = gap(car, b);
    const dx = Math.sign(b.x - a.x);
    const dz = Math.sign(b.z - a.z);
    const bend = (c.x - b.x) * dx + (c.z - b.z) * dz <= 0; // the track doesn't go straight on there
    // Far off the track: it works out a way back once, and follows that street by street.
    if (!car.home && !within(car, a, gap(a, b) + 14)) car.home = route(r.city, nearestCrossing(r.city, car.x, car.z), r.path[car.next]);
    if (car.home && within(car, crossing(r.city, car.home[0]), 9)) {
      car.home.shift();
      if (!car.home.length) car.home = null;
    }
    if (car.home) {
      to = crossing(r.city, car.home[0]);
      pace = Math.min(pace, 14);
    } else {
      const look = 9 + v * 0.45;
      if (within(car, b, look)) to = b;
      else to = dx ? { x: car.x + dx * look, z: b.z } : { x: b.x, z: car.z + dz * look };
    }
    if (bend) pace = Math.min(pace, 11 + Math.max(0, d - 8) * 0.55);
  }
  const off = turned(Math.atan2(to.z - car.z, to.x - car.x) - car.angle);
  if (Math.abs(off) > 0.6) pace = Math.min(pace, Math.abs(off) > 1.2 ? 5 : 9);
  return { gas: v > pace + 2 ? -1 : v > pace ? 0 : 1, steer: Math.max(-1, Math.min(1, off * 2.4)), hand: false };
}

// r.sinks: 0 while the water's edge is a wall; otherwise it is open, and a car that goes in is back on the street after that many seconds.
export const SURFACE = -0.3;
const solid = t => t === BUILDING;
const inWater = (r, car) => r.sinks > 0 && car.y <= 0 && tileAt(r.city, car.x, car.z) === WATER;
// It drops to the water, then goes under slowly, and stops drifting. A wreck stays there.
function sink(r, car, dt) {
  // Stryker disable EqualityOperator: a falling car never stands exactly at the surface
  const above = car.y > SURFACE;
  car.vy = above ? car.vy - FALL * dt : -1.2;
  car.y += car.vy * dt;
  car.vx *= Math.exp(-1.5 * dt);
  car.vz *= Math.exp(-1.5 * dt);
  car.x += car.vx * dt;
  car.z += car.vz * dt;
  // Stryker restore EqualityOperator
  // Stryker disable EqualityOperator: a falling car never stands exactly at the surface
  if (above && car.y <= SURFACE) tell_(r, 'splash', { x: car.x, z: car.z, mine: car === r.me });
  // Stryker restore EqualityOperator
  if (car.wreck) return;
  car.lost -= dt;
  if (car.lost <= 0) {
    putBack(r, car);
    tell_(r, 'ashore', { x: car.x, z: car.z, mine: car === r.me });
  }
}

function move(r, car, input, dt) {
  if (car.lost > 0) {
    sink(r, car, dt);
    return;
  }
  const was = { x: car.x, z: car.z };
  if (car.y > 0) {
    // in the air: it only flies on, and turns a little
    car.vy -= FALL * dt;
    car.y += car.vy * dt;
    car.angle += (car.spin + (input.steer ?? 0) * 0.5) * dt;
    car.x += car.vx * dt;
    car.z += car.vz * dt;
    if (car.y <= 0) {
      const hard = -car.vy;
      car.y = 0;
      car.vy = 0;
      if (hard > 3) tell_(r, 'land', { x: car.x, z: car.z, hard, mine: car === r.me });
    }
  } else {
    const k = spec(car);
    const weak = 0.6 + (0.4 * car.hp) / k.hp;
    const gas = input.gas ?? 0;
    drive(car, { ...input, gas: Math.min(gas, gas * weak) }, dt); // a battered car pulls less, but brakes as well as ever
    for (const p of r.ramps) {
      const dx = car.x - p.x;
      const dz = car.z - p.z;
      const along = dx * Math.cos(p.angle) + dz * Math.sin(p.angle);
      const side = dz * Math.cos(p.angle) - dx * Math.sin(p.angle);
      const v = car.vx * Math.cos(p.angle) + car.vz * Math.sin(p.angle);
      if (Math.abs(along) < 2 && Math.abs(side) < 1.9 && Math.abs(v) > 7) {
        car.vy = 2 + Math.abs(v) * 0.24;
        car.y = 0.05;
        tell_(r, 'jump', { x: car.x, z: car.z, mine: car === r.me });
        break;
      }
    }
  }
  const hard = hitWalls(r.city, car, r.sinks > 0 ? solid : undefined);
  if (inWater(r, car)) {
    car.lost = r.sinks;
    car.vy = 0;
    tell_(r, 'overboard', { mine: car === r.me, seconds: r.sinks });
    return;
  }
  if (hard > 4) {
    tell_(r, 'crash', { x: car.x, z: car.z, hard, mine: car === r.me });
    damage(r, car, harm(hard) * 0.35, Math.atan2(car.z - was.z, car.x - was.x), null);
  }
}

// input: { gas, steer, hand, mend }.
export function tick(r, input, dt) {
  if (r.over) return;
  if (r.count > 0) {
    const was = Math.ceil(r.count);
    r.count -= dt;
    if (Math.ceil(r.count) !== was) tell_(r, 'count', { n: Math.max(0, Math.ceil(r.count)) });
    return;
  }
  const { me, city, roll } = r;
  r.time += dt;
  r.clock -= dt;
  r.chained = Math.max(0, r.chained - dt);
  if (!r.chained) r.chain = 0;
  for (const k of Object.keys(r.perks)) {
    r.perks[k] -= dt;
    if (r.perks[k] <= 0) {
      delete r.perks[k];
      tell_(r, 'worn', { perk: k });
    }
  }
  retune(r);
  const p_ = r.perks;
  const slow = p_.slow ? 0.35 : 1;
  if (input.mend && r.credits > 0 && me.hp < me.tune.hp) {
    const much = Math.min(35 * dt, me.tune.hp - me.hp, r.credits / MEND);
    me.hp += much;
    r.credits = Math.max(0, r.credits - much * MEND);
    me.dents = me.dents.map(d => Math.max(0, d - dt * 0.8));
  }
  if (p_.hops && !me.y && roll(45) === 0) {
    me.vy = 4 + roll(4);
    me.y = 0.01;
  }
  for (const car of r.cars) {
    const d = car === me ? dt : dt * slow;
    move(r, car, car.wreck || car.lost > 0 ? {} : car === me ? input : rival(r, car, d), d);
    gates(r, car);
  }
  // Cars against cars: whoever drives into the other hurts it more than itself.
  for (const [i, a] of r.cars.entries())
    for (const b of r.cars.slice(i + 1)) {
      if (Math.abs(a.y - b.y) > 1.2) continue;
      const to = Math.atan2(b.z - a.z, b.x - a.x);
      const back = Math.atan2(a.z - b.z, a.x - b.x);
      const va = a.vx * Math.cos(to) + a.vz * Math.sin(to);
      const vb = -(b.vx * Math.cos(to) + b.vz * Math.sin(to));
      const hard = collide(a, b);
      if (hard < 3) continue;
      const base = harm(hard + 2) * 0.45;
      const ratio = Math.min(2, Math.max(0.5, spec(a).heavy / spec(b).heavy));
      const first = va >= vb;
      const toB = base * ram(a) * ratio * (first ? 1 : 0.45);
      const toA = (base / ratio) * (first ? 0.45 : 1); // you are always `a`, and only you have a ram
      tell_(r, 'crash', { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, hard, mine: a === me });
      // Stryker disable EqualityOperator: a measured harm is never exactly 2
      if (a === me && !b.wreck && toB > 2) earn(r, Math.round(toB * 4), Math.min(2, toB / 15), b, { hit: true });
      // Stryker restore EqualityOperator
      damage(r, a, toA, to, b);
      damage(r, b, toB, back, a);
    }
  // People: they walk, jump aside, and don't always make it.
  for (const p of [...r.people]) {
    if (!p_.frozen) {
      if (p.state === 'walk')
        for (const c of r.cars) if (Math.abs(c.x - p.x) < 26 && Math.abs(c.z - p.z) < 26 && !c.y && roll(100) < 4) dodge(c, p);
      stroll(city, p, roll, dt * slow * (p_.quick ? 2.2 : 1));
    }
    const d = gap(p, me);
    if (p_.magnet && d < 22 && d > 1) tread(city, p, ((me.x - p.x) / d) * 7 * dt, ((me.z - p.z) / d) * 7 * dt);
    if (p_.shock && d < 8 && roll(12) === 0) {
      tell_(r, 'zap', { x: p.x, z: p.z });
      fell(r, p, me, 'zap');
      continue;
    }
    for (const c of r.cars) {
      if (c.y > 1.5) continue;
      const v = struck(c, p, p_.big ? GIRTH * 1.8 : GIRTH);
      if (v > 4) {
        fell(r, p, c, 'car');
        c.vx *= 0.985;
        c.vz *= 0.985;
        break;
      }
      if (v >= 0) {
        const far = Math.max(0.01, gap(p, c));
        tread(city, p, ((p.x - c.x) / far) * 0.12, ((p.z - c.z) / far) * 0.12);
      }
    }
  }
  for (const t of r.things)
    if (!t.down)
      for (const c of r.cars) {
        if (c.y > 1.5) continue;
        const kind = THINGS[t.what];
        const v = struck(c, { x: t.x, z: t.z });
        if (v < 2.5) continue;
        t.down = true;
        const k = Math.max(0.4, 1 - (kind.tough / spec(c).heavy) * 0.09);
        c.vx *= k;
        c.vz *= k;
        tell_(r, 'broke', { thing: t.what, x: t.x, z: t.z, vx: c.vx, vz: c.vz, mine: c === me });
        if (c === me) earn(r, kind.pay, 0.5, t, {});
        if (t.what === 'petrol') blast(r, t.x, t.z, c);
        break;
      }
  for (const b of r.barrels) {
    b.back = Math.max(0, b.back - dt);
    if (!b.back && !me.y && within(b, me, 2.4)) {
      b.back = 30;
      give(r, b.what, b);
      b.what = Object.keys(PERKS)[roll(Object.keys(PERKS).length)];
    }
  }
  if (r.cars.every(c => c === me || c.wreck)) end(r, true, 'rivals');
  else if (!r.people.length) end(r, true, 'streets');
  else if (r.clock <= 0) {
    r.clock = 0;
    end(r, false, 'time');
  }
}
