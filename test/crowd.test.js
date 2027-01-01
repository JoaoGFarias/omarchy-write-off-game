// The people of this game. How people move is tested in shared-crowd.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../src/crowd.js';
import { CARS, newCar } from '../src/motor.js';

test('a car touches people with the body its kind has here', () => {
  for (const kind in CARS) {
    const reach = CARS[kind].long / 2 + P.GIRTH;
    assert.equal(P.struck(newCar(kind, 0, 0, 0), P.newPerson(reach - 0.01, 0, 0)), 0, kind);
    assert.equal(P.struck(newCar(kind, 0, 0, 0), P.newPerson(reach + 0.01, 0, 0)), -1, kind);
  }
  assert.ok(P.RUN > P.STROLL && P.LOOKS.length === 4);
});
