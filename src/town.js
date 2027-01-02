// ---- The town, painted and built. Which street is where is decided in city.js. --------------------
const DARK = PALETTE.mode === 'dark';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mix = (a, b, k) => new THREE.Color(a).lerp(new THREE.Color(b), k);
const BG = PALETTE.background;
const FG = PALETTE.foreground;
const GROUND = {
  tar: mix(BG, FG, DARK ? 0.1 : 0.42),
  slab: mix(BG, FG, DARK ? 0.3 : 0.2),
  line: mix(BG, FG, DARK ? 0.75 : 0.02),
  grass: mix(PALETTE.green, BG, DARK ? 0.62 : 0.42),
  sea: mix(PALETTE.blue, BG, DARK ? 0.62 : 0.35),
  yard: mix(PALETTE.orange, BG, DARK ? 0.72 : 0.5),
};

const css = c => `#${c.getHexString()}`;
const PAINTS = ['red', 'blue', 'green', 'yellow', 'cyan', 'magenta', 'orange'].map(k =>
  mix(PALETTE[k], DARK ? '#ffffff' : '#000000', 0.06),
);
const CLOTHES = [mix(FG, PALETTE.blue, 0.5), mix(BG, FG, 0.35), mix(PALETTE.orange, FG, 0.2), mix(PALETTE.magenta, FG, 0.45)];
const SKINS = ['#f0c8a4', '#d29b72', '#9a6545', '#5f3d2a'];
let town = null;
let mapBase;
const M4 = new THREE.Matrix4();
const Q4 = new THREE.Quaternion();
const V3 = new THREE.Vector3();
const S3 = new THREE.Vector3(1, 1, 1);
const UP = new THREE.Vector3(0, 1, 0);
const TINT = new THREE.Color();
const hide = new THREE.Matrix4().makeScale(0, 0, 0);
const place = (x, y, z, turn = 0, sx = 1, sy = sx, sz = sx) =>
  M4.compose(V3.set(x, y, z), Q4.setFromAxisAngle(UP, -turn), S3.set(sx, sy, sz));
const std = (color, more = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...more });

// Whatever stands between the camera and the car thins out to a fine grid of dots, and so does anything right before the lens.
// It depends only on the place of each point, so nothing blinks when something passes through the view. Shadows stay whole.
// at: the car, seen from the camera. near: how much of the car lies on the camera's side of that point.
const inView = { at: { value: new THREE.Vector3(0, 0, -8) }, near: { value: 2.5 } };
function seeThrough(material) {
  material.onBeforeCompile = shader => {
    shader.uniforms.carAt = inView.at;
    shader.uniforms.carNear = inView.near;
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'varying vec3 vSeen;\nvoid main() {')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvSeen = mvPosition.xyz;');
    shader.fragmentShader = shader.fragmentShader.replace(
      'void main() {',
      `uniform vec3 carAt;
      uniform float carNear;
      varying vec3 vSeen;
      float grid2(vec2 p) { p = floor(mod(p, 2.0)); return mod(2.0 * p.x + 3.0 * p.y, 4.0); }
      void main() {
        float deep = max(0.01, -vSeen.z);
        float far = -carAt.z;
        float front = far - carNear;
        vec2 off = vSeen.xy * far / deep - carAt.xy;
        float between = (1.0 - smoothstep(3.0, 5.0, length(off * vec2(0.85, 1.15)))) * clamp((front - deep) / 0.7, 0.0, 1.0);
        float lens = clamp((min(far * 0.62, front) - deep) / (far * 0.2), 0.0, 1.0);
        float dots = (4.0 * grid2(gl_FragCoord.xy) + grid2(gl_FragCoord.xy / 2.0) + 0.5) / 16.0;
        if (max(between, lens) * 0.92 > dots) discard;`,
    );
  };
  material.customProgramCacheKey = () => 'see-through';
  return material;
}

// The ground, painted once: tar, kerbs, lines, crossings, grass and water.
function groundPicture(city) {
  const tilePixels = 36;
  const canvas = document.createElement('canvas');
  const ink = canvas.getContext('2d');
  canvas.width = W * tilePixels;
  canvas.height = H * tilePixels;
  const luck = dice(99);
  const paint = [GROUND.sea, GROUND.tar, GROUND.slab, GROUND.slab, GROUND.grass, GROUND.yard].map(css);
  for (let r = 0; r < H; r++)
    for (let k = 0; k < W; k++) {
      const t = city.tiles[r * W + k];
      ink.fillStyle = paint[t];
      ink.fillRect(k * tilePixels, r * tilePixels, tilePixels, tilePixels);
      if (t === PAVEMENT || t === BUILDING) {
        ink.strokeStyle = css(mix(GROUND.slab, BG, 0.22));
        ink.lineWidth = 1;
        for (const d of [0, tilePixels / 2]) {
          ink.strokeRect(k * tilePixels + d, r * tilePixels, tilePixels / 2, tilePixels / 2);
          ink.strokeRect(k * tilePixels + d, r * tilePixels + tilePixels / 2, tilePixels / 2, tilePixels / 2);
        }
      } else
        for (let n = 0; n < 16; n++) {
          ink.fillStyle = css(
            mix(t === ROAD ? GROUND.tar : t === PARK ? GROUND.grass : t === YARD ? GROUND.yard : GROUND.sea, luck(2) ? FG : BG, 0.09),
          );
          ink.fillRect(k * tilePixels + luck(tilePixels), r * tilePixels + luck(tilePixels), 1 + luck(t === WATER ? 7 : 2), 1 + luck(2));
        }
    }
  const line = css(GROUND.line);
  ink.fillStyle = line;
  for (let n = 0; n < city.xs.length * city.ys.length; n++)
    for (const way of [0, 1]) {
      const m = onward(city, n, way);
      if (m < 0) continue;
      const a = crossing(city, n);
      const b = crossing(city, m);
      const k = tilePixels / TILE;
      const long = (Math.abs(a.x - b.x) + Math.abs(a.z - b.z)) * k;
      ink.save();
      ink.translate(a.x * k, a.z * k);
      if (way) ink.rotate(Math.PI / 2);
      ink.globalAlpha = 0.75;
      for (let d = 2.1 * tilePixels; d < long - 2.1 * tilePixels; d += 40) ink.fillRect(d, -1.5, 20, 3);
      ink.globalAlpha = 0.6;
      for (const d of [1.15 * tilePixels, long - 1.75 * tilePixels])
        for (let s = (-1.8 * tilePixels) / 2 - 1; s < (1.8 * tilePixels) / 2; s += 12) ink.fillRect(d, s, 0.6 * tilePixels, 6);
      ink.restore();
    }
  ink.globalAlpha = 1;
  ink.strokeStyle = css(mix(GROUND.slab, FG, 0.35));
  ink.lineWidth = 4; // kerbs
  for (let r = 1; r < H - 1; r++)
    for (let k = 1; k < W - 1; k++)
      if (city.tiles[r * W + k] === ROAD) {
        ink.beginPath();
        if (city.tiles[r * W + k - 1] !== ROAD) {
          ink.moveTo(k * tilePixels, r * tilePixels);
          ink.lineTo(k * tilePixels, r * tilePixels + tilePixels);
        }
        if (city.tiles[r * W + k + 1] !== ROAD) {
          ink.moveTo(k * tilePixels + tilePixels, r * tilePixels);
          ink.lineTo(k * tilePixels + tilePixels, r * tilePixels + tilePixels);
        }
        if (city.tiles[r * W - W + k] !== ROAD) {
          ink.moveTo(k * tilePixels, r * tilePixels);
          ink.lineTo(k * tilePixels + tilePixels, r * tilePixels);
        }
        if (city.tiles[r * W + W + k] !== ROAD) {
          ink.moveTo(k * tilePixels, r * tilePixels + tilePixels);
          ink.lineTo(k * tilePixels + tilePixels, r * tilePixels + tilePixels);
        }
        ink.stroke();
      }
  return canvas;
}

const sidesOf = house => {
  const x0 = house.x * TILE + 0.3;
  const z0 = house.y * TILE + 0.3;
  const x1 = (house.x + house.w) * TILE - 0.3;
  const z1 = (house.y + house.h) * TILE - 0.3;
  return [
    [x0, z1, x1, z1, 0, 1],
    [x1, z1, x1, z0, 1, 0],
    [x1, z0, x0, z0, 0, -1],
    [x0, z0, x0, z1, -1, 0],
  ];
};

function buildTown(city) {
  if (town) {
    scene.remove(town);
    town.traverse(o => {
      o.geometry?.dispose();
      o.material?.map?.dispose();
      o.material?.emissiveMap?.dispose();
    });
  }
  town = new THREE.Group();
  scene.add(town);
  const pic = groundPicture(city);
  const tex = new THREE.CanvasTexture(pic);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  mapBase = pic;
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(W * TILE, H * TILE).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }),
  );
  ground.position.set((W * TILE) / 2, 0, (H * TILE) / 2);
  ground.receiveShadow = true;
  town.add(ground);
  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(W * TILE + 900, H * TILE + 900).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: GROUND.sea, roughness: 0.95 }),
  );
  sea.position.set((W * TILE) / 2, -0.3, (H * TILE) / 2);
  town.add(sea);
  // Walls with lit windows, all houses in one shape; roofs with a rim, a hut and some pipes.
  const facade = document.createElement('canvas');
  const lit = document.createElement('canvas');
  for (const q of [facade, lit]) {
    q.width = q.height = 64;
  }
  const a = facade.getContext('2d');
  const b = lit.getContext('2d');
  a.fillStyle = '#ffffff';
  a.fillRect(0, 0, 64, 64);
  b.fillStyle = '#000';
  b.fillRect(0, 0, 64, 64);
  for (let k = 0; k < 4; k++) {
    const x = 6 + (k % 2) * 32;
    const y = 8 + (k >> 1) * 32;
    a.fillStyle = '#48505f';
    a.fillRect(x, y, 20, 17);
    if (k !== 1) {
      b.fillStyle = k ? '#8a6a30' : '#ffd27a';
      b.fillRect(x, y, 20, 17);
    }
  }
  const wrap = q => {
    const t = new THREE.CanvasTexture(q);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const pos = [];
  const nor = [];
  const uv = [];
  const col = [];
  const roofs = [];
  const tops = [mix(FG, PALETTE.red, 0.45), mix(FG, PALETTE.blue, 0.45), mix(FG, PALETTE.yellow, 0.35), mix(FG, BG, 0.35)].map(c =>
    c.lerp(new THREE.Color(BG), DARK ? 0.45 : 0.15),
  );
  for (const house of city.buildings) {
    const x0 = house.x * TILE + 0.3;
    const z0 = house.y * TILE + 0.3;
    const x1 = (house.x + house.w) * TILE - 0.3;
    const z1 = (house.y + house.h) * TILE - 0.3;
    const up = 5 + house.tall * 3.2;
    const roofColour = tops[house.look];
    house.up = up;
    for (const [ax, az, bx, bz, nx, nz] of sidesOf(house)) {
      const long = Math.round(Math.hypot(bx - ax, bz - az) / 4);
      const t = Math.max(1, Math.round(up / 4));
      for (const [x, y, z, u, v] of [
        [ax, 0, az, 0, 0],
        [bx, 0, bz, long, 0],
        [bx, up, bz, long, t],
        [ax, 0, az, 0, 0],
        [bx, up, bz, long, t],
        [ax, up, az, 0, t],
      ]) {
        pos.push(x, y, z);
        nor.push(nx, 0, nz);
        uv.push(u, v);
        col.push(roofColour.r, roofColour.g, roofColour.b);
      }
    }
    roofs.push(
      [(x0 + x1) / 2, up, (z0 + z1) / 2, x1 - x0, 0.3, z1 - z0, roofColour, 1],
      [(x0 + x1) / 2, up + 0.25, (z0 + z1) / 2, x1 - x0 - 0.8, 0.3, z1 - z0 - 0.8, roofColour, 0.72],
    );
    if (house.w > 2 && house.h > 1) roofs.push([x0 + 2.6, up + 1, z0 + 2.4, 2.4, 1.6, 2, roofColour, 1.15]);
    if (house.w * house.h > 7) for (const d of [0, 1.6]) roofs.push([x1 - 2 - d, up + 0.7, z1 - 2.2, 1.1, 0.9, 1.6, roofColour, 0.95]);
  }
  const walls = new THREE.BufferGeometry();
  for (const [k, list, n] of [
    ['position', pos, 3],
    ['normal', nor, 3],
    ['uv', uv, 2],
    ['color', col, 3],
  ])
    walls.setAttribute(k, new THREE.Float32BufferAttribute(list, n));
  // Shops along the ground floor: a front of glass, a door, a coloured awning. Four kinds side by side in one picture.
  const front = document.createElement('canvas');
  const glow = document.createElement('canvas');
  front.width = glow.width = 1024;
  front.height = glow.height = 128;
  const frontInk = front.getContext('2d');
  const glowInk = glow.getContext('2d');
  glowInk.fillStyle = '#000';
  glowInk.fillRect(0, 0, 1024, 128);
  ['red', 'green', 'blue', 'yellow', 'magenta', 'cyan', 'orange', 'red'].forEach((k, n) => {
    const x = n * 128;
    const hue = mix(PALETTE[k], BG, DARK ? 0.25 : 0.05);
    frontInk.fillStyle = css(mix(BG, FG, DARK ? 0.22 : 0.5));
    frontInk.fillRect(x, 0, 128, 128);
    frontInk.fillStyle = css(mix(BG, PALETTE.blue, 0.3));
    frontInk.fillRect(x + 8, 46, 74, 58);
    frontInk.fillRect(x + 92, 46, 28, 80);
    if (n % 3) {
      glowInk.fillStyle = n % 2 ? '#e8b864' : '#9fc4d8';
      glowInk.fillRect(x + 8, 46, 74, 58);
      glowInk.fillRect(x + 95, 50, 22, 40);
    }
    for (let s = 0; s < 8; s++) {
      frontInk.fillStyle = s % 2 ? '#f6efe2' : css(hue);
      frontInk.fillRect(x + s * 16, 26, 16, 18);
    }
    frontInk.fillStyle = css(hue);
    frontInk.fillRect(x, 6, 128, 20);
    frontInk.fillStyle = '#f6efe2';
    for (let s = 0, w_ = 14 + ((n * 5) % 11); s < 5; s++) frontInk.fillRect(x + 16 + s * (w_ + 5), 11, w_ - (s % 2) * 5, 9);
  });
  const shopPos = [];
  const shopNormals = [];
  const shopUvs = [];
  for (const house of city.buildings)
    for (const [ax, az, bx, bz, nx, nz] of sidesOf(house)) {
      const from = (house.x * 3 + house.y * 5 + nx * 2) & 7;
      const k = Math.round(Math.hypot(bx - ax, bz - az) / 4) / 8;
      const u = from / 8;
      for (const [x, y, z, a_, b_] of [
        [ax, 0, az, u, 0],
        [bx, 0, bz, u + k, 0],
        [bx, 3.9, bz, u + k, 1],
        [ax, 0, az, u, 0],
        [bx, 3.9, bz, u + k, 1],
        [ax, 3.9, az, u, 1],
      ]) {
        shopPos.push(x + nx * 0.06, y, z + nz * 0.06);
        shopNormals.push(nx, 0, nz);
        shopUvs.push(a_, b_);
      }
    }
  const shops = new THREE.BufferGeometry();
  for (const [k, list, n] of [
    ['position', shopPos, 3],
    ['normal', shopNormals, 3],
    ['uv', shopUvs, 2],
  ])
    shops.setAttribute(k, new THREE.Float32BufferAttribute(list, n));
  const shopMesh = new THREE.Mesh(
    shops,
    new THREE.MeshStandardMaterial({
      map: wrap(front),
      emissiveMap: wrap(glow),
      emissive: '#ffffff',
      emissiveIntensity: DARK ? 0.75 : 0,
      roughness: 0.6,
    }),
  );
  shopMesh.receiveShadow = true;
  town.add(shopMesh);
  const wallsMesh = new THREE.Mesh(
    walls,
    new THREE.MeshStandardMaterial({
      map: wrap(facade),
      emissiveMap: wrap(lit),
      emissive: '#ffffff',
      emissiveIntensity: DARK ? 0.7 : 0,
      vertexColors: true,
      roughness: 0.9,
    }),
  );
  wallsMesh.castShadow = wallsMesh.receiveShadow = true;
  town.add(wallsMesh);
  const many = (geometry, material, list, cast = true) => {
    const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, list.length));
    mesh.count = list.length;
    list.forEach(([x, y, z, sx, sy, sz, color, k = 1], n) => {
      mesh.setMatrixAt(n, place(x, y, z, 0, sx, sy, sz));
      mesh.setColorAt(n, TINT.copy(color).multiplyScalar(k));
    });
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    town.add(mesh);
    return mesh;
  };
  const box = new THREE.BoxGeometry(1, 1, 1);
  many(box, std('#ffffff'), roofs);
  const trees = [];
  const trunks = [];
  const luck = dice(5);
  const leaf = [mix(PALETTE.green, BG, 0.25), mix(PALETTE.green, PALETTE.yellow, 0.25), mix(PALETTE.green, BG, 0.4)];
  const lamps = [];
  const glows = [];
  for (const q of city.blocks)
    if (q.kind === PARK)
      for (let k = 0; k < (q.w * q.h) / 2.4; k++) {
        const x = (q.x + 0.4 + luck(q.w * 10 - 8) / 10) * TILE;
        const z = (q.y + 0.4 + luck(q.h * 10 - 8) / 10) * TILE;
        const s = 2 + luck(16) / 10;
        trees.push([x, 3.2, z, s, s, s, leaf[luck(3)]], [x + 0.7, 4.3, z - 0.5, s * 0.62, s * 0.62, s * 0.62, leaf[luck(3)], 1.15]);
        trunks.push([x, 1, z, 0.35, 2.4, 0.35, mix(PALETTE.orange, BG, 0.6)]);
      }
  for (const x of city.xs)
    for (const z of city.ys)
      if (tileAt(city, (x - 0.5) * TILE, (z - 0.5) * TILE) === PAVEMENT) {
        const a_ = (x - 0.25) * TILE;
        const b_ = (z - 0.25) * TILE;
        lamps.push([a_, 2.4, b_, 0.18, 4.8, 0.18, mix(BG, FG, 0.5)], [a_ + 0.7, 4.8, b_ + 0.7, 1.3, 0.14, 0.3, mix(BG, FG, 0.5)]);
        glows.push([a_ + 1.2, 4.65, b_ + 1.1, 0.5, 0.16, 0.5, new THREE.Color('#ffe2a0')]);
      }
  many(new THREE.IcosahedronGeometry(1, 1), seeThrough(std('#ffffff', { flatShading: true })), trees);
  many(box, seeThrough(std('#ffffff')), trunks);
  many(box, seeThrough(std('#ffffff')), lamps);
  many(box, seeThrough(new THREE.MeshBasicMaterial({ color: DARK ? '#ffffff' : '#c8b890' })), glows, false);
}
