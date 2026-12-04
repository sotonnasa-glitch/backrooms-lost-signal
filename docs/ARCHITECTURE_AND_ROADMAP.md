# BACKROOMS: LOST SIGNAL — Architecture & Milestone Roadmap

## 1. Verified Repository & Asset Inventory (M0 Inspection)

- **Runtime & Stack**: React 19 + TypeScript (strict) + Vite + Three.js (`npm`, Node.js 22, dev server port `3000`).
- **Existing Source Files**:
  - `index.html` — Root document entry.
  - `src/main.tsx` — React root mount.
  - `src/App.tsx` — Level switcher (`level0` playable prototype / `poolrooms` inspection preview) and page shell.
  - `src/GameViewport.tsx` — Three.js scene, `GLTFLoader`, `Octree` capsule collision, `OrbitControls` preview, desktop + mobile touch controls, synthesized Web Audio footsteps/hum, flashlight battery, pause/win overlays.
  - `src/settings/gameConfig.ts` — Centralized player, collision substep, lighting, and level definitions.
  - `src/style.css` — Desktop and mobile responsive layout and HUD.
  - `src/vite-env.d.ts` — Vite client TypeScript definitions.
- **Preserved Binary & Image Assets**:
  - `public/assets/models/Backrooms_Level0_Environment.glb` (glTF 2.0 binary, 3,399,676 bytes):
    - 5 meshes: `Carpet floor` (`y = 0`, `[-14..14]`), `Yellow wallpaper maze walls` (`25` boxes, height `2.82m`, thickness `0.18m`, doorway gaps `1.2m–1.5m`), `Drop ceiling` (`y = 2.90..3.02m`), `Fluorescent ceiling diffusers`, `Wallpaper-clad columns` (`7` columns).
    - 4 materials: `Brown loop carpet`, `Aged yellow wallpaper`, `Off-white drop ceiling`, `Fluorescent diffuser`.
  - `public/assets/models/Poolrooms_Environment.glb` (glTF 2.0 binary, 2,010,032 bytes):
    - 8 meshes: `Pool hall substrate`, `Tiled pool deck`, `Tiled poolroom walls` (`[-9.11..9.11] x [-7.11..7.11]`, height `3.7m`), `Raised tiled basin coping`, `Pool basin floor`, `Still pool water`, `Poolroom ceiling`, `Poolroom fluorescent panels`.
    - 5 materials.
  - `public/assets/textures/`: `brown_carpet.png` (1024×1024), `drop_ceiling.png` (1024×1024), `pool_ceramic_tiles.png` (1024×1024), `yellow_wallpaper.png` (1024×1024).
  - `public/assets/previews/`: `Level0_topdown.png` (1000×800), `Poolrooms_topdown.png` (1000×800).

## 2. Ordered Milestone Roadmap (M0–M12)

- **M0 — Project Foundation (Current)**: Full repo & asset audit, npm/Vite port 3000 normalization, sub-stepped collision & multi-touch stability fixes, centralized prototype config, mandatory `docs/` creation.
- **M1 — First-Person Controller and Test Room**: Modularize controller, verify supplied Level 0 GLB + textures, add Persian test label with Vazirmatn font (OFL).
- **M2 — Atmosphere and Lighting**: Fog, grading, fluorescent flicker, flashlight + battery, ambient & footstep audio, head bob, vignette/grain, quality tiers (`LOW`/`MEDIUM`/`HIGH`) & resolution scale.
- **M3 — Procedural Level 0**: Seeded `40x40` grid (`4m` cells), rooms/corridors/loops/halls/dead ends, `8x8` chunks, `InstancedMesh`, connectivity & determinism tests, pickups & exit placement, debug map.
- **M4 — Multiplayer Foundation**: Dedicated Node.js WebSocket server (`7000–7009`), room manager, nicknames, lobby, ready state, 4-player sync, interpolation, seed sync, version handshake, disconnect handling.
- **M5 — Bot Test Harness**: Bot client + 1-server-plus-3-bots script + 5-minute soak test.
- **M6 — Complete Game Loop**: 3 power cells, exit panel/unlock, 5s team extraction, stamina, battery, almond water, Downed/40s Revive/Spectator, Victory/Defeat & Results screen.
- **M7 — The Wanderer**: Entity silhouette, `Wander`/`Investigate`/`Chase`/`Search`/`Cooldown` states, noise hearing, grid A*, warnings, server authority.
- **M8 — Menus and UX**: Main Menu, Lobby UI, Quick Play/Private Room, Pause, Versioned Settings, Persian (`fa` RTL default) & English (`en`) localization, tutorial hints, mobile polish.
- **M9 — Android Build and Performance**: Packaging evaluation & Android project setup, landscape, permissions, signing/keystore guide, real-device FPS/memory/draw-call profiling.
- **M10 — Dedicated Server Deployment**: Linux headless setup, systemd, firewall, logs, `docs/DEPLOY_FA.md`.
- **M11 — Hardening**: Reconnect (60s slot / 15s timeout), anti-cheat, rate limiting, mobile resilience, content safety & regression pass.
- **M12 — Release Preparation**: Version/changelog, bilingual privacy policy, store assets & Cafe Bazaar/Myket/age-rating checklists.
