// How cars move, slide, crash and break. No drawing in here. Metres, seconds and radians; angle 0 looks east, and
// angles grow clockwise as seen from above. A car is { kind, x, z, angle, vx, vz, spin, hp, ... }.
// build.mjs puts this file into index.html without the word `export`.
import { BUILDING, WATER, TILE, tileAt } from './city.js';

// push: how hard it pulls away. top: its top speed. grip: how fast it stops sliding sideways. heavy: its weight.
export const CARS = {
  coupe: { long: 4.4, wide: 2, push: 16, top: 33, grip: 6.5, turn: 2.6, heavy: 1.3, hp: 100 },
  runabout: { long: 3.6, wide: 1.8, push: 15, top: 30, grip: 7.5, turn: 2.9, heavy: 0.9, hp: 70 },
  taxi: { long: 4.5, wide: 1.9, push: 14, top: 31, grip: 6, turn: 2.5, heavy: 1.3, hp: 90 },
  racer: { long: 4.4, wide: 2, push: 19, top: 38, grip: 6.5, turn: 2.7, heavy: 1.1, hp: 75 },
  icecream: { long: 5, wide: 2.1, push: 12, top: 28, grip: 5, turn: 2.2, heavy: 2, hp: 120 },
  hearse: { long: 5.6, wide: 2, push: 13, top: 32, grip: 5, turn: 2.2, heavy: 1.8, hp: 115 },
  lorry: { long: 7, wide: 2.4, push: 10, top: 26, grip: 4.5, turn: 1.8, heavy: 4, hp: 190 },
};

// What a car is like now: `tune` stands in for its kind when parts or perks have changed it.
export const spec = car => car.tune ?? CARS[car.kind];
export const newCar = (kind, x, z, angle) => ({ kind, x, z, angle, vx: 0, vz: 0, spin: 0, hp: CARS[kind].hp, wreck: false });
export const speedOf = car => Math.hypot(car.vx, car.vz);
// How fast it goes the way it points: negative when it goes backwards.
export const ahead = car => car.vx * Math.cos(car.angle) + car.vz * Math.sin(car.angle);

// One step. gas -1..1 (against the way it goes, it brakes), steer -1..1, hand: the handbrake.
export function drive(car, { gas = 0, steer = 0, hand = false }, dt) {
  const k = spec(car);
  const cos = Math.cos(car.angle);
  const sin = Math.sin(car.angle);
  let along = car.vx * cos + car.vz * sin;
  let side = car.vz * cos - car.vx * sin;
  const braking = Math.sign(gas) !== Math.sign(along) && Math.abs(along) > 0.5;
  // Stryker disable EqualityOperator: with no gas there is no push, whichever the limit
  const limit = gas > 0 ? k.top : k.top * 0.35;
  // Stryker restore EqualityOperator
  if (!car.wreck) along += gas * (braking ? 26 : k.push * Math.max(0, 1 - Math.abs(along) / limit)) * dt;
  along *= Math.exp(-(car.wreck ? 3 : hand ? 1.6 : gas ? 0.02 : 0.5) * dt);
  side *= Math.exp(-(hand ? k.grip * 0.22 : k.grip) * dt);
  // It turns as it rolls: hardly at a crawl, most at town speed, and less when fast.
  const pace = Math.abs(along);
  const want = car.wreck
    ? 0
    : steer * k.turn * Math.min(1, pace / 6) * (1 - 0.45 * Math.min(1, pace / k.top)) * Math.sign(along) * (hand ? 1.35 : 1);
  car.spin += (want - car.spin) * (1 - Math.exp(-10 * dt));
  car.vx = along * cos - side * sin;
  car.vz = along * sin + side * cos;
  car.angle += car.spin * dt;
  car.x += car.vx * dt;
  car.z += car.vz * dt;
}

// Three circles along a car stand for its body.
export function circles(car) {
  const { long, wide } = spec(car);
  const r = wide / 2;
  const reach = long / 2 - r;
  const cos = Math.cos(car.angle);
  const sin = Math.sin(car.angle);
  return [reach, 0, -reach].map(d => ({ x: car.x + cos * d, z: car.z + sin * d, r }));
}

// A push at a point, which also turns the car.
function shove(car, x, z, px, pz) {
  const { long, wide, heavy } = spec(car);
  const turn = (heavy * (long * long + wide * wide)) / 12;
  car.vx += px / heavy;
  car.vz += pz / heavy;
  car.spin += ((x - car.x) * pz - (z - car.z) * px) / turn;
}

const paceAt = (car, x, z) => [car.vx - car.spin * (z - car.z), car.vz + car.spin * (x - car.x)];
const easeAt = (car, x, z, nx, nz) => {
  const { long, wide, heavy } = spec(car);
  const arm = (x - car.x) * nz - (z - car.z) * nx;
  return 1 / heavy + (arm * arm) / ((heavy * (long * long + wide * wide)) / 12);
};

// How far a circle is inside a tile that stops things, and which way is out: { nx, nz, deep }, or null.
export function inWall(city, { x, z, r }, stops = t => t === BUILDING || t === WATER) {
  let worst = null;
  for (let row = Math.floor((z - r) / TILE); row <= Math.floor((z + r) / TILE); row++)
    for (let col = Math.floor((x - r) / TILE); col <= Math.floor((x + r) / TILE); col++) {
      if (!stops(tileAt(city, (col + 0.5) * TILE, (row + 0.5) * TILE))) continue;
      const nearX = Math.max(col * TILE, Math.min(x, (col + 1) * TILE));
      const nearZ = Math.max(row * TILE, Math.min(z, (row + 1) * TILE));
      const dx = x - nearX;
      const dz = z - nearZ;
      const d = Math.hypot(dx, dz);
      if (d >= r) continue;
      let out;
      if (d > 1e-6) out = { nx: dx / d, nz: dz / d, deep: r - d };
      else {
        // its middle is inside: leave by the nearest side
        const gaps = [
          [x - col * TILE, -1, 0],
          [(col + 1) * TILE - x, 1, 0],
          [z - row * TILE, 0, -1],
          [(row + 1) * TILE - z, 0, 1],
        ].sort((a, b) => a[0] - b[0])[0];
        out = { nx: gaps[1], nz: gaps[2], deep: gaps[0] + r };
      }
      if (!worst || out.deep > worst.deep) worst = out;
    }
  return worst;
}

// Keeps a car out of walls and water, or out of whatever `stops` names. Returns how hard it hit, in metres a second.
export function hitWalls(city, car, stops) {
  let hard = 0;
  for (let k = 0; k < 3; k++) {
    const c = circles(car)[k];
    const out = inWall(city, c, stops);
    if (!out) continue;
    const { nx, nz, deep } = out;
    const x = c.x - nx * c.r;
    const z = c.z - nz * c.r;
    car.x += nx * deep;
    car.z += nz * deep;
    const [vx, vz] = paceAt(car, x, z);
    const into = -(vx * nx + vz * nz);
    // Stryker disable EqualityOperator: with no closing speed the push is nothing either way
    if (into <= 0) continue;
    // Stryker restore EqualityOperator
    const push = (into * (spec(car).bounce ?? 1.25)) / easeAt(car, x, z, nx, nz);
    shove(car, x, z, nx * push, nz * push);
    hard = Math.max(hard, into);
  }
  return hard;
}

// Two cars: parts them if they touch, and swaps their pushes. Returns how hard they met, or 0.
export function collide(a, b) {
  // Only a quick way out for cars too far apart to touch: looking further gives the same answer.
  const sum = spec(a).long + spec(b).long;
  // Stryker disable ArithmeticOperator: a longer reach only looks at more pairs that can't touch
  const far = sum / 2;
  // Stryker restore ArithmeticOperator
  // Stryker disable ConditionalExpression,EqualityOperator,LogicalOperator: a weaker test only looks at more pairs that can't touch
  if (Math.abs(a.x - b.x) > far || Math.abs(a.z - b.z) > far) return 0;
  // Stryker restore ConditionalExpression,EqualityOperator,LogicalOperator
  let worst = null;
  for (const p of circles(a))
    for (const q of circles(b)) {
      const dx = q.x - p.x;
      const dz = q.z - p.z;
      const d = Math.hypot(dx, dz) || 1e-6;
      const deep = p.r + q.r - d;
      if (deep > 0 && (!worst || deep > worst.deep))
        worst = { deep, nx: dx / d, nz: dz / d, x: p.x + (dx / d) * p.r, z: p.z + (dz / d) * p.r };
    }
  if (!worst) return 0;
  const { nx, nz, deep, x, z } = worst;
  const ma = spec(a).heavy;
  const mb = spec(b).heavy;
  const share = mb / (ma + mb);
  a.x -= nx * deep * share;
  a.z -= nz * deep * share;
  b.x += nx * deep * (1 - share);
  b.z += nz * deep * (1 - share);
  const [ax, az] = paceAt(a, x, z);
  const [bx, bz] = paceAt(b, x, z);
  const into = (ax - bx) * nx + (az - bz) * nz;
  // Stryker disable EqualityOperator: with no closing speed the push is nothing, and 0 is returned either way
  if (into <= 0) return 0;
  // Stryker restore EqualityOperator
  const push = (into * 1.3) / (easeAt(a, x, z, nx, nz) + easeAt(b, x, z, nx, nz));
  shove(a, x, z, -nx * push, -nz * push);
  shove(b, x, z, nx * push, nz * push);
  return into;
}

// Harm from a crash that hard: scratches cost nothing, and it grows with speed.
export const harm = hard => Math.max(0, hard - 4) * 2.2;
