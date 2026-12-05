# Mars Rush 3D

[![make.fun Best Space Exploration Game](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![Rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/phil-on1407/mars-rush/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![Reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/phil-on1407/mars-rush/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

An offline-first 3D Earth-to-Mars space exploration game built with static ES modules and vendored Three.js for the [make.fun Best Space Exploration Game bounty](https://make.fun/bounty/best-space-exploration-game-20261204-1200).

## Features
- **Full Earth → Mars Expedition**: Walk across 3D Starbase Valley on Earth, board the Starship flight deck, witness 3D liftoff with engine plumes and vapor clouds, fly the 470.8M km interplanetary transfer orbit, and touch down at Jezero Outpost on Mars.
- **Tactical Interplanetary Flight**: 120 Hz fixed-step spaceflight simulation with thruster fuel & afterburner boost (`Shift`), orbital anomaly radar scans (`F` / `Space`) that refuel and log discoveries, and dynamic obstacle waves (orbital satellites, asteroid clusters, and fireballs).
- **3D Mars Colony, Mars Rover & Surface Science**: Explore Jezero Outpost on foot or toggle **Mars Rover Drive Mode (`V`)**, scan 5 surface science sites (Ice Extractor, Hydroponic Bio-Dome, Deep Space Relay Mast, Jezero Basalt Outcrop, Visitor Garden Beacon) to replenish O2 and log discoveries.
- **Open 100-Plot Colony Flag Garden (Free Play)**: Walk up to or click any of the 100 Visitor Garden plots or the Central Mars Base Flag (`MARS-CORE`) to plant or replace flags completely free—with custom colony name, message, colors, crests, or local logo uploads rendered live onto 3D flag cloth textures and persisted in `localStorage`.
- **Mars Selfie Postcard Studio**: Pose with OPT-7 and the Starship at Mars Base, optionally fit a visor portrait, and download a PNG mission postcard.
- **Complete Offline Audio Engine**: 5 looping scene-adaptive MP3 soundtracks (`01_earth_launch_ignition` through `05_flag_garden_small_steps`), `06_mission_complete_stinger.mp3`, 5 decoded WAV sound effects, plus synthesized orbital sonar pings and camera shutter.

## Controls
- **Move / Steer**: `W` `A` `S` `D` or `Arrow` keys (or drag in flight arena)
- **Afterburner Boost (Flight)**: Hold `Shift`
- **Orbital / Surface Scan**: `F`
- **Interact / Board / Report to OPT-7**: `E`
- **Plant or Replace Nearby Flag**: `Space` (or click any 3D flag/plot)
- **Drive / Exit Mars Rover**: `V`
- **Colony & Visitor Garden Map**: `Tab`
- **Mute Audio**: `M`
- **Pause**: `Esc`

## Run Locally
Requires Node.js 22.18+ and a desktop browser:

```bash
node serve.ts
```

Open `http://127.0.0.1:8080` in Chrome.

## Build Dossier Output
```bash
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```
