// Draws things between the last two steps of the rules. The steps come at a pace of their own, whatever the screen does, so
// without this a fast thing moves by two steps in one picture and by three in the next, and seems to shake.
// Several games share this file, so it is the same in all of them. A game never changes it: it hands `smooth` what it wants
// different. `jump`: how far something may go in one step. Beyond that it was put somewhere else, and is there at once.
export function smooth(own) {
  const s = {
    jump: 2,
    was: new WeakMap(),
    // Call it right before a step, with everything that moves.
    keep(things) {
      for (const o of things) s.was.set(o, { x: o.x, y: o.y ?? 0, z: o.z, angle: o.angle ?? 0 });
    },
    // Where to draw something: the share k of the way from the last step to this one.
    at(o, k) {
      const now = { x: o.x, y: o.y ?? 0, z: o.z, angle: o.angle ?? 0 };
      const a = s.was.get(o);
      if (!a || Math.hypot(now.x - a.x, now.z - a.z) > s.jump) return now;
      const turned = Math.atan2(Math.sin(now.angle - a.angle), Math.cos(now.angle - a.angle));
      return {
        x: a.x + (now.x - a.x) * k,
        y: a.y + (now.y - a.y) * k,
        z: a.z + (now.z - a.z) * k,
        angle: a.angle + turned * k,
      };
    },
    ...own,
  };
  return s;
}
