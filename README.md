# MELTLINE — the ice remembers every brush

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/renprayoga/best-curling-game-20261228-2125/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/renprayoga/best-curling-game-20261228-2125/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)

A complete curling game that plays offline in a desktop browser from static
files — no network, no build step, no assets. Built for the make.fun bounty
[Make the best curling game](https://make.fun/bounty/best-curling-game-20261228-2125).

## The twist: glaze lanes

In real curling, sweeping only helps the stone in motion. In MELTLINE the
brush **polishes a persistent glaze lane** into the sheet, drawn as glossy
amber ribbons. Every later stone — from either team — slides faster and
curls far less through polished ice. An early sweep changes the correct
weight and line for the hammer stone, and a lane you lay for yourself is a
lane your rival can steal. Reading the amber is the game.

## The match

- **6 ends, 8 stones per team per end**, alternating throws, real scoring:
  only the closest team counts, one point per stone inside the opponent's
  best. **Hammer** to the team that did not score; blank ends keep it;
  a tie goes to an extra end.
- **Sheet from above**: hack, hog line, guards, the house and button,
  coral vs teal stones, shot-rock marker, and **end / hammer / score**
  always on screen with stones-remaining pips.
- **Call the shot** before you throw — DRAW, GUARD, TAKEOUT, FREEZE —
  and the game judges whether you made your call.
- **Predicted curl arc** simulated through the live glaze grid, so the
  arc bends less over polished ice, exactly as the thrown stone will.
- **Three rival skips** (club, provincial, world) who price hundreds of
  candidate throws through the same physics — glaze included — and pick by
  position value: points, shot rock, guards, hammer math. They genuinely
  play through your lanes and punish you for ignoring theirs.
- **Local 2-player**, synthesized granite clacks and brush hiss, hog-line
  rule, late-break curl that grows as the stone slows.

## How to play

- **Mouse** aim · **hold SPACE / mouse** charge weight, release to throw
- **A / D** in-turn / out-turn handle · **1–4** call the shot
- **Sweep**: wiggle the mouse or hold **S** while a stone slides
- **T** next rival skip · **P** two-player · **R** rematch · **M** mute

## Run it

Open `game/index.html` in desktop Chrome, or serve the folder:

```sh
npx serve game   # or any static server
```

`main.ts` (Node 22) copies `game/` and `screenshots/` to `/output` and
writes `dossier.json` with the kit's vendored `vendor/makefun-game.ts`.

## Layout

- `game/js/physics.js` — deterministic stone simulation + glaze grid,
  shared by play, the aim arc, and the AI search
- `game/js/ai.js` — rival skips: candidate search + position value
- `game/js/render.js` — sheet, house, stones, brush trail, HUD
- `game/js/main.js` — match state, input, called shots, staged shots
- `game/js/audio.js` — synthesized sound, no assets

MIT licensed. Original names, art, and code; not affiliated with any
commercial curling game.
