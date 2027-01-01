# Write-Off

Race, wreck or run over everything in your way, for [Omarchy](https://omarchy.org) Game Vibes. For adults: comic violence and a lot of blood.

![Dented, beside a rival in worse shape, with the crowd running](screenshot.png)

- Eight races through eight cities, each won in any of three ways: finish the laps, wreck all five rivals, or clear the streets of people.
- There is a story. You are Dot Crupper, a claims assessor who stamped “WRITE-OFF” on other people's cars for 40 years, until Everlast Mutual sacked her a week before her pension. Your rivals are the claims you refused, and short claim forms before and after each race tell what Everlast is up to. Each form goes away with one key, and the claims file on the title keeps them all.
- The clock runs down. Gates, crashes and people hit give seconds back.
- Hits in a row pay more, and more again backwards, sideways or in the air. Everyone in the streets is an adult, and pensioners pay best.
- Fifteen perks lie about in barrels: turbo, spikes, a people magnet, tyres of ice and worse.
- Cars dent where they are hit. Repairs cost credits, at any moment. Between races, buy a better engine, armour and ram bar.
- Three grades, and blood in red, green or none.

The [story](docs/STORY.md) and the [walkthrough](docs/WALKTHROUGH.md) give everything away. [TECHNICAL.md](docs/TECHNICAL.md) says how it is built.

## Install

```bash
omarchy games vibes install https://github.com/lantern-row-games/omarchy-write-off-game.git
```

It then appears in Game Vibes as **Write-Off**. To remove it: `omarchy games vibes remove write-off`.

### Windows, Mac and other Linux

It can't be played on our website, although it would run in any browser: GitHub hosts the site, and its rules don't allow content that glorifies violence. This game rewards running people over, so it is a download only. [More about that](https://lantern-row-games.github.io/write-off/#why).

Download [write-off.zip](https://github.com/lantern-row-games/omarchy-write-off-game/releases/latest/download/write-off.zip), unpack the whole folder, and open `index.html` in it with Chrome, Edge, Chromium or Firefox. It needs no internet connection. It has been tried in Chromium on Linux only.

## Play

| Key | What it does |
| --- | --- |
| Arrows or WASD | Go, brake, reverse and steer |
| Space | Handbrake, for sliding |
| E | Repair the car while held |
| T | Be towed back to the street |
| C | Change the view |
| ← → and ↑ ↓ | Choose a race and a grade, on the title |
| 1, 2, 3 | Buy engine, armour or ram bar, on the title |
| B | To the garage, after a race |
| L | Open the claims file, on the title |
| I | Read out where things stand |
| O | Options, when paused or on the title |
| Esc or P | Pause, resume, or go back to the list |
| M | Sound on or off |

Every key and every gamepad button can be changed, in the options (`O`) under Controls: two keys and one button for each action. If something else already had the key, the two swap. Button names follow the gamepad: PlayStation, Xbox, Nintendo, or numbers for any other. `Esc` always pauses.

The flat arrow under the clock points to the next gate, to the degree: it turns green when the car points at it, and its stripes run faster as the gate comes near.

In the options (`O`) the water around the city can be opened. It is an invisible wall at first; opened, a car that goes over the edge falls in, sinks, and is back on the road after 1, 2, 3 or 5 seconds, at no charge. The rivals fall in too.

With a gamepad, the stick or the cross steers and the triggers drive. A is the handbrake, X repairs, Y calls for a tow, the right bumper changes the view, Start pauses. On the title, pause, end and options screens the stick or the cross goes from button to button, A presses and B goes back.

One HTML file drawn with three.js, with nothing to download. It follows your Omarchy theme: a city by day in a light theme, by night in a dark one.

## For everyone

- English, Portuguese, Spanish, French, German and Chinese (Simplified). It follows your system, or choose in the options. The translations were made by an AI and no native speaker has checked them yet, so corrections are welcome.
- Playable by keyboard alone or with a gamepad.
- Laps, perks, wrecks and the clock's last seconds are read out by screen readers, but driving needs sight. Nobody has tested it with a real screen reader.
- The race pauses by itself when you turn to another window.
- Options (O) for less movement and no glow. Less movement is the default if your system asks for it. Text colours are adjusted where a theme would make them hard to read.
- If something goes wrong, the options have a log to look at or save. It stays on your computer, and leaves out file paths.

## Working on it

Change the parts in `src/`, then run `npm run build` to put them together into `index.html`. There is nothing to install.

- `npm test` runs the unit tests and checks that `index.html` is up to date. One of them has a computer driver play three whole races, and compares it with a recording. If you change the rules on purpose, `npm run record` makes a new one.
- `npm run coverage` and `npm run mutation` test the tests of the city, the cars, the crowd, the races, the league and the story.
- All texts are in `src/words.js` and `src/shared/words.js`, one block for each language.
- `npm run browser` plays the game in a headless browser.

## Notes

It makes no network requests. Built with Claude Code.

Help is welcome, also without writing code: see [CONTRIBUTING.md](CONTRIBUTING.md).

Licensed under the [MIT licence](LICENSE). The frame around the game (menus, input, loop) grew out of Omarchy's game template, also under the MIT licence, with its own notice in `LICENSE-omarchy`.
