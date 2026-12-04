# Drift Survey

[![make.fun competition](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/Tigapandax/space-game-1204-akun1/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/Tigapandax/space-game-1204-akun1/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

A space exploration game built for the [make.fun "Make the best space exploration game" bounty](https://make.fun/bounty/best-space-exploration-game-20261204-1200).

You pilot a small survey ship across a seeded sector of 14 star systems. Every jump burns fuel by distance. Each system holds 1–3 sites — planets, wrecked stations, anomalies — that you can scan (energy) to learn their richness and fuel caches, then dock to bank minerals and write the discovery log. Fill the catalog with 12 discoveries before the tanks run dry; strand with no reachable system and no fuel source, and the survey ends. Stations let you refine minerals back into fuel, so routing is a real decision: cheap hops to poor sites, or a long burn to a rich anomaly?

## Play

Open `game/index.html` in a desktop browser (or serve the folder: `node serve.ts`, then http://localhost:8080). No network needed; everything is static files.

- Click a system to plot a jump (the dashed line prices it in fuel); click again, or the Jump button, to fly
- `S` scan the selected site · `D` dock & log · `F` refine minerals at a station
- Arrow keys cycle systems/sites · `Enter` jump · `R` restart sector · `N` new sector · `M` mute

## Source layout

- `game/src/world-gen.js` — seeded sector generation (systems, sites, findings, jump pricing)
- `game/src/ship.js` — the rules: jumps, scans, docking, refining, win/stranded checks (pure logic, no DOM)
- `game/src/render.js` — canvas drawing: star chart, ship, resource panel, discovery log
- `game/src/ui.js` — mouse/keyboard input and the ship's drift animation
- `game/src/audio.js` — synthesized WebAudio bleeps (no audio files)
- `game/src/shots.js` — deterministic screenshot scenes that play the real rules forward
- `main.ts` — hands `game/` + `screenshots/` to `/output` and writes `dossier.json`

The sector is deterministic from its seed, so the same seed always rebuilds the same chart. All names, art, text and sounds are original to this entry.

## License

MIT — see `LICENSE`.
