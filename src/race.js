// A race: five rivals, a crowd, a clock, and three ways to win: finish the laps, wreck every rival, or clear the streets.
// No drawing in here. What happens is told through race.events. build.mjs puts this file into index.html without `import` lines and the word `export`.
import { BUILDING, PAVEMENT, WATER, WAYS, buildCity, crossing, dice, nearestCrossing, onward, route, tileAt } from './shared/city.js';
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

const tell_ = (race, what, more) => race.events.push({ what, ...more });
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
  const race = {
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
      const stats = CARS[who.kind];
      const skill = event.skill;
      car.tune = {
        ...stats,
        push: stats.push * skill,
        top: stats.top * (1 + (skill - 1) * 0.6),
        grip: stats.grip * skill,
        hp: stats.hp * skill,
      };
      car.hp = car.tune.hp;
      race.cars.push(car);
    } else {
      race.me = car;
      race.cars.unshift(car);
    }
  });
  dress(race);
  retune(race);
  race.me.hp = spec(race.me).hp;
  while (race.people.length < event.people) {
    // Two in three stand near the track, the others anywhere.
    const n = roll(3) ? path[roll(path.length)] : roll(city.xs.length * city.ys.length);
    const c = crossing(city, n);
    const at = doorstep(city, c.x, c.z, 6, 46, roll);
    if (at && !within(at, race.me, 25))
      race.people.push(newPerson(at.x + roll(20) / 10 - 1, at.z + roll(20) / 10 - 1, roll(4), (roll(4) * Math.PI) / 2));
  }
  race.crowd = race.people.length;
  return race;
}

// Lamps, bins, stalls and the rest along the pavements; ramps and barrels in the streets.
function dress(race) {
  const { city, roll } = race;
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
            race.things.push({ what: kinds[roll(kinds.length)], x, z, turn: roll(628) / 100, down: false });
        }
      const luck = roll(10);
      const side = roll(2) ? 2 : -2;
      if (luck < 3 && long > 32) race.ramps.push({ x: mid.x - dz * side, z: mid.z + dx * side, angle: dx ? 0 : Math.PI / 2 });
      if (luck > 2)
        race.barrels.push({
          x: mid.x + dx * 7 - dz * side,
          z: mid.z + dz * 7 + dx * side,
          what: Object.keys(PERKS)[roll(Object.keys(PERKS).length)],
          back: 0,
        });
    }
}

// Your car as the parts and perks make it.
export function retune(race) {
  const base = CARS.coupe;
  const { engine, armour, ram } = race.parts;
  const perks = race.perks;
  race.me.tune = {
    ...base,
    push: (base.push + engine * 1.6) * (perks.turbo ? 1.7 : 1),
    top: (base.top + engine * 1.8) * (perks.turbo ? 1.35 : 1),
    hp: base.hp + armour * 30,
    grip: base.grip * (perks.ice ? 0.14 : 1) + engine * 0.2,
    heavy: (base.heavy + armour * 0.12 + ram * 0.1) * (perks.heavy ? 4 : 1),
    ram: (1 + ram * 0.35) * (perks.spikes ? 3 : 1),
    bounce: perks.bouncy ? 2.3 : 1.25,
  };
}

const ram = car => car.tune.ram ?? 1;
// Credits for you, and seconds on the clock.
function earn(race, pay, seconds, at, more) {
  race.credits += pay;
  race.clock += seconds;
  tell_(race, 'pay', { pay, seconds, x: at.x, z: at.z, ...more });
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
function fell(race, person, car, how) {
  const at = { x: person.x, z: person.z };
  const push = how === 'car' ? car : { vx: 0, vz: 0 };
  race.people.splice(race.people.indexOf(person), 1);
  race.blood.push({ ...at, at: race.time });
  if (race.blood.length > 90) race.blood.shift();
  for (const q of race.people) if (Math.abs(q.x - person.x) < 14 && Math.abs(q.z - person.z) < 14) scare(q, person.x, person.z, 4);
  const mine = car === race.me;
  tell_(race, 'fell', { ...at, look: person.look, angle: person.angle, vx: push.vx, vz: push.vz, how, mine });
  if (!mine) return;
  race.killed++;
  race.chain = Math.min(race.chain + 1, 10);
  race.chained = CHAIN;
  const ways = how === 'car' ? style(car) : [];
  const pay = Math.round(FARES[person.look] * race.chain * ways.reduce((k, w) => k * WORTH[w], 1));
  earn(race, pay, person.look === 3 ? 3 : 1.5, at, { chain: race.chain, ways, old: person.look === 3 });
}

// Takes health off a car, from a direction, by someone. A rival with none left is out of the race; you may be rebuilt, for money.
export function damage(race, car, much, from, by) {
  if (car !== race.me && by !== race.me) much *= 0.25; // rivals are kinder to each other
  if (car.wreck) return;
  car.hp = Math.max(0, car.hp - much);
  const side = Math.round((turned(from - car.angle) + 2 * Math.PI) / (Math.PI / 2)) % 4;
  car.dents[side] = Math.min(1, car.dents[side] + much / 45);
  if (car.hp) return;
  if (car === race.me) {
    const paid = race.credits >= REBUILD;
    tell_(race, 'rebuilt', { x: car.x, z: car.z, paid });
    if (!paid) {
      car.wreck = true;
      end(race, false, 'writeoff');
      return;
    }
    race.credits -= REBUILD;
    car.hp = spec(car).hp;
    car.dents = [0, 0, 0, 0];
    return;
  }
  car.wreck = true;
  race.wrecks++;
  tell_(race, 'wreck', { x: car.x, z: car.z, name: car.name, mine: by === race.me });
  if (by === race.me) earn(race, 1500, 25, car);
}

function blast(race, x, z, by) {
  const at = { x, z };
  tell_(race, 'blast', at);
  for (const person of [...race.people]) if (within(person, at, 7)) fell(race, person, by, 'blast');
  for (const c of race.cars)
    if (within(c, at, 9)) {
      const a = Math.atan2(c.z - z, c.x - x);
      const k = 1 - gap(c, at) / 9;
      c.vx += Math.cos(a) * 9 * k;
      c.vz += Math.sin(a) * 9 * k;
      c.vy = Math.max(c.vy, 6 * k);
      c.y = Math.max(c.y, 0.01);
      damage(race, c, 22 * k, Math.atan2(z - c.z, x - c.x), by);
    }
}

function end(race, won, how) {
  if (race.over) return;
  race.over = { won, how, place: standing(race) };
  tell_(race, 'over', race.over);
}

// How far a car has come: laps, then gates, then metres.
export function progress(race, car) {
  const c = crossing(race.city, race.path[car.next]);
  return car.done * 1000 - gap(car, c);
}

export function standing(race) {
  const mine = progress(race, race.me);
  return 1 + race.cars.filter(c => !c.wreck && progress(race, c) > mine).length;
}

function gates(race, car) {
  if (!within(car, crossing(race.city, race.path[car.next]), 9)) return;
  car.done++;
  car.next = (car.next + 1) % race.path.length;
  if (car === race.me) {
    race.clock += 1;
    tell_(race, 'gate', {});
  }
  if (car.next !== 1) return;
  car.laps++;
  if (car === race.me) {
    race.clock += 6;
    tell_(race, 'lap', { n: car.laps });
    if (car.laps === race.laps) end(race, true, 'laps');
  }
}

function give(race, what, at) {
  tell_(race, 'perk', { perk: what, x: at.x, z: at.z });
  if (what === 'repair') {
    race.me.hp = spec(race.me).hp;
    race.me.dents = [0, 0, 0, 0];
  } else if (what === 'time') race.clock += 20;
  else if (what === 'cash') race.credits += 500;
  else race.perks[what] = PERKS[what];
}

// Back onto the nearest street, pointing along the track.
function putBack(race, car) {
  const n = nearestCrossing(race.city, car.x, car.z);
  const c = crossing(race.city, n);
  const to = crossing(race.city, route(race.city, n, race.path[car.next])[1] ?? race.path[(car.next + 1) % race.path.length]);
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
export function tow(race, car) {
  putBack(race, car);
  if (car === race.me) {
    race.credits = Math.max(0, race.credits - TOW);
    tell_(race, 'tow', {});
  }
}

// What a rival does: races along the track, and now and then comes for you.
export function rival(race, car, dt) {
  const { roll, me } = race;
  const level = GRADES[race.grade];
  const speed = speedOf(car);
  car.mood -= dt;
  if (car.mood <= 0) {
    car.mood = 6 + roll(60) / 10;
    car.prey = within(car, me, 70) && roll(100) < 100 * Math.min(0.9, level.spite * car.spite);
  }
  // Stuck against something: back out for a moment, and if that doesn't help, be towed.
  car.stuck = speed < 1.2 && car.back <= 0 ? car.stuck + dt : Math.max(0, car.stuck - dt * 0.4);
  if (car.stuck > 1.2) {
    car.back = 1.3;
    car.stuck = 0;
    car.tries = (car.tries ?? 0) + 1;
    if (car.tries > 1) {
      car.tries = 0;
      tow(race, car);
    }
  }
  if (speed > 9) car.tries = 0;
  if (car.back > 0) {
    car.back -= dt;
    return { gas: -1, steer: car.next % 2 ? 1 : -1 };
  }
  let to;
  let pace = spec(car).top * level.pace;
  if (car.prey && within(car, me, 45)) to = { x: me.x + me.vx * 0.4, z: me.z + me.vz * 0.4 };
  else {
    // Along the street towards the next gate, looking past it when it is close.
    const a = crossing(race.city, race.path[(car.next + race.path.length - 1) % race.path.length]);
    const b = crossing(race.city, race.path[car.next]);
    const c = crossing(race.city, race.path[(car.next + 1) % race.path.length]);
    const d = gap(car, b);
    const dx = Math.sign(b.x - a.x);
    const dz = Math.sign(b.z - a.z);
    const bend = (c.x - b.x) * dx + (c.z - b.z) * dz <= 0; // the track doesn't go straight on there
    // Far off the track: it works out a way back once, and follows that street by street.
    if (!car.home && !within(car, a, gap(a, b) + 14))
      car.home = route(race.city, nearestCrossing(race.city, car.x, car.z), race.path[car.next]);
    if (car.home && within(car, crossing(race.city, car.home[0]), 9)) {
      car.home.shift();
      if (!car.home.length) car.home = null;
    }
    if (car.home) {
      to = crossing(race.city, car.home[0]);
      pace = Math.min(pace, 14);
    } else {
      const look = 9 + speed * 0.45;
      if (within(car, b, look)) to = b;
      else to = dx ? { x: car.x + dx * look, z: b.z } : { x: b.x, z: car.z + dz * look };
    }
    if (bend) pace = Math.min(pace, 11 + Math.max(0, d - 8) * 0.55);
  }
  const off = turned(Math.atan2(to.z - car.z, to.x - car.x) - car.angle);
  if (Math.abs(off) > 0.6) pace = Math.min(pace, Math.abs(off) > 1.2 ? 5 : 9);
  return { gas: speed > pace + 2 ? -1 : speed > pace ? 0 : 1, steer: Math.max(-1, Math.min(1, off * 2.4)), hand: false };
}

// race.sinks: 0 while the water's edge is a wall; otherwise it is open, and a car that goes in is back on the street after that many seconds.
export const SURFACE = -0.3;
const solid = t => t === BUILDING;
const inWater = (race, car) => race.sinks > 0 && car.y <= 0 && tileAt(race.city, car.x, car.z) === WATER;
// It drops to the water, then goes under slowly, and stops drifting. A wreck stays there.
function sink(race, car, dt) {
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
  if (above && car.y <= SURFACE) tell_(race, 'splash', { x: car.x, z: car.z, mine: car === race.me });
  // Stryker restore EqualityOperator
  if (car.wreck) return;
  car.lost -= dt;
  if (car.lost <= 0) {
    putBack(race, car);
    tell_(race, 'ashore', { x: car.x, z: car.z, mine: car === race.me });
  }
}

function move(race, car, input, dt) {
  if (car.lost > 0) {
    sink(race, car, dt);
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
      if (hard > 3) tell_(race, 'land', { x: car.x, z: car.z, hard, mine: car === race.me });
    }
  } else {
    const stats = spec(car);
    const weak = 0.6 + (0.4 * car.hp) / stats.hp;
    const gas = input.gas ?? 0;
    drive(car, { ...input, gas: Math.min(gas, gas * weak) }, dt); // a battered car pulls less, but brakes as well as ever
    for (const ramp of race.ramps) {
      const dx = car.x - ramp.x;
      const dz = car.z - ramp.z;
      const along = dx * Math.cos(ramp.angle) + dz * Math.sin(ramp.angle);
      const side = dz * Math.cos(ramp.angle) - dx * Math.sin(ramp.angle);
      const v = car.vx * Math.cos(ramp.angle) + car.vz * Math.sin(ramp.angle);
      if (Math.abs(along) < 2 && Math.abs(side) < 1.9 && Math.abs(v) > 7) {
        car.vy = 2 + Math.abs(v) * 0.24;
        car.y = 0.05;
        tell_(race, 'jump', { x: car.x, z: car.z, mine: car === race.me });
        break;
      }
    }
  }
  const hard = hitWalls(race.city, car, race.sinks > 0 ? solid : undefined);
  if (inWater(race, car)) {
    car.lost = race.sinks;
    car.vy = 0;
    tell_(race, 'overboard', { mine: car === race.me, seconds: race.sinks });
    return;
  }
  if (hard > 4) {
    tell_(race, 'crash', { x: car.x, z: car.z, hard, mine: car === race.me });
    damage(race, car, harm(hard) * 0.35, Math.atan2(car.z - was.z, car.x - was.x), null);
  }
}

function wearPerks(race, dt) {
  for (const k of Object.keys(race.perks)) {
    race.perks[k] -= dt;
    if (race.perks[k] <= 0) {
      delete race.perks[k];
      tell_(race, 'worn', { perk: k });
    }
  }
}

// Mending costs credits, and goes on while the key is held.
function mendCar(race, input, dt, me) {
  if (input.mend && race.credits > 0 && me.hp < me.tune.hp) {
    const much = Math.min(35 * dt, me.tune.hp - me.hp, race.credits / MEND);
    me.hp += much;
    race.credits = Math.max(0, race.credits - much * MEND);
    me.dents = me.dents.map(d => Math.max(0, d - dt * 0.8));
  }
}

// Cars against cars: whoever drives into the other hurts it more than itself.
function ramCars(race, me) {
  for (const [i, a] of race.cars.entries())
    for (const b of race.cars.slice(i + 1)) {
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
      tell_(race, 'crash', { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, hard, mine: a === me });
      // Stryker disable EqualityOperator: a measured harm is never exactly 2
      if (a === me && !b.wreck && toB > 2) earn(race, Math.round(toB * 4), Math.min(2, toB / 15), b, { hit: true });
      // Stryker restore EqualityOperator
      damage(race, a, toA, to, b);
      damage(race, b, toB, back, a);
    }
}

// People: they walk, jump aside, and don't always make it.
function movePeople(race, dt, perks, slow, me) {
  const { city, roll } = race;
  for (const person of [...race.people]) {
    if (!perks.frozen) {
      if (person.state === 'walk')
        for (const c of race.cars)
          if (Math.abs(c.x - person.x) < 26 && Math.abs(c.z - person.z) < 26 && !c.y && roll(100) < 4) dodge(c, person);
      stroll(city, person, roll, dt * slow * (perks.quick ? 2.2 : 1));
    }
    const d = gap(person, me);
    if (perks.magnet && d < 22 && d > 1) tread(city, person, ((me.x - person.x) / d) * 7 * dt, ((me.z - person.z) / d) * 7 * dt);
    if (perks.shock && d < 8 && roll(12) === 0) {
      tell_(race, 'zap', { x: person.x, z: person.z });
      fell(race, person, me, 'zap');
      continue;
    }
    for (const c of race.cars) {
      if (c.y > 1.5) continue;
      const v = struck(c, person, perks.big ? GIRTH * 1.8 : GIRTH);
      if (v > 4) {
        fell(race, person, c, 'car');
        c.vx *= 0.985;
        c.vz *= 0.985;
        break;
      }
      if (v >= 0) {
        const far = Math.max(0.01, gap(person, c));
        tread(city, person, ((person.x - c.x) / far) * 0.12, ((person.z - c.z) / far) * 0.12);
      }
    }
  }
}

function breakThings(race, me) {
  for (const thing of race.things)
    if (!thing.down)
      for (const c of race.cars) {
        if (c.y > 1.5) continue;
        const kind = THINGS[thing.what];
        const v = struck(c, { x: thing.x, z: thing.z });
        if (v < 2.5) continue;
        thing.down = true;
        const k = Math.max(0.4, 1 - (kind.tough / spec(c).heavy) * 0.09);
        c.vx *= k;
        c.vz *= k;
        tell_(race, 'broke', { thing: thing.what, x: thing.x, z: thing.z, vx: c.vx, vz: c.vz, mine: c === me });
        if (c === me) earn(race, kind.pay, 0.5, thing, {});
        if (thing.what === 'petrol') blast(race, thing.x, thing.z, c);
        break;
      }
}

function takeBarrels(race, dt, me) {
  const { roll } = race;
  for (const barrel of race.barrels) {
    barrel.back = Math.max(0, barrel.back - dt);
    if (!barrel.back && !me.y && within(barrel, me, 2.4)) {
      barrel.back = 30;
      give(race, barrel.what, barrel);
      barrel.what = Object.keys(PERKS)[roll(Object.keys(PERKS).length)];
    }
  }
}

// input: { gas, steer, hand, mend }.
export function tick(race, input, dt) {
  if (race.over) return;
  if (race.count > 0) {
    const was = Math.ceil(race.count);
    race.count -= dt;
    if (Math.ceil(race.count) !== was) tell_(race, 'count', { n: Math.max(0, Math.ceil(race.count)) });
    return;
  }
  const { me, roll } = race;
  race.time += dt;
  race.clock -= dt;
  race.chained = Math.max(0, race.chained - dt);
  if (!race.chained) race.chain = 0;
  wearPerks(race, dt);
  retune(race);
  const perks = race.perks;
  const slow = perks.slow ? 0.35 : 1;
  mendCar(race, input, dt, me);
  if (perks.hops && !me.y && roll(45) === 0) {
    me.vy = 4 + roll(4);
    me.y = 0.01;
  }
  for (const car of race.cars) {
    const d = car === me ? dt : dt * slow;
    move(race, car, car.wreck || car.lost > 0 ? {} : car === me ? input : rival(race, car, d), d);
    gates(race, car);
  }
  ramCars(race, me);
  movePeople(race, dt, perks, slow, me);
  breakThings(race, me);
  takeBarrels(race, dt, me);
  if (race.cars.every(c => c === me || c.wreck)) end(race, true, 'rivals');
  else if (!race.people.length) end(race, true, 'streets');
  else if (race.clock <= 0) {
    race.clock = 0;
    end(race, false, 'time');
  }
}
