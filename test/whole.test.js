// Recorded: three whole races driven by the bot in testlib/bot.js, compared every five seconds, so that any change to
// how the race runs is noticed at once. If a change is meant, `npm run record` writes them anew: first look at what it prints.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { race } from '../testlib/bot.js';
import { entry, newCareer } from '../src/league.js';
import { newRace, standing } from '../src/race.js';

const file = new URL('./whole.json', import.meta.url);
const old = process.env.RECORD ? {} : JSON.parse(fs.readFileSync(file, 'utf8'));
const kept = {};
// Everything that moves, in one number.
function mark(r) {
  let h = 2166136261;
  const add = v => {
    h = Math.imul(h ^ Math.round(v * 1e4), 16777619);
  };
  for (const o of [...r.cars, ...r.people]) {
    add(o.x);
    add(o.z);
    add(o.hp);
    add(o.angle);
  }
  for (const v of [r.clock, r.credits, r.blood.length, r.things.filter(t => t.down).length, ...r.barrels.map(b => b.back)]) add(v);
  return (h >>> 0).toString(36);
}

for (const [aim, at, grade, seed] of [
  ['laps', 0, 1, 11],
  ['rivals', 3, 0, 12],
  ['streets', 6, 2, 13],
])
  test(`the bot goes for the ${aim} as it did`, () => {
    const own = { ...newCareer(), at, open: 8, credits: 3000, parts: { engine: at >> 1, armour: at >> 1, ram: at >> 1 } };
    const list = (kept[aim] = []);
    const r = newRace(entry(own), own, grade, seed);
    const note = line => {
      if (old[aim]) assert.equal(line, old[aim][list.length]);
      list.push(line);
    };
    race(r, aim, 420, (r, n) => {
      if (n % 300 === 0) note(`${n / 60} ${standing(r)} ${r.killed} ${r.wrecks} ${mark(r)}`);
    });
    note(JSON.stringify([r.over, r.killed, r.wrecks, Math.round(r.credits)]));
    if (process.env.RECORD) console.log(aim, list.at(-1), Math.round(r.time));
  });
test('and it is kept', () => {
  if (process.env.RECORD) fs.writeFileSync(file, JSON.stringify(kept, null, 1) + '\n');
  assert.deepEqual(Object.keys(kept).length, 3);
});
