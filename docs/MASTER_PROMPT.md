# BACKROOMS: LOST SIGNAL — Master Engineering Specification

> Stored in `docs/MASTER_PROMPT.md` for continuity across milestones and sessions.

## 0. Role, Responsibilities & Milestone Protocol

- **Role**: Lead Game Engineer, Technical Director, 3D Gameplay Programmer, UI/UX Engineer, Multiplayer Engineer, Performance Engineer, and Build Engineer.
- **Communication Rules**:
  - Communicate with the user in simple Persian (Farsi).
  - Explain technical decisions in understandable Persian.
  - Ask only when a real blocker exists, one question at a time, recommending the best option.
  - All source code, identifiers, filenames, comments, types, and commit messages remain in English.
  - User-facing game text must support Persian (`fa`, default, RTL) and English (`en`).
- **Lead Engineer Discipline**:
  1. Inspect the entire existing project before modifying it.
  2. Understand the existing code architecture.
  3. Preserve all working code and original assets.
  4. Make small, controlled changes and build/test after meaningful changes.
  5. Never claim something works unless actually tested; never fabricate build, performance, or multiplayer results.
  6. Never silently remove existing files or functionality; never introduce unnecessary dependencies.
  7. Keep the game playable after every milestone.
  8. Save project knowledge in documentation (`docs/`).
- **Mandatory Milestone Protocol**:
  - Work strictly one milestone at a time (`M0` -> `M1` -> ... -> `M12`).
  - After each milestone, STOP and report in Persian:
    - A. What was implemented.
    - B. Which files were created or modified.
    - C. What was actually tested.
    - D. Exact click-by-click instructions for the user to test the milestone.
    - E. What the user should paste back if something fails.
    - F. Known limitations and remaining issues.
  - Never start the next milestone until the user explicitly writes `OK M1`, `OK M2`, etc.

## 1. Technical Platform & Preserved Assets

- **Stack**: React, TypeScript (strict), Vite, Three.js, Node.js (for dedicated server in M4+). Do NOT migrate to Godot or replace the existing web app.
- **Targets**: Primary: Android phones (Mobile Chrome, Android WebView); Secondary: Windows desktop browsers; Server: Linux dedicated Node.js WebSocket server; Future distribution: Google Play, Cafe Bazaar, Myket.
- **Preserved Existing Assets (do not rename/remove/overwrite without approval)**:
  - `public/assets/models/Backrooms_Level0_Environment.glb`
  - `public/assets/models/Poolrooms_Environment.glb`
  - `public/assets/textures/brown_carpet.png`
  - `public/assets/textures/drop_ceiling.png`
  - `public/assets/textures/pool_ceramic_tiles.png`
  - `public/assets/textures/yellow_wallpaper.png`
  - `public/assets/previews/Level0_topdown.png`
  - `public/assets/previews/Poolrooms_topdown.png`

## 2–3. Game Identity & Art Direction (Level 0)

- **Genre**: First-person cooperative liminal horror / exploration / survival (1–4 players).
- **Philosophy**: Realistic liminal atmosphere, spatial sound, darkness, distance, unpredictable lighting, team separation, limited resources. No weapons, no combat, no cheap jumpscares, no blood/gore.
- **Level 0 Proportions**: Ceiling ~2.7–3.0m, corridors ~2–3m, openings ~1m+, mustard-yellow slightly stained wallpaper, damp dark-brown carpet, off-white drop ceiling, fluorescent panels, dark baseboards, no windows, doorless openings.
- **Atmosphere & Lighting**: Cold-white fluorescent ceiling lights, flicker/outages, darker corners, flashlight beam + subtle flicker, warm depth fog, desaturated grading, optional vignette/film grain/restrained bloom gated by quality tier.

## 4–8. Flow, Controls, Resources, HUD & Localization

- **Flow**: Main Menu -> Lobby (up to 4 players, nicknames, ready/connection/host status, quick play & private room) -> Match -> Objectives & Team Extraction -> Results Screen -> Return to Lobby.
- **Controls**:
  - Desktop: `WASD` move, mouse look, `Shift` sprint, `E` interact, `F` flashlight, `Esc` pause.
  - Mobile: Multi-touch left virtual joystick, right touch-drag camera look, sprint/flashlight/interact/pause buttons, adjustable button size, zero browser scroll/zoom.
- **Player Tunables**: Walk `3.0 m/s`, Sprint `5.0 m/s`, Stamina max `100`, drain `20/s`, regen `12/s`, regen delay `1.5s`.
- **Flashlight & Pickups**: Default battery `240s`, battery pickup `+120s`, Almond Water restores stamina. No health bars, no weapons, no ammo.
- **Settings**: FOV slider, head bob toggle, mouse sensitivity, touch sensitivity, touch button size, master/music/ambient volume, quality tier, render resolution scale, language (`fa`/`en`). Versioned local storage.
- **Localization**: `fa` (default, full RTL, Vazirmatn OFL font) and `en`, stored in `src/locales/fa.json` & `src/locales/en.json`, live-switchable without restarting match.

## 9–12. Architecture, Config, Performance & Quality Tiers

- **Modular Structure** (introduced gradually per milestone): `app/`, `components/`, `game/`, `player/`, `world/`, `entity/`, `interaction/`, `audio/`, `networking/`, `ui/`, `settings/`, `localization/`, `utils/`, `server/`, `docs/`.
- **Performance Targets**: Stable 30 FPS on mid-range Android (~4 GB RAM), <= ~150,000 visible triangles, <= ~150 draw calls where practical, <= 1024px standard textures, < 1.5 GB total memory, <= 150 MB Android package. Instancing (`InstancedMesh`), frustum culling, `8x8` grid chunking, zero per-frame allocations, no React re-renders in render loop.
- **Quality Tiers**: `LOW` (scale 0.7, no grain/bloom/flashlight shadows, reduced lights/particles), `MEDIUM`, `HIGH`, plus safe software/fallback rendering documentation.

## 13–18. Procedural Level 0, Collision, Objectives, Downed/Revive, Entity & Pathfinding

- **Procedural Level 0**: `40x40` integer grid, `4m` cells, `~3m` wall height, deterministic seeded RNG, loops + rooms + halls + dead ends + pillars, connectivity validation, determinism hash test. Placements: start near edge, exit far away, 3 power cells in distinct regions, batteries, almond water, entity spawn >= 40m from players.
- **Collision**: Capsule/simple volumes preventing wall pass-through, floor fall-through, and boundary exit.
- **Objectives & Extraction**: Collect 3 power cells -> insert into exit panel -> activate exit -> all living players inside exit zone together for `5s` -> server-authoritative victory.
- **Downed / Revive / Spectator**: Entity catch -> fade to dark, Downed state, 40s revive window; teammate holds interact `4s` nearby to revive; timer expiry -> Out (spectate living teammates); all down/out -> Defeat. No blood/gore.
- **Entity ("The Wanderer")**: Tall dark humanoid silhouette (minimal non-gore geometry). States: `Wander` (`1.8 m/s`), `Investigate`, `Chase` (`4.2 m/s`), `Search`, `Cooldown`. Noise-based hearing (walk small, sprint large, pickup/interact medium), audio/light warnings, grid A* pathfinding updated at sensible intervals.

## 19–26. Multiplayer, Bot Harness, Audio, Assets, Content Safety & Testing

- **Multiplayer**: Node.js dedicated authoritative server + WebSockets, 1 process per room (ports `7000–7009` configurable), max 4 players (min 1 for dev), Quick Play + Private Room, 20–30 Hz updates, ~100ms remote interpolation, server owns seed/items/objectives/entity/timers/outcome, reconnect slot (60s) & 15s timeout in M11 hardening.
- **Bot Test Harness (M5)**: 1 server + 3 bots + 5-minute soak test.
- **Audio**: Categories: Ambient, Music, Footsteps, Entity, Interaction, UI, Voice placeholder (no live proximity voice in v1).
- **Content Safety**: Strict compliance for Iranian age-rating process (zero blood/gore/torture/offensive/prohibited themes).

## 27–28. Strict Milestone Order & Future Backlog

- `M0`: Project Foundation (current)
- `M1`: First-Person Controller and Test Room
- `M2`: Atmosphere and Lighting
- `M3`: Procedural Level 0
- `M4`: Multiplayer Foundation
- `M5`: Bot Test Harness
- `M6`: Complete Game Loop
- `M7`: The Wanderer
- `M8`: Menus and UX
- `M9`: Android Build and Performance
- `M10`: Dedicated Server Deployment
- `M11`: Hardening
- `M12`: Release Preparation
- **Future (Post-v1, do not implement yet)**: More Backrooms levels, Poolrooms playable, Parking garage, Iranian-inspired liminal spaces, Story mode/chapters/lore/dialogue, Save system, Proximity voice chat, Extra modes, Cosmetics, Accounts, Leaderboards, Matchmaking service.
