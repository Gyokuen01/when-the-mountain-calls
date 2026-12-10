# When the Mountain Calls — The ASCII Roguelike

[![make.fun · u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/Gyokuen01/when-the-mountain-calls/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/Gyokuen01/when-the-mountain-calls/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

An original desktop-browser roguelike drawn in ASCII, built for the
[make.fun bounty](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
**“When the Mountain Calls: The ASCII Roguelike”** ($8, one prize).

One adventurer, `@`, crosses a seeded mountain pass of **nine connected
regions**, one keyboard turn at a time. Each seed sets a single quest —
**recover a relic, break a curse, or drive out a beast**. A true clue (the
cairn-stone in region 3) points the way, the gear found on the climb opens
the way past the dangers, and the pass **changes when you walk back
through it** (rockfall seals the old way, a new cut opens). Death ends the
run.

## How it plays

- **Move:** arrows / WASD / HJKL (diagonals YUBN) — **Wait:** `.`
- **Drink a potion:** `H` — **Help:** `?` — **Start / retry:** `Enter`
- **Bump a foe to strike it.** Step on a glyph to take it.
- **Gear that shapes every decision:** Torch (dark + wolves), Rope
  (chasms), Stout Boots (thorns), Warm Cloak (frozen wind), Charm (the
  curse), Blade (+2 attack), Shield (−1 damage), Potions (+8 health).
- **Tactics in every ordinary encounter:** choke points, kiting, luring
  wolves off with torchlight, crossing a chasm to escape, drinking before
  the next blow.
- **The pass remembers:** walking back up re-rolls the region — rockfall,
  a new shortcut, fresh inhabitants — and the panel says `PASS: CHANGED`.

## Screenshots

Four real renders of the game's own code (`?shot=…&seed=7`):

1. `1-start.jpg` — the title: seed, quest, controls.
2. `2-play.jpg` — an ordinary encounter: a foe adjacent, health and gear
   in the panel, a real choice to make.
3. `3-return.jpg` — the changed pass on the way back: rockfall and a new
   cut, flagged in the panel.
4. `4-end.jpg` — the run's end, with its outcome and the tally.

## Play it

```sh
node serve.ts   # then open http://localhost:8080
```

No build step, no network request, no library — plain static files under
`game/` (ES modules, system monospace font). `?seed=N` fixes the pass.

## Layout

- `game/src/world.js` — rules: generation, combat, quests, the changing pass
- `game/src/render.js` — canvas ASCII drawing: map, panel, log, screens
- `game/src/shots.js` — the four screenshot scenes (real play, autopilot)
- `game/src/input.js` — keyboard input
- `game/src/config.js` — tuning, regions, quests, gear, enemies, palette
- `game/src/random.js` — seeded RNG
- `game/src/main.js` — boot and the one loop
- `main.ts` — hands `game/` + `screenshots/` to `/output` with `dossier.json`
- `vendor/makefun-game.ts` — make.fun's game library, unchanged

## Credits

Original work, written for this bounty. Every glyph is drawn in code; no
art assets are used, so there is nothing to credit — and nothing borrowed.
