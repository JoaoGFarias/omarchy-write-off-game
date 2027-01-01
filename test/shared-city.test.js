// The city, as every game has it that shares src/shared/city.js. This file is the same in all of them too.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as C from '../src/shared/city.js';

const cities = Array.from({ length: 40 }, (_, n) => C.buildCity(n * 31 + 1));
test('the same seed builds the same city, and another seed another', () => {
  assert.deepEqual(C.buildCity(5), C.buildCity(5));
  assert.notDeepEqual(C.buildCity(5).tiles, C.buildCity(6).tiles);
});

test('streets reach both edges, with room for a block between any two', () => {
  for (const { xs, ys } of cities)
    for (const [list, size] of [
      [xs, C.W],
      [ys, C.H],
    ]) {
      assert.equal(list[0], 2);
      assert.equal(list.at(-1), size - 4);
      list.slice(1).forEach((at, k) => assert.ok(at - list[k] >= 7 && at - list[k] <= 14, `${list}`));
    }
});

test('every crossing can be reached from every other', () => {
  for (const city of cities) {
    const all = city.xs.length * city.ys.length;
    const seen = new Set([0]);
    for (const n of seen)
      for (let w = 0; w < 4; w++) {
        const m = C.onward(city, n, w);
        if (m >= 0) seen.add(m);
      }
    assert.equal(seen.size, all);
  }
});

test('a street that leads on is road all the way, in both lanes', () => {
  for (const city of cities)
    for (let n = 0; n < city.xs.length * city.ys.length; n++)
      for (let way = 0; way < 4; way++) {
        const m = C.onward(city, n, way);
        if (m < 0) continue;
        const a = C.crossing(city, n);
        const b = C.crossing(city, m);
        const long = Math.abs(a.x - b.x) + Math.abs(a.z - b.z);
        for (let d = 0; d <= long; d += 2) {
          const p = C.lane(city, n, way, d);
          assert.equal(C.tileAt(city, p.x, p.z), C.ROAD, `${n} ${way} ${d}`);
        }
        assert.equal(C.onward(city, m, (way + 2) % 4), n, 'and back again');
      }
});

test('the two ways of a street keep to the right, side by side', () => {
  const city = cities[0];
  const east = C.lane(city, 0, 0, 10);
  const west = C.lane(city, 1, 2, 10);
  assert.equal(east.z - west.z, C.TILE);
  assert.equal(east.angle, 0);
  assert.ok(Math.abs(Math.abs(west.angle) - Math.PI) < 1e-9);
});

test('houses stand on their own ground, never in the street', () => {
  for (const city of cities) {
    const taken = new Set();
    for (const b of city.buildings) {
      assert.ok(b.w > 0 && b.h > 0 && b.w < 6 && b.h < 6);
      for (let y = b.y; y < b.y + b.h; y++)
        for (let x = b.x; x < b.x + b.w; x++) {
          const k = y * C.W + x;
          assert.ok(!taken.has(k));
          taken.add(k);
          assert.equal(city.tiles[k], C.BUILDING);
        }
    }
    assert.equal(taken.size, city.tiles.filter(t => t === C.BUILDING).length);
  }
});

test('the way found is the shortest, over a bridge when there is a river between', () => {
  const city = cities[3];
  const last = city.xs.length * city.ys.length - 1;
  const path = C.route(city, 0, last);
  const long = path.slice(1).reduce((sum, n, k) => {
    const a = C.crossing(city, path[k]);
    const b = C.crossing(city, n);
    return sum + Math.abs(a.x - b.x) + Math.abs(a.z - b.z);
  }, 0);
  const end = C.crossing(city, last);
  const start = C.crossing(city, 0);
  assert.equal(long, end.x - start.x + end.z - start.z);
  assert.deepEqual(C.route(city, 4, 4), [4]);
  for (let k = 1; k < path.length; k++) assert.ok([0, 1, 2, 3].some(w => C.onward(city, path[k - 1], w) === path[k]));
  const dry = city.bridges.indexOf(false);
  assert.ok(dry > 0);
  const a = city.wet + dry * city.xs.length;
  assert.equal(C.onward(city, a, 0), -1);
  assert.ok(C.route(city, a, a + 1).length > 2);
});

test('the nearest crossing, and what lies outside the map', () => {
  const city = cities[0];
  for (const n of [0, 7, 20]) {
    const p = C.crossing(city, n);
    assert.equal(C.nearestCrossing(city, p.x + 3, p.z - 3), n);
  }
  assert.deepEqual([C.tileAt(city, -1, 9), C.tileAt(city, 9, -1), C.tileAt(city, C.W * 4, 9), C.tileAt(city, 9, C.H * 4)], [0, 0, 0, 0]);
});

test('luck begins somewhere even from nothing', () => {
  const roll = C.dice(0);
  assert.equal(new Set(Array.from({ length: 20 }, () => roll(1000))).size > 15, true);
});

test('a city is the same as when it was recorded: every tile, street, block and house', () => {
  const hash = createHash('sha1');
  for (let seed = 1; seed <= 200; seed++) {
    const { tiles, xs, ys, bridges, wet, blocks, buildings } = C.buildCity(seed);
    hash.update(tiles).update(JSON.stringify([xs, ys, bridges, wet, blocks, buildings]));
  }
  assert.equal(hash.digest('hex'), 'c66ed50042acf0db048f4550fbad7bc0b6756a2b');
});

test('a street without a bridge stops at the water, and no street leads off the map', () => {
  for (const city of cities)
    city.bridges.forEach((bridge, j) =>
      assert.equal(C.tileAt(city, (city.xs[city.wet] + 3.5) * C.TILE, (city.ys[j] + 0.5) * C.TILE), bridge ? C.ROAD : C.WATER),
    );
  const city = cities[0];
  const across = city.xs.length;
  const last = across * city.ys.length - 1;
  assert.deepEqual([C.onward(city, 0, 2), C.onward(city, 0, 3), C.onward(city, last, 0), C.onward(city, last, 1)], [-1, -1, -1, -1]);
});

test('the edge of the map, to the metre', () => {
  const road = { tiles: new Uint8Array(C.W * C.H).fill(C.ROAD) };
  const wide = C.W * C.TILE;
  const high = C.H * C.TILE;
  assert.deepEqual(
    [
      [0, 0],
      [wide - 1, high - 1],
      [-0.1, 9],
      [9, -0.1],
      [wide, 9],
      [9, high],
    ].map(([x, z]) => C.tileAt(road, x, z)),
    [C.ROAD, C.ROAD, C.WATER, C.WATER, C.WATER, C.WATER],
  );
});

test('of two ways that are as short, the same one is taken as before', () => {
  assert.equal(String(C.route(C.buildCity(44), 33, 61)), '33,34,35,36,37,26,27,28,39,50,61');
  assert.deepEqual(C.route(cities[0], 1, 0), [1, 0]);
});

test('halfway between two streets, the first is the nearest', () => {
  const city = cities[0];
  const a = C.crossing(city, 0);
  const b = C.crossing(city, 1);
  const c = C.crossing(city, city.xs.length);
  assert.equal(C.nearestCrossing(city, (a.x + b.x) / 2, a.z), 0);
  assert.equal(C.nearestCrossing(city, a.x, (a.z + c.z) / 2), 0);
  assert.equal(C.nearestCrossing(city, (a.x + b.x) / 2 - 0.1, a.z), 0);
  assert.equal(C.nearestCrossing(city, (a.x + b.x) / 2 + 0.1, a.z), 1);
});

test('each lane runs two metres to the right of the middle of its street', () => {
  const city = cities[0];
  const p = C.crossing(city, 0);
  assert.deepEqual(
    [0, 1, 2, 3].map(way => {
      const { x, z } = C.lane(city, 0, way, 10);
      return [x - p.x, z - p.z];
    }),
    [
      [10, 2],
      [-2, 10],
      [-10, -2],
      [2, -10],
    ],
  );
});

const field = (...solid) => {
  const tiles = new Uint8Array(C.W * C.H).fill(C.ROAD);
  for (const [c, r, kind = C.BUILDING] of solid) tiles[r * C.W + c] = kind;
  return { tiles };
};

test('water stops it as well, and a middle inside a wall gets out by the nearest side', () => {
  assert.ok(C.inWall(field([3, 3, C.WATER]), { x: 11.5, z: 14, r: 1 }));
  assert.equal(C.inWall(field(), { x: 50, z: 50, r: 1 }), null);
  assert.deepEqual(
    [
      [13, 14],
      [15, 14],
      [14, 13],
      [14, 15],
    ].map(([x, z]) => C.inWall(field([3, 3]), { x, z, r: 1 })),
    [
      { nx: -1, nz: 0, deep: 2 },
      { nx: 1, nz: 0, deep: 2 },
      { nx: 0, nz: -1, deep: 2 },
      { nx: 0, nz: 1, deep: 2 },
    ],
  );
});

test('touching a wall is not being in it; a hair from a corner leaves by the nearer side', () => {
  assert.equal(C.inWall(field([3, 3]), { x: 11, z: 14, r: 1 }), null);
  assert.deepEqual(
    C.inWall(field([0, 0]), { x: -6e-7, z: -8e-7, r: 1 }, t => t === C.BUILDING),
    { nx: 0, nz: -1, deep: -8e-7 + 1 },
  );
});

test('of two walls as deep, the first one found pushes', () => {
  assert.deepEqual(C.inWall(field([3, 2], [2, 3]), { x: 12.5, z: 12.5, r: 1 }), { nx: 0, nz: 1, deep: 0.5 });
});
