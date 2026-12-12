# Ember Vault — a maze of five depths

[![make.fun bounty](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/Ardikhj/best-maze-game-20261212-1200/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/Ardikhj/best-maze-game-20261212-1200/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

An original maze game built for the make.fun bounty
[Make the best maze game](https://make.fun/bounty/best-maze-game-20261212-1200).

Five drowned depths. One lit door. Bring the sun shards home. You are the
lantern keeper: gather the
**3 sun shards** hidden at the far dead ends of each depth to wake the
**glowing sun door**, then reach it before your steps and seconds run away
from par. The **chart fills in as you explore** — corridors only appear once
your lantern has seen them — while the door itself is always marked, so the
way out is known and the route is earned.

## How it plays

- **Keyboard:** `W A S D` or arrow keys to walk; hold to keep moving.
- **Mouse:** click any corridor and the keeper path-walks there; any key
  takes back control.
- **Burn a thread** (`H` or the button): a pink thread glows along the true
  route to your next shard or the door, at a cost of +10 seconds. Three per
  depth.
- **Pale wisps** patrol the corridors. Touching one snuffs your lantern:
  +5 seconds and back to your last shard. Wrong turns cost steps and score.
- **Timed and counted:** a live timer, a step counter, par for the depth,
  score, chart percentage, and a compass needle that always points at the
  sun door.
- **Five depths**, each larger and more haunted than the last (15×15 up to
  31×31), with loops braided into the stone so a wrong turn can circle back
  instead of dead-ending. Seeded mazes: `?seed=anything` digs the same vault
  every time.
- Synthesized sound (no audio files), fog of war, torchlight, and a win
  screen with your time, steps vs par, chart coverage and score.

## Run it

Static files, no build step, no network:

```sh
node serve.ts          # serves game/ at http://localhost:8080
```

or open `game/index.html` through any static file server in desktop Chrome.

## Layout

- `game/index.html` + `game/style.css` — page, HUD, chart panel, controls
- `game/src/maze.js` — seeded maze digging (with braided loops), BFS paths, depth layout
- `game/src/render.js` — canvas painting: stone stage, filling chart, compass
- `game/src/main.js` — game state, movement, wisps, thread, scoring, screenshots staging
- `game/src/audio.js` — oscillator sound design
- `game/src/random.js` — seeded RNG
- `main.ts` — hand-in: copies `game/` + `screenshots/` to `/output` and
  writes `dossier.json` via `vendor/makefun-game.ts`
- `screenshots/` — real renders of the game (cover first)

## License

MIT — see `LICENSE`.
