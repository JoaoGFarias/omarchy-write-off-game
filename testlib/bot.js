// A driver for tests: keeps to the track like a rival does, but turns aside for people or rivals in front of it.
import { ahead, speedOf } from '../src/motor.js';
import { rival, tick, tow } from '../src/race.js';

const turned = a => Math.atan2(Math.sin(a), Math.cos(a));
// aim: 'laps', 'streets' or 'rivals'. lost: is kept between calls by the caller.
export function drive(r, aim = 'laps') {
  const { me } = r;
  me.mood = 99;
  me.prey = false;
  me.spite = 0;
  let input = rival({ ...r, grade: 1, me: { x: 1e6, z: 1e6, vx: 0, vz: 0 } }, me, 1 / 60);
  if (aim !== 'laps' && me.back <= 0) {
    let best = aim === 'rivals' ? 45 : 32;
    let off = null;
    for (const p of aim === 'rivals' ? r.cars.filter(c => c !== me && !c.wreck) : r.people) {
      const d = Math.hypot(p.x - me.x, p.z - me.z);
      const a = turned(Math.atan2(p.z - me.z, p.x - me.x) - me.angle);
      if (d < best && Math.abs(a) < 0.9) {
        best = d;
        off = a;
      }
    }
    if (off !== null) input = { gas: aim === 'streets' && ahead(me) > 15 ? 0 : 1, steer: Math.max(-1, Math.min(1, off * 2.4)) };
  }
  return { ...input, mend: me.hp < me.tune.hp * 0.45 };
}

export function race(r, aim, seconds = 900, watch = () => {}) {
  for (let n = 0; n < seconds * 60 && !r.over; n++) {
    tick(r, drive(r, aim), 1 / 60);
    watch(r, n);
    r.events.length = 0;
  }
  return r;
}

export { speedOf, tow };
