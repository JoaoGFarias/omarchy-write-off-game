// The league: eight races, the people you race against, the garage and what is kept between races. No drawing in here.
// build.mjs puts this file into index.html without `import` lines and the word `export`.
import { GRADES, PARTS, TOP } from './race.js';
import { fileOf, newFile, turnIn } from './story.js';

// The drivers, all of them grown up. spite: how gladly they leave the track to come for you.
export const DRIVERS = {
  nan: { name: 'Nan Slaughter', kind: 'runabout', spite: 1 },
  grim: { name: 'Gerald Grimm', kind: 'hearse', spite: 1.2 },
  duke: { name: 'Duke Diesel', kind: 'lorry', spite: 1.7 },
  kerb: { name: 'Captain Kerb', kind: 'taxi', spite: 1 },
  polly: { name: 'Polly Carbonate', kind: 'racer', spite: 0.6 },
  whippy: { name: 'Mister Drippy', kind: 'icecream', spite: 1.4 },
};

export const EVENTS = [
  {
    id: 'market',
    seed: 3,
    corners: [
      [1, 1],
      [4, 1],
      [4, 4],
      [1, 4],
    ],
    laps: 4,
    skill: 1,
    people: 90,
    clock: 70,
    prize: 2000,
    rivals: ['nan', 'kerb', 'whippy', 'grim', 'polly'],
  },
  {
    id: 'docks',
    seed: 11,
    corners: [
      [0, 0],
      [2, 0],
      [2, 3],
      [4, 3],
      [4, 5],
      [0, 5],
    ],
    laps: 4,
    skill: 1.06,
    people: 100,
    clock: 65,
    prize: 2500,
    rivals: ['duke', 'nan', 'grim', 'kerb', 'polly'],
  },
  {
    id: 'bridges',
    seed: 24,
    corners: [
      [2, 0],
      [6, 0],
      [6, 6],
      [2, 6],
    ],
    laps: 4,
    skill: 1.12,
    people: 100,
    clock: 65,
    prize: 3000,
    rivals: ['polly', 'whippy', 'duke', 'kerb', 'grim'],
  },
  {
    id: 'crescent',
    seed: 37,
    corners: [
      [1, 0],
      [3, 0],
      [3, 2],
      [5, 2],
      [5, 4],
      [1, 4],
    ],
    laps: 5,
    skill: 1.18,
    people: 110,
    clock: 60,
    prize: 3500,
    rivals: ['grim', 'nan', 'duke', 'whippy', 'polly'],
  },
  {
    id: 'hospital',
    seed: 52,
    corners: [
      [4, 1],
      [7, 1],
      [7, 5],
      [4, 5],
    ],
    laps: 5,
    skill: 1.25,
    people: 120,
    clock: 60,
    prize: 4000,
    rivals: ['kerb', 'duke', 'grim', 'polly', 'whippy'],
  },
  {
    id: 'eight',
    seed: 68,
    corners: [
      [0, 1],
      [3, 1],
      [3, 5],
      [6, 5],
      [6, 3],
      [0, 3],
    ],
    laps: 4,
    skill: 1.32,
    people: 120,
    clock: 55,
    prize: 5000,
    rivals: ['whippy', 'nan', 'polly', 'duke', 'kerb'],
  },
  {
    id: 'parade',
    seed: 81,
    corners: [
      [1, 0],
      [5, 0],
      [5, 6],
      [1, 6],
    ],
    laps: 4,
    skill: 1.4,
    people: 140,
    clock: 55,
    prize: 6000,
    rivals: ['duke', 'grim', 'whippy', 'nan', 'polly'],
  },
  {
    id: 'final',
    seed: 97,
    corners: [
      [0, 0],
      [7, 0],
      [7, 6],
      [4, 6],
      [4, 3],
      [0, 3],
    ],
    laps: 4,
    skill: 1.5,
    people: 140,
    clock: 50,
    prize: 10000,
    rivals: ['duke', 'grim', 'polly', 'whippy', 'kerb'],
  },
];
export const PRICES = [1500, 4000, 8000, 15000];
export const START = 600;
export const newCareer = () => ({
  credits: START,
  parts: { engine: 0, armour: 0, ram: 0 },
  open: 1,
  at: 0,
  grade: 1,
  blood: 0,
  file: newFile(),
});

export const priceOf = (career, part) => (career.parts[part] < TOP ? PRICES[career.parts[part]] : null);
export function buy(career, part) {
  const price = priceOf(career, part);
  if (price === null || career.credits < price) return false;
  career.credits -= price;
  career.parts[part]++;
  return true;
}

// Another race, among those that are open.
export function choose(career, by) {
  career.at = (career.at + by + career.open) % career.open;
}

export const entry = career => {
  const event = EVENTS[career.at];
  return { ...event, rivals: event.rivals.map(id => DRIVERS[id]) };
};

// What a race brings: what you hold at its end, and a prize if you won. A lost race still keeps half of what you made in it.
export function settle(career, race) {
  const { won, how, place } = race.over;
  const event = EVENTS[career.at];
  const made = race.credits - career.credits;
  const prize = won ? Math.round(event.prize * (how === 'laps' ? [1, 0.7, 0.5, 0.35, 0.25, 0.2][place - 1] : 1.5)) : 0;
  const before = career.credits;
  career.credits = Math.max(START, Math.floor(won ? race.credits + prize : before + Math.min(made, made / 2)));
  if (won) turnIn(career.file, career.at);
  const first = won && career.open === career.at + 1 && career.open < EVENTS.length;
  const last = won && career.at === EVENTS.length - 1;
  if (first) {
    career.open++;
    career.at++;
  }
  return { prize, first, last, brought: career.credits - before };
}

// A saved career, if it holds up; otherwise a new one. One from before the story has no file yet, and gets one.
export function career(kept) {
  const whole = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
  return kept &&
    whole(kept.credits, 0, 1e9) &&
    whole(kept.open, 1, EVENTS.length) &&
    whole(kept.at, 0, kept.open - 1) &&
    whole(kept.grade, 0, GRADES.length - 1) &&
    whole(kept.blood, 0, 2) &&
    PARTS.every(p => whole(kept.parts?.[p], 0, TOP))
    ? Object.assign(kept, { file: fileOf(kept.file) })
    : newCareer();
}
