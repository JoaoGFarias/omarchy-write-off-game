// The cars of this game. How they move and crash is in shared/motor.js; what is different here is handed to it below.
import { motor } from './shared/motor.js';
import { inWall } from './shared/city.js';

// push: how hard it pulls away. top: its top speed. grip: how fast it stops sliding sideways. heavy: its weight.
export const CARS = {
  coupe: { long: 4.4, wide: 2, push: 16, top: 33, grip: 6.5, turn: 2.6, heavy: 1.3, hp: 100 },
  runabout: { long: 3.6, wide: 1.8, push: 15, top: 30, grip: 7.5, turn: 2.9, heavy: 0.9, hp: 70 },
  taxi: { long: 4.5, wide: 1.9, push: 14, top: 31, grip: 6, turn: 2.5, heavy: 1.3, hp: 90 },
  racer: { long: 4.4, wide: 2, push: 19, top: 38, grip: 6.5, turn: 2.7, heavy: 1.1, hp: 75 },
  icecream: { long: 5, wide: 2.1, push: 12, top: 28, grip: 5, turn: 2.2, heavy: 2, hp: 120 },
  hearse: { long: 5.6, wide: 2, push: 13, top: 32, grip: 5, turn: 2.2, heavy: 1.8, hp: 115 },
  lorry: { long: 7, wide: 2.4, push: 10, top: 26, grip: 4.5, turn: 1.8, heavy: 4, hp: 190 },
};

// What a car is like now: `tune` stands in for its kind when parts or perks have changed it.
export const spec = car => car.tune ?? CARS[car.kind];
export const newCar = (kind, x, z, angle) => ({ kind, x, z, angle, vx: 0, vz: 0, spin: 0, hp: CARS[kind].hp, wreck: false });

const cars = motor({ spec });
export const { drive, circles, collide, speedOf, ahead, harm } = cars;
// Keeps a car out of walls and water, or out of whatever `stops` names. Returns how hard it hit, in metres a second.
export const hitWalls = (city, car, stops) => cars.hitWalls(car, c => inWall(city, c, stops));
