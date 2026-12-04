# Twelve Lanterns

[![make.fun competition](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/Tigapandax/space-game-1204-akun1/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/Tigapandax/space-game-1204-akun1/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

A space exploration game built for the [make.fun "Make the best space exploration game" bounty](https://make.fun/bounty/best-space-exploration-game-20261204-1200).

The colony fleet is coming blind. You fly ahead of it in the last lanternship: light twelve lanterns — one at each discovery — before your tanks run dry, or the fleet arrives in the dark.

The sector holds 14 star systems, seeded and rebuilt identically on every load. Every jump burns fuel by distance, and the lanternship launches on partial tanks because the depot is dry. Each system holds 1–3 sites — banded and ringed planets, wrecked stations, anomalies — that you can scan (energy) to learn their richness and fuel caches, then dock to bank minerals, write the discovery log, and light the lantern. Sites far from home run richer than sites near it, so the map pays for going further — but a far jump into a station-less pocket can strand you, and stations are where minerals refine back into fuel. Routing is the game: cheap hops to poor sites, or a long burn to a rich anomaly with just enough left to reach a station?

## Play

Open `game/index.html` in a desktop browser (or serve the folder: `node serve.ts`, then http://localhost:8080). No network needed; everything is static files.

- Click a system to plot a jump (the dashed line prices it in fuel, red when you cannot afford it); click again, or the Jump button, to fly
- `S` scan the selected site · `D` dock & light · `F` refine minerals at a station
- Arrow keys cycle systems/sites · `Enter` jump · `R` restart sector · `N` new sector · `M` mute

## Source layout

- `game/src/world-gen.js` — seeded sector generation (systems, sites, findings, jump pricing, distance-based richness, presentation dressing)
- `game/src/ship.js` — the rules: jumps, scans, docking, refining, win/stranded checks (pure logic, no DOM)
- `game/src/render.js` — canvas drawing: nebulae and stars, planets and stations as places, the lanternship, scan and lantern-lit effects, resource panel, discovery log
- `game/src/ui.js` — mouse/keyboard input, the ship's drift animation, and the effects that answer each action
- `game/src/audio.js` — synthesized WebAudio bleeps (no audio files)
- `game/src/shots.js` — deterministic screenshot scenes that play the real rules forward with a competent autopilot
- `main.ts` — hands `game/` + `screenshots/` to `/output` and writes `dossier.json`

The sector is deterministic from its seed, so the same seed always rebuilds the same dark. All names, art, text and sounds are original to this entry.

## License

MIT — see `LICENSE`.
