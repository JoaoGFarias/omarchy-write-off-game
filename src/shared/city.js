// A city made from a seed: streets on a grid, a river with bridges, blocks of buildings, parks and yards.
// No drawing in here, so all of it can be tested. build.mjs puts this file into index.html without the word `export`.
// The map is W by H tiles. A street is two tiles wide, one for each way, and people drive on the right.
export const W = 104;
export const H = 88;
export const TILE = 4;
export const WATER = 0;
export const ROAD = 1;
export const PAVEMENT = 2;
export const BUILDING = 3;
export const PARK = 4;
export const YARD = 5;
export const WAYS = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
]; // east, south, west, north
export const dice = seed => {
  let s = seed >>> 0 || 1;
  return n => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) % n;
  };
};

// Where the streets run: the first tile of each, from one edge to the other, with room for a block between.
function lines(roll, size, fixed) {
  const list = [2];
  while (list.at(-1) < size - 4) {
    const at = list.at(-1);
    const pin = fixed?.find(f => f > at);
    const left = (pin ?? size - 4) - at;
    list.push(at + (left <= 14 ? left : left < 22 ? left >> 1 : 9 + roll(6)));
  }
  return list;
}

export function buildCity(seed) {
  const roll = dice(seed);
  const tiles = new Uint8Array(W * H).fill(PAVEMENT);
  const RIVER = 46;
  const BANK = RIVER + 8;
  const xs = lines(roll, W, [RIVER, BANK]);
  const ys = lines(roll, H);
  const wet = xs.indexOf(RIVER);
  // Bridges: the first and last street always cross, and about half of the others.
  const bridges = ys.map((_, j) => j === 0 || j === ys.length - 1 || roll(2) === 0);
  const fill = (x, y, w, h, kind) => {
    for (let r = y; r < y + h; r++) for (let c = x; c < x + w; c++) tiles[r * W + c] = kind;
  };
  fill(0, 0, W, 1, WATER);
  fill(0, H - 1, W, 1, WATER);
  fill(0, 0, 1, H, WATER);
  fill(W - 1, 0, 1, H, WATER);
  fill(RIVER + 2, 0, BANK - RIVER - 2, H, WATER);
  for (const x of xs) fill(x, 2, 2, ys.at(-1), ROAD);
  ys.forEach((y, j) => {
    fill(2, y, RIVER, 2, ROAD);
    fill(BANK, y, xs.at(-1) + 2 - BANK, 2, ROAD);
    if (bridges[j]) fill(RIVER, y, BANK - RIVER, 2, ROAD);
  });
  const blocks = [];
  const buildings = [];
  for (let i = 0; i < xs.length - 1; i++)
    for (let j = 0; j < ys.length - 1; j++) {
      if (i === wet) continue;
      const x = xs[i] + 3;
      const y = ys[j] + 3;
      const w = xs[i + 1] - x - 1;
      const h = ys[j + 1] - y - 1;
      const luck = roll(10);
      const kind = luck === 0 ? PARK : luck === 1 ? YARD : BUILDING;
      blocks.push({ x, y, w, h, kind });
      if (kind !== BUILDING) {
        fill(x, y, w, h, kind);
        continue;
      }
      // Houses side by side, with an alley one tile wide between some of them.
      const cut = (x, y, w, h) => {
        if (Math.max(w, h) > 5) {
          const wide = w >= h;
          const whole = wide ? w : h;
          const at = 2 + roll(whole - 4);
          const gap = roll(3) === 0 && whole - at > 3 ? 1 : 0;
          if (wide) {
            cut(x, y, at, h);
            cut(x + at + gap, y, w - at - gap, h);
          } else {
            cut(x, y, w, at);
            cut(x, y + at + gap, w, h - at - gap);
          }
          return;
        }
        buildings.push({ x, y, w, h, tall: 2 + roll(5) + (roll(6) === 0 ? 5 : 0), look: roll(4) });
        fill(x, y, w, h, BUILDING);
      };
      cut(x, y, w, h);
    }
  return { seed, tiles, xs, ys, bridges, wet, blocks, buildings };
}

export const tileAt = (city, x, z) => {
  const c = Math.floor(x / TILE);
  const r = Math.floor(z / TILE);
  return c < 0 || r < 0 || c >= W || r >= H ? WATER : city.tiles[r * W + c];
};

// Crossings are numbered i + j * xs.length. The middle of one, in the world:
export const crossing = (city, n) => ({
  x: (city.xs[n % city.xs.length] + 1) * TILE,
  z: (city.ys[Math.floor(n / city.xs.length)] + 1) * TILE,
});

// Whether a street leads from crossing n that way, and to which crossing: a number, or -1.
export function onward(city, n, way) {
  const across = city.xs.length;
  const i = n % across;
  const j = Math.floor(n / across);
  const [dx, dy] = WAYS[way];
  const a = i + dx;
  const b = j + dy;
  if (a < 0 || b < 0 || a >= across || b >= city.ys.length || (dx && Math.min(i, a) === city.wet && !city.bridges[j])) return -1;
  return a + b * across;
}

export function nearestCrossing(city, x, z) {
  const near = (list, v) =>
    list.reduce((best, at, k) => (Math.abs((at + 1) * TILE - v) < Math.abs((list[best] + 1) * TILE - v) ? k : best), 0);
  return near(city.xs, x) + near(city.ys, z) * city.xs.length;
}

// The shortest way through the streets from one crossing to another, both included.
export function route(city, from, to) {
  const far = new Map([[from, 0]]);
  const back = new Map();
  const open = [from];
  while (open.length) {
    open.sort((a, b) => far.get(b) - far.get(a));
    const n = open.pop();
    const p = crossing(city, n);
    for (let way = 0; way < 4; way++) {
      const m = onward(city, n, way);
      // Stryker disable ConditionalExpression: crossing -1 is nowhere, so its distance is no number and never shorter
      if (m < 0) continue;
      // Stryker restore ConditionalExpression
      const q = crossing(city, m);
      const d = far.get(n) + Math.abs(q.x - p.x) + Math.abs(q.z - p.z);
      if (d < (far.get(m) ?? Infinity)) {
        far.set(m, d);
        back.set(m, n);
        if (!open.includes(m)) open.push(m);
      }
    }
  }
  const path = [to];
  while (path[0] !== from) path.unshift(back.get(path[0]));
  return path;
}

// The point in the middle of the lane that leads from crossing n, `along` metres on the way there. Right-hand traffic.
export function lane(city, n, way, along) {
  const p = crossing(city, n);
  const [dx, dz] = WAYS[way];
  return { x: p.x + dx * along - (dz * TILE) / 2, z: p.z + dz * along + (dx * TILE) / 2, angle: Math.atan2(dz, dx) };
}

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
