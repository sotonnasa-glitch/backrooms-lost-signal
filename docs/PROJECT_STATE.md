# Project State — BACKROOMS: LOST SIGNAL

## Current Status
- **Playable Single-Player Backrooms Release (M1–M3 + M6/M7/M8 Single-Player Core)**: Implemented at user's explicit request to turn the prototype into a complete playable Backrooms game immediately, while preserving all original GLB/PNG assets and keeping multiplayer/Android packaging separated for later milestones.
- **Next Milestones**: `M4 — Multiplayer Foundation` (Node.js WebSocket authoritative server), `M5 — Bot Test Harness`, `M9 — Android Build & Real Device Profiling`, `M10–M12 — Server Deployment, Hardening & Release`.

## Implemented Features
1. **Bilingual RTL/LTR Interface (`fa` default + `en`)**:
   - Authentic found-footage live 3D `MainMenu` (`src/ui/MenuBackdrop3D.tsx` with VHS scanlines and flickering Level 0 corridor), automatic mobile landscape layout (`.force-landscape`), `SettingsModal` (versioned `localStorage`), `PauseMenu`, `ResultsScreen`, unboxed `GameHUD` with SVG tactical touch buttons, and developer-only `F3` debug overlay.
2. **Expanded Procedural Level 0 + Red Rooms + Doors + Buttons + Slide (`src/world/ProceduralGenerator.ts` & `src/world/Level0ProceduralScene.ts`)**:
   - Deterministic seeded `48×48` integer grid (`4m` cells, `192m × 192m`) with rooms, loops, pillars, a crimson **Red Room** anomaly wing, and BFS connectivity verification.
   - 10 interactive hinged/locked doors (closing a door blocks The Wanderer's line-of-sight), 5 sudden-event wall buttons (`blackout`, `red_alarm`, `unlock_doors`, `wanderer_surge`), 3 Power Cells, 8 Batteries, 7 Almond Waters, and an Extraction Slide Chute dropping into **Poolrooms Level 37**.
3. **Playable Poolrooms Level 37 (`src/world/PoolroomsProceduralScene.ts`)**:
   - Seeded `32×32` tiled pool complex using `pool_ceramic_tiles.png`, shallow glowing water zones with wading splash footsteps, 2 interactive rideable water slides, 3 sudden-event pressure buttons, and final exit gate.
4. **Player Controller, Stamina, Flashlight & Quality Tiers**:
   - Walk `3.1 m/s`, Sprint `5.2 m/s`, Stamina, Flashlight, Head Bob, FOV, aligned Three.js `YXZ` movement basis, Mouse & Multi-Touch Mobile Controls (with rotated touch mapping in `.force-landscape`) and adjustable button scale.
5. **The Wanderer AI (`src/entity/WandererEntity.ts` & `src/entity/Pathfinding.ts`)**:
   - Tall dark humanoid silhouette (non-gore composite geometry) with `wander`, `investigate`, `chase`, `search`, `cooldown`, door line-of-sight occlusion, and alarm surge reactions.
6. **Preserved Original Assets & Modes**:
   - Original `Backrooms_Level0_Environment.glb` playable as **GLB Room** (`Octree` collision).
   - Original `Poolrooms_Environment.glb` playable as **Classic Poolrooms** (interior walkable lighting).
7. **Unified Web Audio (`src/audio/AudioManager.ts`)**:
   - Single `AudioContext` with fluorescent hum, AC rumble, distant creaks, walk/sprint/water footsteps, door/button/blackout/klaxon/slide cues, proximity dread drone, and chase stinger.

## How to Run & Build
- `npm install`
- `npm run dev` (runs on port `3000`)
- `npx tsc --noEmit`
- `npm run build`

## Remaining Milestones
- `M4`: Node.js dedicated WebSocket server (ports `7000–7009`), rooms/codes, 4-player sync, server authority, lobby ready-up.
- `M5`: Bot test client + 1-server-plus-3-bots 5-minute soak test.
- `M6/M7 Multiplayer Sync`: Server-authoritative objectives, 40s Downed/Revive/Spectator state machine, server-side Wanderer AI.
- `M9–M12`: Real Android packaging & FPS profiling, Linux server deployment (`docs/DEPLOY_FA.md`), hardening, and store release prep.

## Known Limitations
- Currently single-player only (multiplayer server and 40s teammate revive belong to `M4–M6`).
- Poolrooms is currently a preview viewer; playable Poolrooms gameplay is deferred per `BACKLOG.md`.
- No headless browser is available inside the build container; live browser FPS and Android Chrome touch feel must be tested on user devices.
