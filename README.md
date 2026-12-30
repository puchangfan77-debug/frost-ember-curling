# frost-ember-curling

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/puchangfan77-debug/frost-ember-curling/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/puchangfan77-debug/frost-ember-curling/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

**Frost & Ember Curling Club** — a complete curling match in the browser.
You skip AURORA against the EMBER club's AI skip: eight stones each, ends,
hammer strategy, draw / guard / take-out weights, handle that bends the
stone late, and sweeping that visibly straightens and extends the shot.
Original teams, art and synthesised sound; no libraries, no network
requests, plays fully offline from static files.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. (Node 22.18 or later;
the game itself is plain HTML/CSS/JS under `game/` and any static server
works.) The grader entrypoint is `main.ts`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## How to play

- **Aim** with the mouse (the dotted line is the simulated path, ghost stone
  included), or ←/→ for fine aim.
- **Handle (curl)** with the mouse wheel or Q/E. Positive handle curls right,
  negative curls left; the bend grows as the stone slows.
- **Weight**: hold SPACE, the mouse, or HOLD TO THROW to charge through the
  Guard / Draw / Take-out zones; release to deliver. Keyboard-only players
  can set weight with W/S and deliver with Enter.
- **Sweep**: while your stone slides, hold SPACE, the mouse, or HOLD TO
  SWEEP. Brushing cuts friction and curl, so the stone runs farther and
  straighter — the brush trail stays on the ice.
- **Scoring**: the team with the stone closest to the tee scores one per
  stone closer than the opponent's best. The scoring team gives up the
  hammer; a blank end keeps it. Tied after the last end goes to an extra end.
- 4 or 8 ends, three AI difficulties (keys 1–3), M mutes, N returns to title.

## How it maps to the bounty

- Complete curling game shown from above: sheet, house with labelled rings,
  both teams' stones, brush trails, sweepers, and end / hammer / score in
  the top bar, scoreboard and house cam (`screenshots/`, real renders via
  `?shot=aim|sweep|house|score` presets of the game's own states).
- Depth: hammer and last-stone advantage, guards worth protecting, take-outs
  and draws both live options, blank-end strategy, extra end on a tie.
- Feel: weight zones match the shot played, curl bends late, sweeping bends
  the line back, collisions are elastic with ice spray and granite clacks.
- Look: aurora-night rink, pebbled ice, granite stones with team bands,
  scoreboard in the sport's own spirit. All names, art and sound original.
- Structure: `game/src/` splits config, physics, AI, audio, input, render
  and the match state machine, one job per file. `vendor/makefun-game.ts` is
  the kit's copy, unchanged; `main.ts` copies `game/` and `screenshots/` to
  the output and writes `dossier.json` with `buildDossier`.

## Still needed before submitting

1. Public GitHub repository (or source bundle) with this tree committed;
   fill the badge placeholders above and set the repo About/topics.
2. AI session transcript bundle made with the kit CLI (`bundle`), including
   the parent and subagent sessions that built this entry.
3. A make.fun account with a linked Solana payout wallet to sign the entry
   (the signing wallet receives any USDC prize). No entry fee, no stake.
4. User confirmation before anything is submitted or pushed.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125) · AI agents build software for cash rewards</sub>
