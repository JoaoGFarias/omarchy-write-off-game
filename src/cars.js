// ---- The cars: built from slabs and wheels, and dented where they were hit -------------------------
const BOX = new THREE.BoxGeometry(1, 1, 1);
const WHEEL = new THREE.CylinderGeometry(0.36, 0.36, 0.26, 16).rotateX(Math.PI / 2);
const HUB = new THREE.CylinderGeometry(0.19, 0.19, 0.28, 8).rotateX(Math.PI / 2);
let bits;
let ownBits; // the same for your own car, which never thins out
let scorched;
let ownScorched;
const PAINT_OF = {
  coupe: 'accent',
  runabout: 'magenta',
  taxi: 'yellow',
  racer: 'green',
  icecream: 'cyan',
  hearse: 'muted',
  lorry: 'orange',
};

function readyCars() {
  ownScorched = std('#1b1715');
  scorched = seeThrough(ownScorched.clone());
  ownBits = {
    glass: std(mix(BG, PALETTE.blue, 0.25), { roughness: 0.12, metalness: 0.5 }),
    dark: std('#17181c'),
    steel: std('#9aa0ab', { roughness: 0.3, metalness: 0.7 }),
    cream: std('#fff1d6'),
    wafer: std('#d39a55'),
    wood: std('#6b3f22'),
    lamp: new THREE.MeshBasicMaterial({ color: '#fff2c8' }),
    tail: new THREE.MeshBasicMaterial({ color: mix(PALETTE.red, '#ff0000', 0.4) }),
  };
  bits = Object.fromEntries(Object.entries(ownBits).map(([k, m]) => [k, seeThrough(m.clone())]));
}

function carView(car) {
  const { long, wide } = CARS[car.kind];
  const model = new THREE.Group();
  const shell = new THREE.Group();
  const rest = new THREE.Group();
  const kind = car.kind;
  const own = car.kind === 'coupe';
  const parts = own ? ownBits : bits;
  const look = m => (own ? m : seeThrough(m));
  const paint = look(
    std(kind === 'hearse' ? '#22232b' : mix(PALETTE[PAINT_OF[kind]], '#ffffff', 0.05), { roughness: 0.32, metalness: 0.25 }),
  );
  // A slab with a grid fine enough to be dented. lean: how much smaller its top is, lengthways and across.
  const slab = (group, m, x, y, z, l, h, b, lean = [1, 1], cut = 1) => {
    const box = new THREE.BoxGeometry(l, h, b, cut * 6, cut * 2, cut * 4);
    const points = box.attributes.position;
    for (let i = 0; i < points.count; i++) {
      const k = points.getY(i) / h + 0.5;
      points.setX(i, points.getX(i) * (1 - (1 - lean[0]) * k));
      points.setZ(i, points.getZ(i) * (1 - (1 - lean[1]) * k));
    }
    box.computeVertexNormals();
    const mesh = new THREE.Mesh(box, m);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    group.add(mesh);
    return mesh;
  };
  const wheels = [];
  const wheel = (x, s, k = 1) => {
    const wheelGroup = new THREE.Group();
    const a = new THREE.Mesh(WHEEL, parts.dark);
    const b = new THREE.Mesh(HUB, parts.steel);
    a.castShadow = true;
    wheelGroup.add(a, b);
    wheelGroup.scale.setScalar(k);
    wheelGroup.position.set(x, 0.36 * k, s * (wide / 2 - 0.1));
    model.add(wheelGroup);
    wheels.push(wheelGroup);
  };
  for (const x of [long * 0.32, -long * 0.32]) for (const s of [-1, 1]) wheel(x, s, kind === 'lorry' ? 1.35 : own && x < 0 ? 1.15 : 1);
  if (kind === 'lorry') {
    slab(shell, paint, long / 2 - 1.05, 1.65, 0, 1.9, 2.1, wide, [0.9, 0.95]);
    slab(rest, parts.glass, long / 2 - 0.22, 2.05, 0, 0.4, 0.8, wide * 0.84);
    slab(rest, parts.dark, 0, 0.72, 0, long, 0.3, wide * 0.7);
    slab(shell, paint, -1.05, 1.15, 0, long - 2.2, 0.5, wide);
    for (const x of [-3.1, -2.1, -1.1, -0.1, 0.9])
      for (const s of [-1, 1]) slab(rest, parts.steel, x, 1.75, s * wide * 0.47, 0.12, 0.9, 0.12);
    for (const s of [-1, 1]) slab(rest, parts.steel, long / 2 - 2.15, 2.5, s * 0.95, 0.2, 2.2, 0.2);
    slab(rest, parts.steel, long / 2 + 0.12, 0.75, 0, 0.2, 0.6, wide * 1.05);
  } else if (kind === 'icecream') {
    slab(shell, paint, -0.3, 1.5, 0, long - 0.6, 1.9, wide, [0.97, 0.95]);
    slab(shell, paint, long / 2 - 0.4, 0.75, 0, 0.9, 0.7, wide * 0.95, [0.8, 0.95]);
    slab(rest, parts.glass, long / 2 - 0.58, 1.75, 0, 0.1, 0.8, wide * 0.84);
    slab(rest, parts.cream, -0.6, 1.85, 0, 2.2, 0.75, wide * 1.01);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.3, 12).rotateX(Math.PI), parts.wafer);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.5, 14, 10), parts.cream);
    cone.position.set(-0.9, 3.1, 0);
    ball.position.set(-0.9, 3.85, 0);
    cone.castShadow = ball.castShadow = true;
    rest.add(cone, ball);
  } else {
    const deck = kind === 'racer' ? 0.66 : 0.82;
    const back = kind === 'hearse';
    slab(shell, paint, 0, deck / 2 + 0.2, 0, long, deck - 0.12, wide, [0.96, 0.92]);
    if (back) {
      slab(rest, parts.glass, -0.75, deck + 0.42, 0, long * 0.62, 0.72, wide * 0.86, [0.92, 0.84]);
      slab(shell, paint, -0.75, deck + 0.82, 0, long * 0.58, 0.1, wide * 0.76);
      slab(rest, parts.wood, -1.3, deck + 0.3, 0, 2.1, 0.4, 0.75);
    } else {
      slab(rest, parts.glass, -0.25, deck + 0.34, 0, long * 0.5, 0.56, wide * 0.88, [0.68, 0.8]);
      slab(shell, paint, -0.27, deck + 0.64, 0, long * 0.33, 0.08, wide * 0.7);
    }
    if (kind === 'taxi') slab(rest, parts.lamp, -0.27, deck + 0.8, 0, 0.3, 0.22, 0.8);
    if (kind === 'racer') {
      slab(shell, paint, -long / 2 + 0.25, 1.15, 0, 0.45, 0.07, wide);
      for (const s of [-1, 1]) slab(rest, parts.dark, -long / 2 + 0.25, 0.9, s * 0.6, 0.1, 0.5, 0.1);
    }
    if (kind === 'runabout') for (const s of [-1, 1]) slab(rest, parts.cream, 0.95, deck + 0.02, s * 0.3, 1.2, 0.05, 0.2);
    if (own) {
      slab(rest, parts.dark, 1.1, deck + 0.1, 0, 0.8, 0.28, 0.6);
      for (const s of [-0.28, 0.28]) slab(rest, parts.steel, 0, deck + 0.02, s, long * 0.94, 0.03, 0.16);
      slab(rest, parts.steel, long / 2 + 0.14, 0.62, 0, 0.16, 0.5, wide * 0.92);
      for (const s of [-1, 1]) slab(rest, parts.steel, -long / 2 - 0.05, 0.3, s * 0.6, 0.4, 0.14, 0.14);
      model.spikes = new THREE.Group();
      for (let k = -3; k <= 3; k++) {
        const c = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.7, 6).rotateZ(-Math.PI / 2), parts.steel);
        c.position.set(long / 2 + 0.5, 0.6, k * 0.27);
        model.spikes.add(c);
      }
      model.add(model.spikes);
    }
  }
  for (const s of [-1, 1]) {
    slab(rest, parts.lamp, long / 2 - 0.01, 0.68, s * wide * 0.35, 0.08, 0.2, 0.36);
    slab(rest, parts.tail, -long / 2 + 0.01, 0.7, s * wide * 0.35, 0.08, 0.18, 0.42);
  }
  slab(rest, parts.cream, -long / 2, 0.45, 0, 0.05, 0.15, 0.55);
  fuse(shell);
  fuse(rest);
  model.add(shell, rest);
  model.wheels = wheels;
  model.shell = shell.children[0];
  model.whole = model.shell.geometry.attributes.position.array.slice();
  model.shown = [0, 0, 0, 0];
  model.lean = 0;
  model.dip = 0;
  scene.add(model);
  return model;
}

// Pushes the painted shell in where it was hit: front, right, back, left.
function dent(view, dents) {
  if (dents.every((d, k) => Math.abs(d - view.shown[k]) < 0.06)) return;
  view.shown = [...dents];
  const points = view.shell.geometry.attributes.position;
  const was = view.whole;
  view.shell.geometry.computeBoundingBox();
  const reach = [0, 0];
  for (let i = 0; i < was.length; i += 3) {
    reach[0] = Math.max(reach[0], Math.abs(was[i]));
    reach[1] = Math.max(reach[1], Math.abs(was[i + 2]));
  }
  for (let i = 0; i < was.length; i += 3) {
    const x = was[i];
    const y = was[i + 1];
    const z = was[i + 2];
    const fx = x / reach[0];
    const fz = z / reach[1];
    const jitter = Math.sin(Math.round(x * 5) * 12.9 + Math.round(z * 6) * 78.2 + Math.round(y * 5) * 37.7) * 0.5 + 0.5;
    let nx = x;
    let ny = y;
    let nz = z;
    [
      [fx, 0],
      [fz, 1],
      [-fx, 0],
      [-fz, 1],
    ].forEach(([f, side], k) => {
      const deep = (Math.max(0, f - 0.35) / 0.65) * dents[k];
      if (!deep) return;
      if (side) nz -= Math.sign(z) * deep * (0.12 + jitter * 0.3);
      else nx -= Math.sign(x) * deep * (0.2 + jitter * 0.6);
      ny += deep * (jitter - 0.45) * 0.42;
    });
    points.setXYZ(i / 3, nx, ny, nz);
  }
  points.needsUpdate = true;
  view.shell.geometry.computeVertexNormals();
}
