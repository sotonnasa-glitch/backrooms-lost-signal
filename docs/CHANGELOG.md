# Changelog — BACKROOMS: LOST SIGNAL

All notable changes are documented accurately here.

## [0.4.0] — Live 3D Found-Footage Menu, Red Rooms, Doors, Sudden Buttons, Slide Chute & Poolrooms Level 37
### Added
- `src/ui/MenuBackdrop3D.tsx`: Real-time Three.js Level 0 found-footage camcorder backdrop (flickering fluorescent light, distant crossing shadow, VHS scanlines) replacing static AI art.
- `src/world/PoolroomsProceduralScene.ts`: Expanded 32×32 playable Poolrooms Level 37 using supplied ceramic tile textures, shallow water wading physics, 2 rideable water slides, 3 sudden-event pressure buttons, and final exit gate.
- `src/audio/AudioManager.ts`: Added door latch/locked SFX, wall-button click, power blackout buzz, red emergency alarm klaxon, slide wind rush, and Poolrooms water-wade footsteps.

### Changed
- `src/world/ProceduralGenerator.ts` & `src/world/Level0ProceduralScene.ts`: Expanded Level 0 to 48×48 (`192m × 192m`) with a crimson **Red Room** wing, interactive hinged/locked doors (blocking Wanderer line-of-sight when shut), 5 sudden-event wall buttons (`blackout`, `red_alarm`, `unlock_doors`, `wanderer_surge`), and an exit slide chute dropping straight into Poolrooms Level 37.
- `src/ui/MainMenu.tsx`, `src/ui/GameHUD.tsx`, `src/GameViewport.tsx`, `src/App.tsx`, `src/style.css`, `src/locales/*.json`: Authentic horror game menu over live 3D scene, unboxed HUD, blackout/alarm vignettes, and seamless Level 0 -> Slide -> Poolrooms Level 37 campaign flow.

## [0.3.1] — Horizontal Mobile Layout, Clean HUD, Direction Fix & Poolrooms Interior
### Added
- `src/assets/images/backrooms_menu_bg_1796365584478.jpg`: Original 16:9 atmospheric Backrooms Level 0 background artwork for the horizontal main menu.

### Fixed & Changed
- `src/GameViewport.tsx`: Fixed Three.js camera forward/right vector signs (`(-sin(yaw), 0, -cos(yaw))` and `(cos(yaw), 0, -sin(yaw))`) so walking/strafing directions always match the camera orientation; added 90° touch delta rotation for forced-landscape mobile play.
- `src/settings/gameConfig.ts` & `src/GameViewport.tsx`: Replaced the external Poolrooms OrbitControls box view with an interior walkable first-person spawn inside `Poolrooms_Environment.glb` (`POOLROOMS_INTERIOR_CONFIG`) lit by ceiling and turquoise pool lights.
- `src/App.tsx` & `src/style.css`: Forced horizontal (landscape) presentation on mobile portrait screens (`.force-landscape` + `window.screen.orientation.lock` attempt) with compact modal/HUD rules.
- `src/ui/MainMenu.tsx`, `src/ui/GameHUD.tsx`, `src/locales/*.json`: Redesigned Main Menu horizontally over the generated artwork, removed cluttered HUD boxes/banners/crosshair/portrait prompt, and upgraded mobile joystick and action buttons (`light`, `sprint`, `interact`) with SVG icons.

## [0.3.0] — Playable Single-Player Backrooms Level 0 Experience
### Added
- `src/locales/fa.json`, `src/locales/en.json`, `src/localization/i18n.ts`: Persian RTL default localization with Vazirmatn font and live English switching.
- `src/settings/qualityConfig.ts`, `src/settings/entityConfig.ts`, `src/settings/settingsStorage.ts`: Quality presets (`low`/`medium`/`high`), Wanderer AI config, and versioned `localStorage` settings persistence.
- `src/audio/AudioManager.ts`: Unified Web Audio engine (fluorescent hum, AC rumble, distant creaks, walk/sprint footsteps, entity proximity drone & stinger, pickup/flashlight SFX).
- `src/world/ProceduralGenerator.ts`: Deterministic `40×40` seeded Level 0 maze generator with rooms, loops, dead ends, pillars, BFS connectivity validation, and level hash.
- `src/world/Level0ProceduralScene.ts`: `8×8` chunked `InstancedMesh` renderer using supplied Level 0 textures, pooled flickering fluorescent lights, composite 3-part pickups (3 power cells, batteries, almond water), 3-slot exit extraction panel, and sub-stepped grid collision.
- `src/entity/Pathfinding.ts` & `src/entity/WandererEntity.ts`: A* grid pathfinding and 5-state non-gore humanoid silhouette AI (`wander`, `investigate`, `chase`, `search`, `cooldown`) with sound detection and visual line-of-sight.
- `src/ui/MainMenu.tsx`, `src/ui/SettingsModal.tsx`, `src/ui/PauseMenu.tsx`, `src/ui/ResultsScreen.tsx`, `src/ui/GameHUD.tsx`: Full-screen Backrooms menus, HUD, `F3` debug overlay, and scalable touch controls.

### Changed
- `src/App.tsx`, `src/GameViewport.tsx`, `src/style.css`, `index.html`, `src/settings/gameConfig.ts`: Transformed prototype wrapper into full-screen Backrooms game supporting Procedural Level 0, original GLB Test Room, and Poolrooms Preview.

## [0.2.1-m0] — M0 Project Foundation
### Added & Changed
- Normalized project for npm + Vite on port `3000`, stabilized sub-stepped `Octree` collision and multi-touch pointer IDs, and created mandatory `docs/` knowledge base.
