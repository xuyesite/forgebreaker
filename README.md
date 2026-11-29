# FORGEBREAKER

[![make.fun](https://make.fun/badge/best-two-player-fighting-game-20261129-1200.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200)
[![rank](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/xuyesite/forgebreaker/rank.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200)
[![reward](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/xuyesite/forgebreaker/reward.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200)

A kinetic two-player fighting game on a molten foundry viaduct. Two
fighters, one keyboard, best of three rounds.

**VEXA** — the Arc-Runner. Fast, lean, electric cyan. Rushdown and zoning:
Arc Jab, Plasma Kick, Low Spark, Slide Sweep, Volt Uppercut, Diving Kick,
Arc Bolt (projectile) and the Overdrive Surge super.

**BRAM** — the Kiln-Warden. Slow, towering, molten orange. Heavy bruiser:
Iron Jab, Piston Kick, Anvil Tap, Slag Sweep, Furnace Uppercut, Hammer
Drop, Molten Charge and the Crucible Quake super.

## How to play

Open `game/index.html` in desktop Chrome, or serve `game/` with
`node serve.ts` and open http://localhost:8080. No network, no build step,
all sound is procedural WebAudio synth.

| | Player 1 (left) | Player 2 (right) |
| --- | --- | --- |
| Move | A / D | Arrow Left / Arrow Right |
| Jump / Crouch | W / S | Arrow Up / Arrow Down |
| Light | F | , (Comma) |
| Heavy | G | . (Period) |
| Special | H | / (Slash) |
| Block | T (hold) | M (hold) |
| Confirm | Enter / F | Enter / / |

Down + Light is a low attack (beats a standing block). Down + Heavy is a
sweep (beats a standing block). Air + attack is an overhead (beats a
crouching block). Mid attacks are blocked by either stance. Specials cost
35 meter; Down + Special at 100 meter fires the super.

First to two rounds takes the match. Timer is 99 seconds; at 00 the
fighter with more health wins the round.

## Structure

- `game/index.html` — page shell, canvas, ordered classic script tags
- `game/js/config.js` — constants, arena, key bindings, move tables
- `game/js/audio.js` — procedural WebAudio sound effects
- `game/js/input.js` — dual-player keyboard state and edge detection
- `game/js/fighters.js` — roster, palettes, Fighter class, move lookup
- `game/js/physics.js` — fixed-step movement, collision, combat, meter
- `game/js/render.js` — stage, fighters, projectiles, HUD, effects
- `game/js/screens.js` — title, select, intro, round-end and match-end
- `game/js/main.js` — state machine and the fixed 60 Hz game loop
- `main.ts` — copies `game/` and `screenshots/` to `/output` and writes
  `/output/dossier.json` with the vendored make.fun library

Screenshots in `screenshots/` are real renders of this game's own code,
taken in headless Chromium at 1280x720.
