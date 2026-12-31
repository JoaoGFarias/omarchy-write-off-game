// ---- The crowd: figures of seven parts, walking, flying and in pieces ------------------------------
const CROWD = 170;
const FIGURE = 9;
let limbs;
let heads;
let bodies = [];
let drawn = [0, 0];
const _A = new THREE.Matrix4();
const _B = new THREE.Matrix4();
const _E = new THREE.Euler();
const _Q = new THREE.Quaternion();
const SKIN_ = SKINS.map(c => new THREE.Color(c));
const LEG_ = [new THREE.Color('#2b2f3d'), new THREE.Color('#1c1d24'), new THREE.Color('#3a4a63'), new THREE.Color('#6d6a62')];
const HAIR_ = ['#2a1b12', '#5b3a1e', '#c79a4b', '#1b1b1d'].map(c => new THREE.Color(c));
const GREY_ = new THREE.Color('#ececec');
const GORE = [mix(PALETTE.red, '#8a0008', 0.75), mix(PALETTE.green, '#2c8a10', 0.5)];
function readyPeople() {
  const many = (geometry, n) => {
    const m = new THREE.InstancedMesh(geometry, std('#ffffff', { roughness: 0.85 }), n);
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
  _B.compose(V3.set(f, y, s), _Q.setFromEuler(_E.set(roll_, 0, pitch)), S3.set(1, 1, 1));
  _A.multiplyMatrices(base, _B);
  _B.makeTranslation(0, drop, 0);
  _A.multiply(_B);
  _B.makeScale(sx, sy, sz);
  _A.multiply(_B);
  mesh.setMatrixAt(n, _A);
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
  const L = (...a) => piece(limbs, 0, base, ...a);
  const H = (...a) => piece(heads, 1, base, ...a);
  const low = old ? 0.93 : 1;
  if (on(0)) L(0, 0.86 * low, 0, stoop, 0, 0.36, 0.31, 0.5, 0.3, cloth);
  if (on(1)) {
    const f = old ? 0.24 : 0.02;
    H(f, 1.62 * low, 0, 0, 0, 0.29, 0.34, 0.28, 0, skin);
    H(f - 0.04, 1.7 * low, 0, 0, 0, 0.31, 0.26, 0.31, 0, old ? GREY_ : HAIR_[(tone >> 2) % 4]);
    if (look === 2) H(f + 0.02, 1.76 * low, 0, 0, 0, 0.4, 0.16, 0.36, 0, TINT.set(PALETTE.yellow));
  }
  if (on(2)) L(old ? 0.18 : 0, 1.38 * low, 0.27, arms ?? -swing * 0.9, arms ? 0.5 : 0.08, 0.13, 0.3, 0.13, -0.27, arms ? skin : cloth);
  if (on(3)) L(old ? 0.18 : 0, 1.38 * low, -0.27, arms ?? swing * 0.9, arms ? -0.5 : -0.08, 0.13, 0.3, 0.13, -0.27, arms ? skin : cloth);
  if (on(4)) L(0, 0.84 * low, 0.12, swing, 0, 0.17, 0.4, 0.18, -0.4, leg);
  if (on(5)) L(0, 0.84 * low, -0.12, -swing, 0, 0.17, 0.4, 0.18, -0.4, leg);
  if (on(6) && old) L(0.42, 0.95, 0.3, 0.15, 0, 0.05, 0.45, 0.05, -0.42, TINT.set('#6b3f22'));
  if (on(6) && look === 1) L(0.05 - swing * 0.3, 0.72, 0.36, 0, 0, 0.36, 0.15, 0.1, 0, LEG_[1]);
}

// Someone was hit: they fly on whole, or in pieces when it was hard. With no blood chosen, they only tumble.
function fling(e, gore) {
  const pace = Math.hypot(e.vx, e.vz);
  const tone = Math.floor(Math.random() * 16);
  const apart = gore < 2 && (pace > 17 || e.how === 'blast');
  const up = e.how === 'zap' ? 6 : 3 + pace * 0.22;
  const one = part => ({
    x: e.x,
    y: 0.9,
    z: e.z,
    vx: e.vx * 0.85 + (Math.random() - 0.5) * (part >= 0 ? 7 : 2),
    vy: up * (0.7 + Math.random() * 0.6),
    vz: e.vz * 0.85 + (Math.random() - 0.5) * (part >= 0 ? 7 : 2),
    a: Math.random() * 6.28,
    b: 0,
    spin: 5 + Math.random() * 9,
    turn: -e.angle,
    look: e.look,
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
function drawPeople(dt, race, eyeAt, moving) {
  drawn = [0, 0];
  const ice = !!race.perks.frozen;
  const big = race.perks.big ? 1.7 : 1;
  const near = race.people.filter(p => (p.x - eyeAt.x) ** 2 + (p.z - eyeAt.z) ** 2 < 130 ** 2);
  for (const p of near) {
    p.tone ??= Math.floor(Math.abs(p.x * 7 + p.z * 13)) % 16;
    const run = p.state === 'flee';
    const t = race.time * (run ? 15 : 7) + p.tone;
    const swing = ice || (race.count > 0 && !run) ? 0 : Math.sin(t) * (run ? 0.95 : 0.5);
    _M.compose(V3.set(p.x, run && !ice ? Math.abs(Math.sin(t)) * 0.08 : 0, p.z), _Q.setFromAxisAngle(UP, -p.angle), S3.set(big, big, big));
    figure(_M.clone(), p.look, p.tone, swing, run ? 2.7 + Math.sin(t * 1.3) * 0.25 : null);
  }
  for (const b of bodies) {
    if (moving && !b.still) {
      b.t += dt;
      b.vy -= 15 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      b.b += b.spin * dt;
      const floor = b.part >= 0 ? 0.15 : 0.22;
      if (b.y < floor) {
        b.y = floor;
        if (b.vy < -4) {
          b.vy *= -0.35;
          b.spin *= 0.6;
        } else {
          b.vy = 0;
          b.b = Math.round(b.b / Math.PI - 0.5) * Math.PI + Math.PI / 2;
        }
        b.vx *= 0.55;
        b.vz *= 0.55;
        if (Math.hypot(b.vx, b.vz) < 0.4 && !b.vy) b.still = true;
      }
      const wall = inWall(race.city, { x: b.x, z: b.z, r: 0.2 }, t => t === BUILDING);
      if (wall && b.y < 12) {
        b.x += wall.nx * wall.deep;
        b.z += wall.nz * wall.deep;
        b.vx *= -0.3;
        b.vz *= -0.3;
      }
    }
    if ((b.x - eyeAt.x) ** 2 + (b.z - eyeAt.z) ** 2 > 110 ** 2) continue;
    _M.compose(V3.set(b.x, b.y, b.z), _Q.setFromEuler(_E.set(0, b.turn, b.b, 'YZX')), S3.set(1, 1, 1));
    _E.order = 'XYZ';
    const base = _M.clone().multiply(_B.makeTranslation(0, -(b.part >= 0 ? HOLD[b.part] : 0.95), 0));
    figure(base, b.look, b.tone, b.part >= 0 ? 0 : 0.6, null, b.part);
  }
  [limbs, heads].forEach((m, k) => {
    m.count = drawn[k];
    m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
  });
}

const _M = new THREE.Matrix4();
