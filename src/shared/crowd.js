// The people in the street: all of them adults. They stroll along the pavements, run from danger, and get hit.
// No drawing in here. A person is { x, z, angle, look, hp, state, clock, goal }.
// Several games share this file, so it is the same in all of them. A game never changes it: it hands `crowd` what it wants
// different, a number or a whole step, and the other steps use that as well. It must hand in `spec`, what a car is like.
import { PARK, PAVEMENT, TILE, WAYS, inWall, tileAt } from './city.js';

const middle = (col, row) => ({ x: (col + 0.5) * TILE, z: (row + 0.5) * TILE });

export function crowd(own) {
  const p = {
    girth: 0.45, // the radius of somebody
    strolls: 1.5,
    runs: 5.2, // metres a second
    hp: 20,
    // The kinds of people, in this order: anyone, a suit, a docker, a pensioner. slow: how fast they are beside the others.
    looks: [{ slow: 1 }, { slow: 1.05 }, { slow: 0.95 }, { slow: 0.6 }],
    newPerson: (x, z, look, angle = 0) => ({ x, z, angle, look, hp: p.hp, state: 'walk', clock: 0, goal: null }),
    walkable: t => t === PAVEMENT || t === PARK,
    // Where to stroll next: on ahead if that can be walked, now and then round a corner, and back only from a dead end.
    nextGoal(city, person, roll) {
      const col = Math.floor(person.x / TILE);
      const row = Math.floor(person.z / TILE);
      const facing = ((Math.round(person.angle / (Math.PI / 2)) % 4) + 4) % 4;
      const free = [];
      for (const turn of [0, 1, 3]) {
        const way = (facing + turn) % 4;
        const [dx, dz] = WAYS[way];
        const to = middle(col + dx, row + dz);
        if (p.walkable(tileAt(city, to.x, to.z))) free.push(to);
      }
      if (free.length) return free.length > 1 && roll(5) === 0 ? free[1 + roll(free.length - 1)] : free[0];
      const [dx, dz] = WAYS[(facing + 2) % 4];
      const to = middle(col + dx, row + dz);
      return p.walkable(tileAt(city, to.x, to.z)) ? to : middle(col, row);
    },

    // Frightens someone away from a spot, for that many seconds.
    scare(person, x, z, seconds) {
      if (person.state === 'dead') return;
      person.angle = Math.atan2(person.z - z, person.x - x);
      person.state = 'flee';
      person.clock = Math.max(person.clock, seconds);
      person.goal = null;
    },

    // Moves someone and slides them along whatever is in the way. True if something was.
    tread(city, person, dx, dz) {
      person.x += dx;
      person.z += dz;
      let met = false;
      for (let k = 0; k < 2; k++) {
        const out = inWall(city, { x: person.x, z: person.z, r: p.girth });
        if (!out) break;
        person.x += out.nx * out.deep;
        person.z += out.nz * out.deep;
        met = true;
      }
      return met;
    },

    stroll(city, person, roll, dt) {
      if (person.state === 'dead') return;
      const pace = p.looks[person.look].slow * dt;
      if (person.state === 'flee') {
        person.clock -= dt;
        if (p.tread(city, person, Math.cos(person.angle) * p.runs * pace, Math.sin(person.angle) * p.runs * pace))
          person.angle += (roll(2) ? 1 : -1) * (0.6 + roll(10) / 10);
        if (person.clock <= 0) {
          person.state = 'walk';
          person.clock = 0;
        }
        return;
      }
      person.goal ??= p.nextGoal(city, person, roll);
      const dx = person.goal.x - person.x;
      const dz = person.goal.z - person.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.3) {
        person.goal = null;
        return;
      }
      person.angle = Math.atan2(dz, dx);
      if (p.tread(city, person, (dx / d) * Math.min(d, p.strolls * pace), (dz / d) * Math.min(d, p.strolls * pace))) person.goal = null;
    },

    // Whether a car is touching someone: how fast it bears down on them there, or -1 when it isn't touching.
    struck(car, person, girth = p.girth) {
      const { long, wide } = p.spec(car);
      const dx = person.x - car.x;
      const dz = person.z - car.z;
      const cos = Math.cos(car.angle);
      const sin = Math.sin(car.angle);
      const along = dx * cos + dz * sin;
      const side = dz * cos - dx * sin;
      if (Math.hypot(Math.max(0, Math.abs(along) - long / 2), Math.max(0, Math.abs(side) - wide / 2)) >= girth) return -1;
      const vx = car.vx - car.spin * dz;
      const vz = car.vz + car.spin * dx;
      const d = Math.hypot(dx, dz) || 1;
      return Math.max(0, (vx * dx + vz * dz) / d);
    },

    // Someone is about to be run over: a car comes at them fast, within a second or so. They jump aside, across its path.
    dodge(car, person) {
      const v = Math.hypot(car.vx, car.vz);
      const dx = person.x - car.x;
      const dz = person.z - car.z;
      const along = (dx * car.vx + dz * car.vz) / (v || 1);
      const side = (dz * car.vx - dx * car.vz) / (v || 1);
      if (v < 5 || along < 0 || along > v * 1.1 || Math.abs(side) > 3) return false;
      const away = Math.atan2(car.vz, car.vx) + ((side < 0 ? -1 : 1) * Math.PI) / 2;
      person.angle = away;
      person.state = 'flee';
      person.clock = Math.max(person.clock, 1.5);
      person.goal = null;
      return true;
    },

    // Takes health off someone. True if that killed them.
    wound(person, much) {
      if (person.state === 'dead') return false;
      person.hp -= much;
      if (person.hp > 0) return false;
      person.state = 'dead';
      person.clock = 0;
      return true;
    },

    // A place on a pavement or in a park between `near` and `far` metres from a spot, for someone new; null if a few tries find none.
    doorstep(city, x, z, near, far, roll) {
      // Stryker disable EqualityOperator: one try more or less is no difference
      for (let k = 0; k < 12; k++) {
        // Stryker restore EqualityOperator
        const a = roll(628) / 100;
        const d = near + roll(Math.round((far - near) * 10)) / 10;
        const col = Math.floor((x + Math.cos(a) * d) / TILE);
        const row = Math.floor((z + Math.sin(a) * d) / TILE);
        const at = middle(col, row);
        if (p.walkable(tileAt(city, at.x, at.z)) && Math.hypot(at.x - x, at.z - z) >= near) return at;
      }
      return null;
    },
    ...own,
  };
  return p;
}
