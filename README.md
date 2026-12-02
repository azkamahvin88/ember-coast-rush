# ember-coast-rush

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/azkamahvin88/ember-coast-rush/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/azkamahvin88/ember-coast-rush/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

A pseudo-3D sunset sprint racer, drawn entirely on a 2D canvas. Three laps around a coastal loop against seven named rivals — Vex, Mira, Koda, Sable, Juno, Rook and Pip — with a countdown start, live position, lap times and a full eight-racer results table at the finish.

## Run it

```sh
node serve.ts --port 8080
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=d7ry1fct&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>

## How to play

- **↑** gas, **↓** brake, **← →** steer
- **Enter** or **Space** start the race (also click / tap the canvas)
- **P** pause, **M** mute, **R** restart
- Touch: drag sideways on the canvas to steer

Stay on the road — running wide onto the grass scrubs your speed. Corners
push you outward, so brake early and cut back in. Rivals rubber-band a
little, so the pack stays close right to the line.

## Run it locally

```sh
node serve.ts --port 8080
```

Then open http://localhost:8080 in a browser. The game is a static page;
`serve.ts` is only a small local dev server, not part of the game itself.

## Files

- `main.ts` — Node 22 entrypoint: copies `game/` and `screenshots/` into
  the output directory and builds `dossier.json` with the make.fun vendor
  library. Set `MAKEFUN_OUTPUT_DIR` to choose the output directory.
- `serve.ts` — tiny static file server for local play.
- `game/index.html` — the single game page.
- `game/src/` — the game, in eight modules:
  - `main.js` — boot and frame loop
  - `game.js` — state machine, physics, rivals, laps, results
  - `track.js` — the deterministic 950-segment coastal loop
  - `render.js` — pseudo-3D road renderer
  - `hud.js` — lap, position, speedometer, progress strip, results
  - `sprites.js` — every picture, painted in code (cars, palms, signs…)
  - `audio.js` — synthesised engine, skid, beeps and jingle (WebAudio)
  - `rng.js` — seeded random, easing, time and ordinal helpers
- `screenshots/` — four rendered 1280×720 JPEGs; see `shots.json` for
  what each one shows.
- `vendor/` — the make.fun dossier library (untouched).
- `.makefun/owner.json` — owner wallet claim.

## Why this design — the study

Six approaches were considered; one was picked and five were rejected:

**Chosen: pseudo-3D.** In a single small frame (a contact sheet) it reads
as a race instantly — road, cars, lap, speed, position and finish are all
visible at once. That is exactly what the cover frame has to carry.

**Rejected:**

- **Top-down view** — cars and road shrink to dots; no sense of speed.
- **Kart with power-ups** — needs many item sprites and an item system,
  and blurs the pure racing underneath.
- **Rally time-trial** — no rivals on screen, lonely and low on drama.
- **Drag / hill climb** — a straight line only; no corners, no overtaking.
- **Isometric Formula 1** — the tilted angle makes speed and cornering
  distance hard to read.

The cover frame carries the whole checklist in one shot: road, car, lap,
speed, position, finish.
