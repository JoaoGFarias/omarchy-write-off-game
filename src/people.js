// ---- The crowd: figures of seven parts, walking, flying and in pieces ------------------------------
const CROWD = 170;
const FIGURE = 9;
let limbs;
let heads;
let bodies = [];
let drawn = [0, 0];
const _part = new THREE.Matrix4();
const _step = new THREE.Matrix4();
const _E = new THREE.Euler();
const _Q = new THREE.Quaternion();
const SKIN_ = SKINS.map(c => new THREE.Color(c));
const LEG_ = [new THREE.Color('#2b2f3d'), new THREE.Color('#1c1d24'), new THREE.Color('#3a4a63'), new THREE.Color('#6d6a62')];
const HAIR_ = ['#2a1b12', '#5b3a1e', '#c79a4b', '#1b1b1d'].map(c => new THREE.Color(c));
const GREY_ = new THREE.Color('#ececec');
const GORE = [mix(PALETTE.red, '#8a0008', 0.75), mix(PALETTE.green, '#2c8a10', 0.5)];
function readyPeople() {
  const many = (geometry, n) => {
    const m = new THREE.InstancedMesh(geometry, seeThrough(std('#ffffff', { roughness: 0.85 })), n);
    m.frustumCulled = false;
    m.castShadow = true;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.setColorAt(0, TINT.set('#ffffff'));
    scene.add(m);
    return m;
  };
  limbs = many(new THREE.CapsuleGeometry(0.5, 1, 3, 8), CROWD * 7);
  heads = many(new THREE.SphereGeometry(0.5, 12, 9), CROWD * 3);
}

// One part, placed on the figure: forward, up, to the side; how it leans; how big; how far it hangs below its joint.
function piece(mesh, k, base, f, y, s, pitch, roll_, sx, sy, sz, drop, color) {
  const n = drawn[k];
  if (n >= mesh.instanceMatrix.count) return;
  _step.compose(V3.set(f, y, s), _Q.setFromEuler(_E.set(roll_, 0, pitch)), S3.set(1, 1, 1));
  _part.multiplyMatrices(base, _step);
  _step.makeTranslation(0, drop, 0);
  _part.multiply(_step);
  _step.makeScale(sx, sy, sz);
  _part.multiply(_step);
  mesh.setMatrixAt(n, _part);
  mesh.setColorAt(n, color);
  drawn[k]++;
}

// look: who it is. swing: how the limbs stand, -1 to 1. only: just that part, for pieces.
function figure(base, look, tone, swing, arms, only = -1, size = 1) {
  const cloth = CLOTHES[look];
  const skin = SKIN_[tone % 4];
  const leg = LEG_[look];
  const old = look === 3;
  const stoop = old ? -0.32 : 0;
  const on = k => only < 0 || only === k;
  const limb = (...a) => piece(limbs, 0, base, ...a);
  const head = (...a) => piece(heads, 1, base, ...a);
  const low = old ? 0.93 : 1;
  if (on(0)) limb(0, 0.86 * low, 0, stoop, 0, 0.36, 0.31, 0.5, 0.3, cloth);
  if (on(1)) {
    const f = old ? 0.24 : 0.02;
    head(f, 1.62 * low, 0, 0, 0, 0.29, 0.34, 0.28, 0, skin);
    head(f - 0.04, 1.7 * low, 0, 0, 0, 0.31, 0.26, 0.31, 0, old ? GREY_ : HAIR_[(tone >> 2) % 4]);
    if (look === 2) head(f + 0.02, 1.76 * low, 0, 0, 0, 0.4, 0.16, 0.36, 0, TINT.set(PALETTE.yellow));
  }
  if (on(2)) limb(old ? 0.18 : 0, 1.38 * low, 0.27, arms ?? -swing * 0.9, arms ? 0.5 : 0.08, 0.13, 0.3, 0.13, -0.27, arms ? skin : cloth);
  if (on(3)) limb(old ? 0.18 : 0, 1.38 * low, -0.27, arms ?? swing * 0.9, arms ? -0.5 : -0.08, 0.13, 0.3, 0.13, -0.27, arms ? skin : cloth);
  if (on(4)) limb(0, 0.84 * low, 0.12, swing, 0, 0.17, 0.4, 0.18, -0.4, leg);
  if (on(5)) limb(0, 0.84 * low, -0.12, -swing, 0, 0.17, 0.4, 0.18, -0.4, leg);
  if (on(6) && old) limb(0.42, 0.95, 0.3, 0.15, 0, 0.05, 0.45, 0.05, -0.42, TINT.set('#6b3f22'));
  if (on(6) && look === 1) limb(0.05 - swing * 0.3, 0.72, 0.36, 0, 0, 0.36, 0.15, 0.1, 0, LEG_[1]);
}

// Someone was hit: they fly on whole, or in pieces when it was hard. With no blood chosen, they only tumble.
function fling(event, gore) {
  const pace = Math.hypot(event.vx, event.vz);
  const tone = Math.floor(Math.random() * 16);
  const apart = gore < 2 && (pace > 17 || event.how === 'blast');
  const up = event.how === 'zap' ? 6 : 3 + pace * 0.22;
  const one = part => ({
    x: event.x,
    y: 0.9,
    z: event.z,
    vx: event.vx * 0.85 + (Math.random() - 0.5) * (part >= 0 ? 7 : 2),
    vy: up * (0.7 + Math.random() * 0.6),
    vz: event.vz * 0.85 + (Math.random() - 0.5) * (part >= 0 ? 7 : 2),
    a: Math.random() * 6.28,
    b: 0,
    spin: 5 + Math.random() * 9,
    turn: -event.angle,
    look: event.look,
    tone,
    part,
    t: 0,
    still: false,
  });
  if (apart) for (const part of [0, 1, 2, 3, 4, 5, 6]) bodies.push(one(part));
  else bodies.push(one(-1));
  while (bodies.length > 260) bodies.shift();
}

const HOLD = [0.86, 1.62, 1.1, 1.1, 0.45, 0.45, 0.6];
function drawPeople(dt, race, eyeAt, moving, k) {
  drawn = [0, 0];
  const ice = !!race.perks.frozen;
  const big = race.perks.big ? 1.7 : 1;
  const near = race.people.filter(p => (p.x - eyeAt.x) ** 2 + (p.z - eyeAt.z) ** 2 < 130 ** 2);
  for (const person of near) {
    person.tone ??= Math.floor(Math.abs(person.x * 7 + person.z * 13)) % 16;
    const at = moves.at(person, k);
    const run = person.state === 'flee';
    const t = race.time * (run ? 15 : 7) + person.tone;
    const swing = ice || (race.count > 0 && !run) ? 0 : Math.sin(t) * (run ? 0.95 : 0.5);
    _figure.compose(
      V3.set(at.x, run && !ice ? Math.abs(Math.sin(t)) * 0.08 : 0, at.z),
      _Q.setFromAxisAngle(UP, -person.angle),
      S3.set(big, big, big),
    );
    figure(_figure.clone(), person.look, person.tone, swing, run ? 2.7 + Math.sin(t * 1.3) * 0.25 : null);
  }
  for (const body of bodies) {
    if (moving && !body.still) {
      body.t += dt;
      body.vy -= 15 * dt;
      body.x += body.vx * dt;
      body.y += body.vy * dt;
      body.z += body.vz * dt;
      body.b += body.spin * dt;
      const floor = body.part >= 0 ? 0.15 : 0.22;
      if (body.y < floor) {
        body.y = floor;
        if (body.vy < -4) {
          body.vy *= -0.35;
          body.spin *= 0.6;
        } else {
          body.vy = 0;
          body.b = Math.round(body.b / Math.PI - 0.5) * Math.PI + Math.PI / 2;
        }
        body.vx *= 0.55;
        body.vz *= 0.55;
        if (Math.hypot(body.vx, body.vz) < 0.4 && !body.vy) body.still = true;
      }
      const wall = inWall(race.city, { x: body.x, z: body.z, r: 0.2 }, t => t === BUILDING);
      if (wall && body.y < 12) {
        body.x += wall.nx * wall.deep;
        body.z += wall.nz * wall.deep;
        body.vx *= -0.3;
        body.vz *= -0.3;
      }
    }
    if ((body.x - eyeAt.x) ** 2 + (body.z - eyeAt.z) ** 2 > 110 ** 2) continue;
    _figure.compose(V3.set(body.x, body.y, body.z), _Q.setFromEuler(_E.set(0, body.turn, body.b, 'YZX')), S3.set(1, 1, 1));
    _E.order = 'XYZ';
    const base = _figure.clone().multiply(_step.makeTranslation(0, -(body.part >= 0 ? HOLD[body.part] : 0.95), 0));
    figure(base, body.look, body.tone, body.part >= 0 ? 0 : 0.6, null, body.part);
  }
  [limbs, heads].forEach((m, k) => {
    m.count = drawn[k];
    m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
  });
}

const _figure = new THREE.Matrix4();
