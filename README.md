# Ember Valley Air Rescue

[![make.fun](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/fsrx123/ember-valley-air-rescue/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/fsrx123/ember-valley-air-rescue/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

A complete offline browser flight game: five dusk sorties over a canyon river
valley — survey rings, wildfire water-bombing, a mesa rescue, a storm slalom
and one long ember night. Three aircraft, hangar upgrades between sorties,
fuel and hull management, graded landings, a lit instrument panel, minimap,
synthesized engine/wind audio, and chase, cockpit and tower cameras.

## Play

Serve the `game/` folder with any static server and open it in a desktop
browser — no network, no build step, no external assets:

```sh
node serve.ts          # http://localhost:8080
```

Controls: **W/S** throttle, **arrow keys / A,D / mouse drag** pitch and roll,
**Q/E** rudder, **SPACE** drop the water bucket, **G** gear, **B** brakes,
**C** camera, **P** pause, **M** sound, **H** help.

## Layout

- `game/` — the playable game (canvas software-3D renderer, split by job:
  `config`, `terrain`, `physics`, `render`, `hud`, `input`, `audio`, `main`)
- `screenshots/` — four real renders of the game
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to `/output`
  and writes `dossier.json` via the vendored `vendor/makefun-game.ts`
- `shots.json` — the screenshot poses used for the dossier stills

MIT licensed. An entry for the make.fun "Make the best flight game" bounty.
