// The cars of this game. How cars move is tested in shared-motor.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/motor.js';
import { BUILDING, H, ROAD, W, WATER } from '../src/shared/city.js';

test('what a car is like now stands in for its kind', () => {
  const car = M.newCar('taxi', 0, 0, 0);
  assert.equal(M.spec(car), M.CARS.taxi);
  car.tune = { ...M.CARS.taxi, top: 1 };
  assert.equal(M.spec(car).top, 1);
});

test('a new car stands still, whole, and of its kind', () => {
  assert.deepEqual(M.newCar('taxi', 1, 2, 3), { kind: 'taxi', x: 1, z: 2, angle: 3, vx: 0, vz: 0, spin: 0, hp: 90, wreck: false });
});

test('houses and water stop a car, or only what is named', () => {
  for (const kind of [BUILDING, WATER]) {
    const tiles = new Uint8Array(W * H).fill(ROAD);
    tiles[5 * W + 10] = kind;
    const at = () => Object.assign(M.newCar('coupe', 37.9, 22, 0), { vx: 15 });
    assert.equal(M.hitWalls({ tiles }, at()), 15);
    assert.equal(
      M.hitWalls({ tiles }, at(), t => t === WATER),
      kind === WATER ? 15 : 0,
    );
  }
});
