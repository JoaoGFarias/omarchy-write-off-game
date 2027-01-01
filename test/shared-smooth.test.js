// Drawing between two steps. This file is the same in every game that shares src/shared/smooth.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { smooth } from '../src/shared/smooth.js';

const close = (a, b) => {
  for (const key of ['x', 'y', 'z', 'angle']) assert.ok(Math.abs(a[key] - b[key]) < 1e-9, `${key}: ${a[key]} is not ${b[key]}`);
};

test('something is drawn between its last two places', () => {
  const s = smooth();
  const car = { x: 10, y: 1, z: -4, angle: 0.5 };
  s.keep([car]);
  Object.assign(car, { x: 11, y: 2, z: -5, angle: 0.9 });
  close(s.at(car, 0), { x: 10, y: 1, z: -4, angle: 0.5 });
  close(s.at(car, 0.25), { x: 10.25, y: 1.25, z: -4.25, angle: 0.6 });
  close(s.at(car, 1), car);
  s.keep([car]);
  close(s.at(car, 0), car);
});

test('it turns the short way round', () => {
  const s = smooth();
  const car = { x: 0, z: 0, angle: 3.1 };
  s.keep([car]);
  car.angle = -3.1;
  close(s.at(car, 0.5), { x: 0, y: 0, z: 0, angle: Math.PI });
});

test('what is new, or was put somewhere else, is there at once', () => {
  const s = smooth();
  const ball = { x: 1, z: 2 };
  close(s.at(ball, 0.3), { x: 1, y: 0, z: 2, angle: 0 });
  s.keep([ball]);
  ball.x = 3;
  close(s.at(ball, 0.5), { x: 2, y: 0, z: 2, angle: 0 });
  ball.z = 2.1;
  close(s.at(ball, 0.5), { x: 3, y: 0, z: 2.1, angle: 0 });
  const wide = smooth({ jump: 9 });
  wide.keep([{ x: 7, z: 7 }, ball]);
  ball.z = 8;
  close(wide.at(ball, 0.5), { x: 3, y: 0, z: 5.05, angle: 0 });
});
