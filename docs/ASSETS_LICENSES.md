# Asset Licenses — BACKROOMS: LOST SIGNAL

> **Policy**: Only user-provided, original generated, CC0, MIT, Apache, or explicitly licensed commercial-compatible assets are permitted. Assets whose provenance or license has not yet been verified are marked `UNKNOWN` and MUST NOT be assumed free for commercial distribution.

## Supplied Assets (Verified in Repository)

| Asset Name | File Path | Details | Author | Source URL | License | Attribution Required | Date Added |
|---|---|---|---|---|---|---|---|
| Level 0 Environment Model | `public/assets/models/Backrooms_Level0_Environment.glb` | glTF 2.0 binary, 3,399,676 bytes, 5 meshes, 4 materials | UNKNOWN | User-provided (GitHub repo `sotonnasa-glitch/backrooms-lost-signal`) | UNKNOWN | UNKNOWN (verify provenance before commercial release) | 2026-12-03 (inspected M0) |
| Poolrooms Environment Model | `public/assets/models/Poolrooms_Environment.glb` | glTF 2.0 binary, 2,010,032 bytes, 8 meshes, 5 materials | UNKNOWN | User-provided (GitHub repo `sotonnasa-glitch/backrooms-lost-signal`) | UNKNOWN | UNKNOWN (verify provenance before commercial release) | 2026-12-03 (inspected M0) |
| Brown Carpet Texture | `public/assets/textures/brown_carpet.png` | PNG, 1024×1024, 1,372,888 bytes | UNKNOWN | User-provided (GitHub repo) | UNKNOWN | UNKNOWN | 2026-12-03 (inspected M0) |
| Drop Ceiling Texture | `public/assets/textures/drop_ceiling.png` | PNG, 1024×1024, 943,098 bytes | UNKNOWN | User-provided (GitHub repo) | UNKNOWN | UNKNOWN | 2026-12-03 (inspected M0) |
| Pool Ceramic Tiles Texture | `public/assets/textures/pool_ceramic_tiles.png` | PNG, 1024×1024, 1,051,248 bytes | UNKNOWN | User-provided (GitHub repo) | UNKNOWN | UNKNOWN | 2026-12-03 (inspected M0) |
| Yellow Wallpaper Texture | `public/assets/textures/yellow_wallpaper.png` | PNG, 1024×1024, 1,047,425 bytes | UNKNOWN | User-provided (GitHub repo) | UNKNOWN | UNKNOWN | 2026-12-03 (inspected M0) |
| Level 0 Topdown Preview | `public/assets/previews/Level0_topdown.png` | PNG, 1000×800, 8,526 bytes | Project-provided | User-provided (GitHub repo) | UNKNOWN | UNKNOWN | 2026-12-03 (inspected M0) |
| Poolrooms Topdown Preview | `public/assets/previews/Poolrooms_topdown.png` | PNG, 1000×800, 7,734 bytes | Project-provided | User-provided (GitHub repo) | UNKNOWN | UNKNOWN | 2026-12-03 (inspected M0) |

## Original Project-Generated Assets

| Asset Name | File Path | Details | Author | Source / Tool | License | Attribution Required | Date Added |
|---|---|---|---|---|---|---|---|
| Level 0 Main Menu Background | `src/assets/images/backrooms_menu_bg_1796365584478.jpg` | JPEG, 16:9 widescreen atmospheric Level 0 hallway | Project-generated (original) | AI Studio Image Generation (`generate_image`) | Project-owned | No | 2026-12-03 |

## External Fonts / Code Libraries

| Asset / Package | Location / Source | License | Notes |
|---|---|---|---|
| React, React DOM, Three.js, Vite, TypeScript | `npm` (`package.json`) | MIT / Apache-2.0 (see `node_modules/*/LICENSE`) | Runtime & build dependencies |
| DM Mono & Manrope (currently loaded via Google Fonts CSS) | `src/style.css` (`fonts.googleapis.com`) | SIL OFL 1.1 | Will be bundled locally or replaced when offline Android packaging (`M9`) and Vazirmatn (`M1`) are added |
| Procedural Web Audio (hum & footsteps) | `src/audio/AudioManager.ts` | Original code (project-owned) | Synthesized via browser Web Audio API |
