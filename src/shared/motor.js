// How cars move, crash and come off walls. No drawing in here. Metres, seconds and radians; angle 0 looks east, and angles
// grow clockwise as seen from above. A car is { kind, x, z, angle, vx, vz, spin, wreck, ... }.
// Several games share this file, so it is the same in all of them. A game never changes it: it hands `motor` what it wants
// different, a number or a whole step, and the other steps use that as well.
//   export const { drive, collide } = motor({ spec: car => CARS[car.kind], springs: 1.4 });
export function motor(own) {
  const m = {
    // What a car is like: { long, wide, heavy, push, top, grip, turn }. push: how hard it pulls away. top: its top speed.
    // grip: how fast it stops sliding sideways. heavy: its weight. bounce: how it springs off walls, if not like the others.
    spec: car => car.tune,
    brakes: 26, // metres a second, each second
    backwards: 0.35, // its top speed in reverse, as a share
    slows: { wreck: 3, hand: 1.6, gas: 0.02, none: 0.5 }, // what slows it while it rolls
    crawl: 6, // it turns fully from this pace on
    stiff: 0.45, // how much less it turns at its top speed
    answers: 10, // how fast it follows the wheel
    thrown: 4, // the same while a crash spins it round
    tyres: 45, // the most they take off a slide, in metres a second each second
    hand: { grip: 0.22, tyres: 0.6, turn: 1.35 }, // what the handbrake makes of its grip, its tyres and its turning
    walls: 1.25, // 1 stops dead at a wall, 2 comes back as fast as it came
    cars: 1.3, // the same between two cars

    speedOf: car => Math.hypot(car.vx, car.vz),
    // How fast it goes the way it points (negative when it goes backwards), and how fast it slides to its right.
    ahead: car => car.vx * Math.cos(car.angle) + car.vz * Math.sin(car.angle),
    slide: car => car.vz * Math.cos(car.angle) - car.vx * Math.sin(car.angle),

    // What is left of a slide after dt. Tyres can only hold so much: a car that is hit from the side goes on sliding.
    slip(car, side, hand, dt) {
      const part = hand ? m.hand.grip : 1;
      const lost = Math.min(Math.abs(side) * (1 - Math.exp(-m.spec(car).grip * part * dt)), m.tyres * (hand ? m.hand.tyres : 1) * dt);
      return side - Math.sign(side) * lost;
    },
    // And of its turning, which goes to what the wheel asks for. One that was thrown round faster than it can steer takes longer.
    turn: (car, want, dt) =>
      car.spin + (want - car.spin) * (1 - Math.exp(-(Math.abs(car.spin) > m.spec(car).turn ? m.thrown : m.answers) * dt)),

    // One step. gas -1..1 (against the way it goes, it brakes), steer -1..1, hand: the handbrake.
    drive(car, { gas = 0, steer = 0, hand = false }, dt) {
      const k = m.spec(car);
      const cos = Math.cos(car.angle);
      const sin = Math.sin(car.angle);
      let along = car.vx * cos + car.vz * sin;
      let side = car.vz * cos - car.vx * sin;
      const braking = Math.sign(gas) !== Math.sign(along) && Math.abs(along) > 0.5;
      // Stryker disable EqualityOperator: with no gas there is no push, whichever the limit
      const limit = gas > 0 ? k.top : k.top * m.backwards;
      // Stryker restore EqualityOperator
      if (!car.wreck) along += gas * (braking ? m.brakes : k.push * Math.max(0, 1 - Math.abs(along) / limit)) * dt;
      along *= Math.exp(-(car.wreck ? m.slows.wreck : hand ? m.slows.hand : gas ? m.slows.gas : m.slows.none) * dt);
      side = m.slip(car, side, hand, dt);
      // It turns as it rolls: hardly at a crawl, most at town speed, and less when fast.
      const pace = Math.abs(along);
      const want = car.wreck
        ? 0
        : steer *
          k.turn *
          Math.min(1, pace / m.crawl) *
          (1 - m.stiff * Math.min(1, pace / k.top)) *
          Math.sign(along) *
          (hand ? m.hand.turn : 1);
      car.spin = m.turn(car, want, dt);
      car.vx = along * cos - side * sin;
      car.vz = along * sin + side * cos;
      car.angle += car.spin * dt;
      car.x += car.vx * dt;
      car.z += car.vz * dt;
    },

    // Three circles along a car stand for its body.
    circles(car) {
      const { long, wide } = m.spec(car);
      const r = wide / 2;
      const reach = long / 2 - r;
      const cos = Math.cos(car.angle);
      const sin = Math.sin(car.angle);
      return [reach, 0, -reach].map(d => ({ x: car.x + cos * d, z: car.z + sin * d, r }));
    },

    // How hard it is to turn.
    inertia(car) {
      const { long, wide, heavy } = m.spec(car);
      return (heavy * (long * long + wide * wide)) / 12;
    },

    // A push at a point, which also turns the car.
    shove(car, x, z, px, pz) {
      const { heavy } = m.spec(car);
      car.vx += px / heavy;
      car.vz += pz / heavy;
      car.spin += ((x - car.x) * pz - (z - car.z) * px) / m.inertia(car);
    },

    // How fast a point of the car moves, and how easily it gives way there.
    paceAt: (car, x, z) => [car.vx - car.spin * (z - car.z), car.vz + car.spin * (x - car.x)],
    easeAt(car, x, z, nx, nz) {
      const arm = (x - car.x) * nz - (z - car.z) * nx;
      return 1 / m.spec(car).heavy + (arm * arm) / m.inertia(car);
    },

    // Keeps a car out of walls. inside({ x, z, r }) says how far a circle is in one, and which way is out: { nx, nz, deep },
    // or null. Returns how hard it hit, in metres a second.
    hitWalls(car, inside) {
      let hard = 0;
      for (let k = 0; k < 3; k++) {
        const c = m.circles(car)[k];
        const out = inside(c);
        if (!out) continue;
        const { nx, nz, deep } = out;
        const x = c.x - nx * c.r;
        const z = c.z - nz * c.r;
        car.x += nx * deep;
        car.z += nz * deep;
        const [vx, vz] = m.paceAt(car, x, z);
        const into = -(vx * nx + vz * nz);
        // Stryker disable EqualityOperator: with no closing speed the push is nothing either way
        if (into <= 0) continue;
        // Stryker restore EqualityOperator
        const push = (into * (m.spec(car).bounce ?? m.walls)) / m.easeAt(car, x, z, nx, nz);
        m.shove(car, x, z, nx * push, nz * push);
        hard = Math.max(hard, into);
      }
      return hard;
    },

    // Two cars that can't touch, known at once: only a quick way out, or one flies over the other.
    // Stryker disable all: a weaker test only looks at more pairs that can't touch
    apart(a, b) {
      const far = (m.spec(a).long + m.spec(b).long) / 2;
      return Math.abs(a.x - b.x) > far || Math.abs(a.z - b.z) > far;
    },
    // Stryker restore all

    // Two cars: parts them if they touch, and swaps their pushes. Returns how hard they met, or 0.
    collide(a, b) {
      if (m.apart(a, b)) return 0;
      let worst = null;
      const around = m.circles(b);
      for (const p of m.circles(a))
        for (const q of around) {
          const dx = q.x - p.x;
          const dz = q.z - p.z;
          const d = Math.hypot(dx, dz) || 1e-6;
          const deep = p.r + q.r - d;
          if (deep > 0 && (!worst || deep > worst.deep))
            worst = { deep, nx: dx / d, nz: dz / d, x: p.x + (dx / d) * p.r, z: p.z + (dz / d) * p.r };
        }
      if (!worst) return 0;
      const { nx, nz, deep, x, z } = worst;
      const ma = m.spec(a).heavy;
      const mb = m.spec(b).heavy;
      const share = mb / (ma + mb);
      a.x -= nx * deep * share;
      a.z -= nz * deep * share;
      b.x += nx * deep * (1 - share);
      b.z += nz * deep * (1 - share);
      const [ax, az] = m.paceAt(a, x, z);
      const [bx, bz] = m.paceAt(b, x, z);
      const into = (ax - bx) * nx + (az - bz) * nz;
      // Stryker disable EqualityOperator: with no closing speed the push is nothing, and 0 is returned either way
      if (into <= 0) return 0;
      // Stryker restore EqualityOperator
      const push = (into * m.cars) / (m.easeAt(a, x, z, nx, nz) + m.easeAt(b, x, z, nx, nz));
      m.shove(a, x, z, -nx * push, -nz * push);
      m.shove(b, x, z, nx * push, nz * push);
      return into;
    },

    // Harm from a crash that hard: scratches cost nothing, and it grows with speed.
    harm: hard => Math.max(0, hard - 4) * 2.2,
    ...own,
  };
  return m;
}
