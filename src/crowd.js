// The people in the street: all of them adults. They stroll along the pavements, run from danger, and get hit.
// No drawing in here. A person is { x, z, angle, look, hp, state, clock, goal }.
// build.mjs puts this file into index.html without the word `export`.
import { BUILDING, PARK, PAVEMENT, ROAD, TILE, W, WATER, WAYS, tileAt } from './city.js';
import { inWall, spec } from './motor.js';

export const GIRTH = 0.45;
export const STROLL = 1.5;
export const RUN = 5.2;
// The kinds of people, in this order: anyone, a suit, a docker, a pensioner. slow: how fast they are beside the others.
export const LOOKS = [{ slow: 1 }, { slow: 1.05 }, { slow: 0.95 }, { slow: 0.6 }];
export const newPerson = (x, z, look, angle = 0) => ({ x, z, angle, look, hp: 20, state: 'walk', clock: 0, goal: null });
const walkable = t => t === PAVEMENT || t === PARK;
const middle = (col, row) => ({ x: (col + 0.5) * TILE, z: (row + 0.5) * TILE });

// Where to stroll next: on ahead if that can be walked, now and then round a corner, and back only from a dead end.
export function nextGoal(city, p, roll) {
  const col = Math.floor(p.x / TILE);
  const row = Math.floor(p.z / TILE);
  const facing = ((Math.round(p.angle / (Math.PI / 2)) % 4) + 4) % 4;
  const free = [];
  for (const turn of [0, 1, 3]) {
    const way = (facing + turn) % 4;
    const [dx, dz] = WAYS[way];
    const to = middle(col + dx, row + dz);
    if (walkable(tileAt(city, to.x, to.z))) free.push(to);
  }
  if (free.length) return free.length > 1 && roll(5) === 0 ? free[1 + roll(free.length - 1)] : free[0];
  const [dx, dz] = WAYS[(facing + 2) % 4];
  const to = middle(col + dx, row + dz);
  return walkable(tileAt(city, to.x, to.z)) ? to : middle(col, row);
}

// Frightens someone away from a spot, for that many seconds.
export function scare(p, x, z, seconds) {
  if (p.state === 'dead') return;
  p.angle = Math.atan2(p.z - z, p.x - x);
  p.state = 'flee';
  p.clock = Math.max(p.clock, seconds);
  p.goal = null;
}

// Moves someone and slides them along whatever is in the way. True if something was.
export function tread(city, p, dx, dz) {
  p.x += dx;
  p.z += dz;
  let met = false;
  for (let k = 0; k < 2; k++) {
    const out = inWall(city, { x: p.x, z: p.z, r: GIRTH });
    if (!out) break;
    p.x += out.nx * out.deep;
    p.z += out.nz * out.deep;
    met = true;
  }
  return met;
}

export function stroll(city, p, roll, dt) {
  if (p.state === 'dead') return;
  const pace = LOOKS[p.look].slow * dt;
  if (p.state === 'flee') {
    p.clock -= dt;
    if (tread(city, p, Math.cos(p.angle) * RUN * pace, Math.sin(p.angle) * RUN * pace))
      p.angle += (roll(2) ? 1 : -1) * (0.6 + roll(10) / 10);
    if (p.clock <= 0) {
      p.state = 'walk';
      p.clock = 0;
    }
    return;
  }
  p.goal ??= nextGoal(city, p, roll);
  const dx = p.goal.x - p.x;
  const dz = p.goal.z - p.z;
  const d = Math.hypot(dx, dz);
  if (d < 0.3) {
    p.goal = null;
    return;
  }
  p.angle = Math.atan2(dz, dx);
  if (tread(city, p, (dx / d) * Math.min(d, STROLL * pace), (dz / d) * Math.min(d, STROLL * pace))) p.goal = null;
}

// Whether a car is touching someone: how fast it bears down on them there, or -1 when it isn't touching.
export function struck(car, p, girth = GIRTH) {
  const { long, wide } = spec(car);
  const dx = p.x - car.x;
  const dz = p.z - car.z;
  const cos = Math.cos(car.angle);
  const sin = Math.sin(car.angle);
  const along = dx * cos + dz * sin;
  const side = dz * cos - dx * sin;
  const a = Math.max(-long / 2, Math.min(long / 2, along));
  const b = Math.max(-wide / 2, Math.min(wide / 2, side));
  if (Math.hypot(along - a, side - b) >= girth) return -1;
  const vx = car.vx - car.spin * dz;
  const vz = car.vz + car.spin * dx;
  const d = Math.hypot(dx, dz) || 1;
  return Math.max(0, (vx * dx + vz * dz) / d);
}

// Someone is about to be run over: a car comes at them fast, within a second or so. They jump aside, across its path.
export function dodge(car, p) {
  const v = Math.hypot(car.vx, car.vz);
  const dx = p.x - car.x;
  const dz = p.z - car.z;
  const along = (dx * car.vx + dz * car.vz) / (v || 1);
  const side = (dz * car.vx - dx * car.vz) / (v || 1);
  if (v < 5 || along < 0 || along > v * 1.1 || Math.abs(side) > 3) return false;
  const away = Math.atan2(car.vz, car.vx) + ((side < 0 ? -1 : 1) * Math.PI) / 2;
  p.angle = away;
  p.state = 'flee';
  p.clock = Math.max(p.clock, 1.5);
  p.goal = null;
  return true;
}

// Takes health off someone. True if that killed them.
export function wound(p, much) {
  if (p.state === 'dead') return false;
  p.hp -= much;
  if (p.hp > 0) return false;
  p.state = 'dead';
  p.clock = 0;
  return true;
}

// A place on a pavement or in a park between `near` and `far` metres from a spot, for someone new; null if a few tries find none.
export function doorstep(city, x, z, near, far, roll) {
  for (let k = 0; k < 12; k++) {
    const a = roll(628) / 100;
    const d = near + roll(Math.round((far - near) * 10)) / 10;
    const col = Math.floor((x + Math.cos(a) * d) / TILE);
    const row = Math.floor((z + Math.sin(a) * d) / TILE);
    const at = middle(col, row);
    if (walkable(tileAt(city, at.x, at.z)) && Math.hypot(at.x - x, at.z - z) >= near) return at;
  }
  return null;
}
