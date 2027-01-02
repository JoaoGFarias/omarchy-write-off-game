# How it is built

`npm run build` puts the parts named in `src/page.html` together into one `index.html`, without `import` lines and the word `export`. The page loads three.js from the folder above. All names share one scope, and the build fails if two parts use the same one.

## The parts

| File | What it does |
| --- | --- |
| `src/shared/city.js` | A city made from a seed: streets, a river with bridges, blocks, parks. Routes between crossings. The seeded dice |
| `src/shared/motor.js`, `src/shared/crowd.js` | How cars drive, slide and crash, and how people walk, flee and get hit. The same in every game that has cars. `motor({...})` and `crowd({...})` take whatever a game wants different, a number or a whole step: never change the files themselves for one game |
| `src/shared/smooth.js` | Draws what moves between the last two steps of the rules, so that it goes evenly on every screen |
| `src/motor.js`, `src/crowd.js` | The cars and people of this game, and what it hands to the two above |
| `src/race.js` | A race: the grid, the rivals, money, damage, perks, the ways to win. `tick` leaves what happened in `events` |
| `src/league.js` | The eight races, the drivers, the garage, what a result pays, the saved career |
| `src/story.js` | Which claim form comes when, and the two endings |
| `src/town.js`, `cars.js`, `people.js` | The picture of the city, the cars with their dents, the crowd |
| `src/game.js` | The race on screen: camera, sound, dials, map, garage |
| `src/last.js` | The last moment of a race before its page, and the way home after the choice |
| `src/forms.js` | The claim forms on screen |
| `src/words.js` | All texts of this game |
| `src/page.html` | The page and its styles |

The rules (`city`, `motor`, `crowd`, `race`, `league`, `story`) draw nothing and use seeded dice.

## The shared frame

`src/shared/` holds what the Game Vibes games by this author have in common.

| File | What it does |
| --- | --- |
| `kit.js` | What can be tested without a page: picking the language, joining sentences, colour contrast, the log book, lowering sharpness on a slow computer, lines for a screen reader, the gamepad |
| `binds.js` | Changing keys and gamepad buttons |
| `base.js` | The 3D renderer and camera, theme colours, saves, language, keys, gamepad, pointer and sound |
| `aid.js` | Options, the controls screen, screen readers, and what happens when something breaks |
| `effects.js` | Glow, music and slow motion |
| `loop.js` | Screens, rounds and the loop: keys, then the game's steps, then the picture |
| `log.js`, `words.js` | The log, and the texts every game shares |

## Camera

`followCar` in `src/game.js` stays behind the car. `roomBehind` feels for houses, to both sides as well, so that the camera draws in before a corner comes between. Everything else that may stand in the way uses a material from `seeThrough` in `src/town.js`: points between camera and car, or right before the lens, are left out in a grid of dots. A new thing in the street needs such a material too. Your own car has materials of its own, which stay whole.

## State and saves

A race is one object made by `newRace`. It is not saved: leaving a race means starting it again.

Saves are in the browser's storage under `omarchy-game:write-off:`. `career` holds credits, parts, open races, the chosen race, grade, blood colour and the claims file. `edge` holds the water option. `best` holds the most credits. The shared frame keeps language, comfort, sound, keys and a log. A career that does not hold up is replaced by a new one. Adding `?seed=` to the address turns saving of the career off and skips the story.

## Adding content

- **A race**: a line in `EVENTS` in `src/league.js` (seed, corners, laps, people, clock, prize, rivals), and its name `v_<id>` in six languages. The story has a form before and after each of eight races, so `LAST` and the forms in `src/story.js` must follow.
- **A perk**: an entry in `PERKS` in `src/race.js`, its effect there, and `p_<name>` in six languages.
- **A car or driver**: `CARS` in `src/motor.js`, `DRIVERS` in `src/league.js`, and a shape in `src/cars.js`.
- **A form**: `h_`, `k_` and `s_` texts in `src/words.js`. Lines are `label|text`.

## Tests

- `npm test`: checks that `index.html` is up to date, then unit tests. One test lets a computer driver play three whole races and compares them with `test/whole.json`. After a change to the rules on purpose, `npm run record` makes a new one.
- `npm run coverage`: 100% of lines, branches and functions of the rules and two shared files.
- `npm run mutation`: changes the rules in small ways and fails if no test notices. Needs Node 24 or newer.
- `npm run browser`: plays in a headless browser with the scripts in `test-browser/`. It needs `playwright-cli`.

## Known limits

- A race in progress is not saved.
- The automated driver and browser scripts do not judge how the driving feels.
